'use server';

import Stripe from 'stripe';
import { FieldValue } from 'firebase-admin/firestore';
import { initializeAdminApp } from '@/firebase/admin-app';

export type MerchantPosType = 'business' | 'enterprise' | 'courier';

export type MerchantPosLineItem = {
  id?: string;
  name: string;
  qty: number;
  unitPricePence: number;
};

export type MerchantPosCatalogItem = {
  id: string;
  name: string;
  pricePence: number;
  category: string;
  active: boolean;
  sourceProductId?: string;
  createdAt: string;
};

export type MerchantQrPot = {
  id: string;
  title: string;
  description: string;
  eventName: string;
  presetAmounts: number[]; // GBP pounds e.g. [2, 5, 10, 20]
  allowCustomAmount: boolean;
  active: boolean;
  totalCardPence: number;
  totalCashPence: number;
  txCount: number;
  createdAt: string;
};

export type MerchantPosAuditEntry = {
  id: string;
  receiptNumber: string;
  source: 'mobile_till' | 'quick_pay_qr';
  paymentMethod: 'stripe_qr_card' | 'cash';
  grossAmountPence: number;
  currency: string;
  potId: string | null;
  potTitle: string | null;
  eventName: string | null;
  items: MerchantPosLineItem[];
  operatorName: string | null;
  customerName: string | null;
  customerEmail: string | null;
  customerNote: string | null;
  stripeSessionId: string | null;
  createdAt: string;
};

function makeMerchantKey(merchantType: MerchantPosType, merchantId: string): string {
  return `${merchantType}_${merchantId}`;
}

function makeReceiptNumber(prefix = 'MPOS') {
  const d = new Date();
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `CH-${prefix}-${ymd}-${rand}`;
}

function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key, { apiVersion: '2025-07-30.basil' as any });
}

async function resolveMerchantAccess(
  firestore: FirebaseFirestore.Firestore,
  uid: string,
  merchantType: MerchantPosType,
  merchantId: string
): Promise<{
  allowed: boolean;
  merchantKey: string;
  merchantName: string;
  operatorName: string;
  stripeAccountId: string | null;
  hasActiveSubscription: boolean;
  error?: string;
}> {
  const merchantKey = makeMerchantKey(merchantType, merchantId);
  if (!uid || !merchantId) {
    return {
      allowed: false,
      merchantKey,
      merchantName: '',
      operatorName: '',
      stripeAccountId: null,
      hasActiveSubscription: false,
      error: 'Missing user or merchant ID.',
    };
  }

  const userDoc = await firestore.collection('users').doc(uid).get();
  if (!userDoc.exists) {
    return {
      allowed: false,
      merchantKey,
      merchantName: '',
      operatorName: '',
      stripeAccountId: null,
      hasActiveSubscription: false,
      error: 'User profile not found.',
    };
  }
  const u = userDoc.data() || {};
  const operatorName =
    u.name || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email || 'Operator';
  const role = String(u.role || '').toLowerCase();
  const acct = String(u.accountType || '').toLowerCase();
  const isSiteAdmin =
    ['admin', 'administrator', 'superadmin', 'owner'].includes(role) ||
    ['admin', 'administrator', 'superadmin', 'owner'].includes(acct) ||
    u.isAdmin === true;

  if (merchantType === 'courier') {
    const isCourier =
      isSiteAdmin ||
      acct === 'courier' ||
      role === 'courier' ||
      u.permissions?.isCourier === true;
    if (!isCourier || (!isSiteAdmin && merchantId !== uid)) {
      return {
        allowed: false,
        merchantKey,
        merchantName: '',
        operatorName,
        stripeAccountId: null,
        hasActiveSubscription: false,
        error: 'Courier back-office access required.',
      };
    }
    const targetDoc =
      merchantId === uid ? userDoc : await firestore.collection('users').doc(merchantId).get();
    const targetData = targetDoc.data() || {};
    const merchantName =
      targetData.courierBusinessName ||
      targetData.name ||
      [targetData.firstName, targetData.lastName].filter(Boolean).join(' ') ||
      'Community Courier';
    return {
      allowed: true,
      merchantKey,
      merchantName,
      operatorName,
      stripeAccountId: targetData.courierStripeAccountId || targetData.stripeAccountId || null,
      hasActiveSubscription: true, // Couriers do not require a business subscription
    };
  }

  // Business or Enterprise
  const bizDoc = await firestore.collection('businesses').doc(merchantId).get();
  if (!bizDoc.exists) {
    return {
      allowed: false,
      merchantKey,
      merchantName: '',
      operatorName,
      stripeAccountId: null,
      hasActiveSubscription: false,
      error: 'Business / Enterprise profile not found.',
    };
  }
  const b = bizDoc.data() || {};
  const teamMemberIds: string[] = Array.isArray(b.teamMemberIds) ? b.teamMemberIds : [];
  const isOwnerOrTeam =
    isSiteAdmin ||
    b.ownerId === uid ||
    b.userId === uid ||
    teamMemberIds.includes(uid) ||
    (Array.isArray(b.team) && b.team.some((t: any) => t?.uid === uid || t?.userId === uid));

  if (!isOwnerOrTeam) {
    return {
      allowed: false,
      merchantKey,
      merchantName: '',
      operatorName,
      stripeAccountId: null,
      hasActiveSubscription: false,
      error: 'You do not have back-office access to this business.',
    };
  }

  // Require at least 1 active paid subscription (Listing or Storefront) for Business & Enterprise
  const hasActiveSubscription =
    (b.status === 'Subscribed' && b.isFreeListing !== true) ||
    Boolean(b.listingStripeSubscriptionId) ||
    Boolean(b.stripeSubscriptionId) ||
    b.storefrontSubscription === true ||
    Boolean(b.storefrontStripeSubscriptionId);

  return {
    allowed: true,
    merchantKey,
    merchantName: b.businessName || b.name || 'Local Business',
    operatorName,
    stripeAccountId: b.stripeAccountId || null,
    hasActiveSubscription,
  };
}

async function verifyStripeConnectReady(
  stripeAccountId: string | null
): Promise<{ connected: boolean; reason?: string }> {
  if (!stripeAccountId) {
    return {
      connected: false,
      reason: 'Connect your Stripe account first to accept live QR / Card / Apple Pay / Google Pay payments (0% Community Hub fee).',
    };
  }
  const stripe = getStripeClient();
  if (!stripe) {
    return { connected: false, reason: 'Stripe is not configured on the server.' };
  }
  try {
    const account = await stripe.accounts.retrieve(stripeAccountId);
    if (!account.charges_enabled || !account.payouts_enabled) {
      return {
        connected: false,
        reason: 'Your Stripe onboarding is incomplete — finish verification in Stripe to enable QR card payments.',
      };
    }
    return { connected: true };
  } catch (err: any) {
    console.warn('verifyStripeConnectReady error:', err?.message);
    return {
      connected: false,
      reason: 'Could not verify Stripe account status. Please reconnect Stripe.',
    };
  }
}

export async function createCourierStripeConnectLinkAction(params: {
  uid: string;
  returnPath?: string;
}): Promise<{ success: boolean; url?: string; error?: string }> {
  try {
    const stripe = getStripeClient();
    if (!stripe) return { success: false, error: 'Stripe is not configured on the server.' };

    const { firestore } = initializeAdminApp();
    const userRef = firestore.collection('users').doc(params.uid);
    const userSnap = await userRef.get();
    if (!userSnap.exists) return { success: false, error: 'User profile not found.' };

    const u = userSnap.data() || {};
    let stripeAccountId = u.courierStripeAccountId || u.stripeAccountId;

    if (!stripeAccountId) {
      const account = await stripe.accounts.create({
        type: 'express',
        country: 'GB',
        email: u.email || undefined,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        metadata: {
          uid: params.uid,
          role: 'courier',
        },
      });
      stripeAccountId = account.id;
      await userRef.update({
        courierStripeAccountId: stripeAccountId,
        updatedAt: new Date().toISOString(),
      });
    }

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://www.my-community-hub.co.uk';
    const path = params.returnPath || '/courier/event-till';
    const link = await stripe.accountLinks.create({
      account: stripeAccountId,
      refresh_url: `${baseUrl}${path}?stripe=refresh`,
      return_url: `${baseUrl}${path}?stripe=connected`,
      type: 'account_onboarding',
    });

    return { success: true, url: link.url };
  } catch (error: any) {
    console.error('createCourierStripeConnectLinkAction error:', error);
    return { success: false, error: error?.message || 'Could not create Stripe Connect link.' };
  }
}

export async function getMerchantPosOverviewAction(params: {
  uid: string;
  merchantType: MerchantPosType;
  merchantId: string;
}): Promise<{
  success: boolean;
  merchantKey?: string;
  merchantName?: string;
  subscriptionUnlocked?: boolean;
  stripeConnected?: boolean;
  stripeStatusReason?: string;
  catalogItems?: MerchantPosCatalogItem[];
  qrPots?: MerchantQrPot[];
  recentSales?: MerchantPosAuditEntry[];
  totals?: { grossPence: number; cardPence: number; cashPence: number; txCount: number };
  error?: string;
}> {
  try {
    const { firestore } = initializeAdminApp();
    const access = await resolveMerchantAccess(
      firestore,
      params.uid,
      params.merchantType,
      params.merchantId
    );
    if (!access.allowed) return { success: false, error: access.error };

    const rootRef = firestore.collection('merchant_pos_profiles').doc(access.merchantKey);

    // Keep profile metadata up to date for public QR pot pages
    await rootRef.set(
      {
        merchantType: params.merchantType,
        merchantId: params.merchantId,
        merchantName: access.merchantName,
        stripeAccountId: access.stripeAccountId || '',
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    const [stripeStatus, catalogSnap, potsSnap, auditSnap] = await Promise.all([
      verifyStripeConnectReady(access.stripeAccountId),
      rootRef.collection('catalogItems').orderBy('createdAt', 'desc').get(),
      rootRef.collection('qrPots').orderBy('createdAt', 'desc').get(),
      rootRef.collection('auditEntries').orderBy('createdAt', 'desc').limit(100).get(),
    ]);

    const catalogItems: MerchantPosCatalogItem[] = catalogSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as any) }))
      .filter((item) => item.active !== false);

    const qrPots: MerchantQrPot[] = potsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as any),
    }));

    const recentSales: MerchantPosAuditEntry[] = auditSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as any),
    }));

    let grossPence = 0;
    let cardPence = 0;
    let cashPence = 0;
    recentSales.forEach((s) => {
      grossPence += s.grossAmountPence || 0;
      if (s.paymentMethod === 'cash') cashPence += s.grossAmountPence || 0;
      else cardPence += s.grossAmountPence || 0;
    });

    return {
      success: true,
      merchantKey: access.merchantKey,
      merchantName: access.merchantName,
      subscriptionUnlocked: access.hasActiveSubscription,
      stripeConnected: stripeStatus.connected,
      stripeStatusReason: stripeStatus.reason,
      catalogItems,
      qrPots,
      recentSales,
      totals: {
        grossPence,
        cardPence,
        cashPence,
        txCount: recentSales.length,
      },
    };
  } catch (error: any) {
    console.error('getMerchantPosOverviewAction error:', error);
    return { success: false, error: error?.message || 'Failed to load POS overview.' };
  }
}

export async function importBusinessShopProductsAction(params: {
  uid: string;
  merchantType: 'business' | 'enterprise';
  merchantId: string;
}): Promise<{ success: boolean; importedCount?: number; error?: string }> {
  try {
    const { firestore } = initializeAdminApp();
    const access = await resolveMerchantAccess(
      firestore,
      params.uid,
      params.merchantType,
      params.merchantId
    );
    if (!access.allowed) return { success: false, error: access.error };

    const rootRef = firestore.collection('merchant_pos_profiles').doc(access.merchantKey);
    const [existingCatalogSnap, subProductsSnap, topProductsSnap] = await Promise.all([
      rootRef.collection('catalogItems').get(),
      firestore.collection(`businesses/${params.merchantId}/products`).get().catch(() => null),
      firestore.collection('products').where('businessId', '==', params.merchantId).get().catch(() => null),
    ]);

    const existingSourceIds = new Set<string>();
    const existingNames = new Set<string>();
    existingCatalogSnap.forEach((d) => {
      const data = d.data() || {};
      if (data.sourceProductId) existingSourceIds.add(String(data.sourceProductId));
      if (data.name) existingNames.add(String(data.name).toLowerCase().trim());
    });

    const candidates: Array<{ id: string; name: string; pricePence: number; category: string }> = [];
    const seenIds = new Set<string>();

    [subProductsSnap, topProductsSnap].forEach((snap) => {
      if (!snap) return;
      snap.forEach((docSnap) => {
        if (seenIds.has(docSnap.id)) return;
        seenIds.add(docSnap.id);
        const p = docSnap.data() || {};
        const name = String(p.name || p.title || '').trim();
        const rawPrice = Number(p.price ?? p.unitPrice ?? 0);
        if (!name || !Number.isFinite(rawPrice) || rawPrice <= 0) return;
        const pricePence = Math.round(rawPrice * 100);
        candidates.push({
          id: docSnap.id,
          name: name.slice(0, 80),
          pricePence,
          category: String(p.category || 'Shop Product').slice(0, 40),
        });
      });
    });

    let importedCount = 0;
    const batch = firestore.batch();
    const nowIso = new Date().toISOString();

    for (const item of candidates) {
      if (existingSourceIds.has(item.id) || existingNames.has(item.name.toLowerCase())) continue;
      const newRef = rootRef.collection('catalogItems').doc();
      batch.set(newRef, {
        name: item.name,
        pricePence: item.pricePence,
        category: item.category,
        active: true,
        sourceProductId: item.id,
        createdAt: nowIso,
      });
      importedCount += 1;
      if (importedCount >= 100) break;
    }

    if (importedCount > 0) {
      await batch.commit();
    }

    return { success: true, importedCount };
  } catch (error: any) {
    console.error('importBusinessShopProductsAction error:', error);
    return { success: false, error: error?.message || 'Failed to import shop products.' };
  }
}

export async function createMerchantPosCatalogItemAction(params: {
  uid: string;
  merchantType: MerchantPosType;
  merchantId: string;
  name: string;
  pricePounds: number;
  category?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const { firestore } = initializeAdminApp();
    const access = await resolveMerchantAccess(
      firestore,
      params.uid,
      params.merchantType,
      params.merchantId
    );
    if (!access.allowed) return { success: false, error: access.error };
    if (!access.hasActiveSubscription) {
      return { success: false, error: 'An active Listing or Storefront subscription is required to use the Mobile Event Till.' };
    }

    const name = params.name?.trim();
    const pricePence = Math.round(Number(params.pricePounds) * 100);
    if (!name || !Number.isFinite(pricePence) || pricePence <= 0) {
      return { success: false, error: 'Enter a valid item name and price.' };
    }

    await firestore
      .collection('merchant_pos_profiles')
      .doc(access.merchantKey)
      .collection('catalogItems')
      .add({
        name: name.slice(0, 80),
        pricePence,
        category: (params.category || 'General').trim().slice(0, 40),
        active: true,
        createdAt: new Date().toISOString(),
      });

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Failed to add till item.' };
  }
}

export async function deleteMerchantPosCatalogItemAction(params: {
  uid: string;
  merchantType: MerchantPosType;
  merchantId: string;
  itemId: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const { firestore } = initializeAdminApp();
    const access = await resolveMerchantAccess(
      firestore,
      params.uid,
      params.merchantType,
      params.merchantId
    );
    if (!access.allowed) return { success: false, error: access.error };

    await firestore
      .collection('merchant_pos_profiles')
      .doc(access.merchantKey)
      .collection('catalogItems')
      .doc(params.itemId)
      .delete();

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Failed to remove till item.' };
  }
}

export async function createMerchantQrPotAction(params: {
  uid: string;
  merchantType: MerchantPosType;
  merchantId: string;
  title: string;
  description?: string;
  eventName?: string;
  presetAmounts?: number[];
  allowCustomAmount?: boolean;
}): Promise<{ success: boolean; potId?: string; error?: string }> {
  try {
    const { firestore } = initializeAdminApp();
    const access = await resolveMerchantAccess(
      firestore,
      params.uid,
      params.merchantType,
      params.merchantId
    );
    if (!access.allowed) return { success: false, error: access.error };
    if (!access.hasActiveSubscription) {
      return { success: false, error: 'An active Listing or Storefront subscription is required to create Quick-Pay QR standees.' };
    }

    const title = params.title?.trim();
    if (!title) return { success: false, error: 'QR standee title is required.' };

    const presets = (params.presetAmounts || [2, 5, 10, 20])
      .map((n) => Math.round(Number(n)))
      .filter((n) => Number.isFinite(n) && n >= 1 && n <= 1000)
      .slice(0, 6);

    const ref = await firestore
      .collection('merchant_pos_profiles')
      .doc(access.merchantKey)
      .collection('qrPots')
      .add({
        title: title.slice(0, 100),
        description: (params.description || '').trim().slice(0, 240),
        eventName: (params.eventName || '').trim().slice(0, 80),
        presetAmounts: presets.length > 0 ? presets : [2, 5, 10, 20],
        allowCustomAmount: params.allowCustomAmount !== false,
        active: true,
        totalCardPence: 0,
        totalCashPence: 0,
        txCount: 0,
        createdAt: new Date().toISOString(),
      });

    return { success: true, potId: ref.id };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Failed to create Quick-Pay QR.' };
  }
}

export async function toggleMerchantQrPotAction(params: {
  uid: string;
  merchantType: MerchantPosType;
  merchantId: string;
  potId: string;
  active: boolean;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const { firestore } = initializeAdminApp();
    const access = await resolveMerchantAccess(
      firestore,
      params.uid,
      params.merchantType,
      params.merchantId
    );
    if (!access.allowed) return { success: false, error: access.error };

    await firestore
      .collection('merchant_pos_profiles')
      .doc(access.merchantKey)
      .collection('qrPots')
      .doc(params.potId)
      .update({ active: params.active });

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Failed to update QR standee.' };
  }
}

export async function createMerchantPosQrCheckoutAction(params: {
  uid: string;
  merchantType: MerchantPosType;
  merchantId: string;
  items: MerchantPosLineItem[];
  customAmountPence?: number;
  eventName?: string;
}): Promise<{
  success: boolean;
  requestId?: string;
  checkoutUrl?: string;
  totalPence?: number;
  error?: string;
}> {
  try {
    const stripe = getStripeClient();
    if (!stripe) return { success: false, error: 'Stripe is not configured on the server.' };

    const { firestore } = initializeAdminApp();
    const access = await resolveMerchantAccess(
      firestore,
      params.uid,
      params.merchantType,
      params.merchantId
    );
    if (!access.allowed) return { success: false, error: access.error };
    if (!access.hasActiveSubscription) {
      return { success: false, error: 'An active Listing or Storefront subscription is required to accept Mobile Event Till payments.' };
    }

    const stripeStatus = await verifyStripeConnectReady(access.stripeAccountId);
    if (!stripeStatus.connected || !access.stripeAccountId) {
      return { success: false, error: stripeStatus.reason || 'Connect Stripe first.' };
    }

    const cleanItems: MerchantPosLineItem[] = (params.items || [])
      .filter((i) => i.qty > 0 && i.unitPricePence > 0)
      .map((i) => ({
        id: i.id || undefined,
        name: String(i.name || 'Till Item').slice(0, 80),
        qty: Math.round(i.qty),
        unitPricePence: Math.round(i.unitPricePence),
      }));

    const customPence = Math.max(0, Math.round(params.customAmountPence || 0));
    if (customPence > 0) {
      cleanItems.push({
        name: params.merchantType === 'courier' ? 'Courier Payment / Tip' : 'Custom Stall Sale',
        qty: 1,
        unitPricePence: customPence,
      });
    }

    const totalPence = cleanItems.reduce((sum, item) => sum + item.unitPricePence * item.qty, 0);
    if (totalPence < 50) {
      return {
        success: false,
        error: 'Minimum card/QR payment is £0.50 (use Cash for smaller amounts).',
      };
    }

    const rootRef = firestore.collection('merchant_pos_profiles').doc(access.merchantKey);
    const requestRef = rootRef.collection('paymentRequests').doc();
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://www.my-community-hub.co.uk';

    // Direct Charge on the merchant's own connected Stripe account:
    // 0% Community Hub platform fee — Stripe deducts only its standard card processing fee from the merchant.
    const session = await stripe.checkout.sessions.create(
      {
        mode: 'payment',
        line_items: cleanItems.map((item) => ({
          price_data: {
            currency: 'gbp',
            product_data: { name: item.name },
            unit_amount: item.unitPricePence,
          },
          quantity: item.qty,
        })),
        success_url: `${baseUrl}/pay-merchant/${encodeURIComponent(access.merchantKey)}/receipt?status=success&req=${requestRef.id}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/pay-merchant/${encodeURIComponent(access.merchantKey)}/receipt?status=cancelled&req=${requestRef.id}`,
        metadata: {
          pt: 'merchant_pos',
          mKey: access.merchantKey,
          reqId: requestRef.id,
          ev: (params.eventName || '').slice(0, 120),
          opName: access.operatorName.slice(0, 80),
        },
      },
      { stripeAccount: access.stripeAccountId }
    );

    await requestRef.set({
      status: 'pending',
      source: 'mobile_till',
      totalPence,
      items: cleanItems,
      eventName: (params.eventName || '').trim(),
      operatorName: access.operatorName,
      stripeSessionId: session.id,
      stripeAccountId: access.stripeAccountId,
      checkoutUrl: session.url || '',
      createdAt: new Date().toISOString(),
    });

    return {
      success: true,
      requestId: requestRef.id,
      checkoutUrl: session.url || '',
      totalPence,
    };
  } catch (error: any) {
    console.error('createMerchantPosQrCheckoutAction error:', error);
    return { success: false, error: error?.message || 'Failed to generate QR payment.' };
  }
}

export async function getMerchantPosPaymentStatusAction(params: {
  merchantKey: string;
  requestId: string;
}): Promise<{
  success: boolean;
  status?: 'pending' | 'paid' | 'expired';
  receiptNumber?: string;
  totalPence?: number;
  merchantName?: string;
  error?: string;
}> {
  try {
    const { firestore } = initializeAdminApp();
    const rootRef = firestore.collection('merchant_pos_profiles').doc(params.merchantKey);
    const [rootSnap, reqSnap] = await Promise.all([
      rootRef.get(),
      rootRef.collection('paymentRequests').doc(params.requestId).get(),
    ]);

    if (!reqSnap.exists) return { success: false, error: 'Payment request not found.' };
    const reqData = reqSnap.data() || {};
    const merchantName = rootSnap.data()?.merchantName || 'Merchant';

    if (reqData.status === 'paid') {
      return {
        success: true,
        status: 'paid',
        receiptNumber: reqData.receiptNumber,
        totalPence: reqData.totalPence,
        merchantName,
      };
    }

    const stripe = getStripeClient();
    if (stripe && reqData.stripeSessionId && reqData.stripeAccountId) {
      const session = await stripe.checkout.sessions.retrieve(
        reqData.stripeSessionId,
        {},
        { stripeAccount: reqData.stripeAccountId }
      );

      if (session.payment_status === 'paid') {
        const receiptNumber = reqData.receiptNumber || makeReceiptNumber('MPOS');
        const nowIso = new Date().toISOString();

        // Idempotent atomic audit write using requestId as audit doc ID
        const auditRef = rootRef.collection('auditEntries').doc(params.requestId);
        const existingAudit = await auditRef.get();
        if (!existingAudit.exists) {
          const batch = firestore.batch();
          batch.set(auditRef, {
            receiptNumber,
            source: reqData.source || 'mobile_till',
            paymentMethod: 'stripe_qr_card',
            grossAmountPence: reqData.totalPence || session.amount_total || 0,
            currency: 'gbp',
            potId: reqData.potId || null,
            potTitle: reqData.potTitle || null,
            eventName: reqData.eventName || null,
            items: reqData.items || [],
            operatorName: reqData.operatorName || null,
            customerName: session.customer_details?.name || null,
            customerEmail: session.customer_details?.email || null,
            customerNote: reqData.customerNote || null,
            stripeSessionId: session.id,
            createdAt: nowIso,
          });
          batch.update(reqSnap.ref, {
            status: 'paid',
            receiptNumber,
            paidAt: nowIso,
          });
          if (reqData.potId) {
            batch.update(rootRef.collection('qrPots').doc(reqData.potId), {
              totalCardPence: FieldValue.increment(reqData.totalPence || session.amount_total || 0),
              txCount: FieldValue.increment(1),
            });
          }
          await batch.commit();
        }

        return {
          success: true,
          status: 'paid',
          receiptNumber,
          totalPence: reqData.totalPence || session.amount_total || 0,
          merchantName,
        };
      }

      if (session.status === 'expired') {
        await reqSnap.ref.update({ status: 'expired' }).catch(() => {});
        return { success: true, status: 'expired', totalPence: reqData.totalPence, merchantName };
      }
    }

    return { success: true, status: 'pending', totalPence: reqData.totalPence, merchantName };
  } catch (error: any) {
    console.error('getMerchantPosPaymentStatusAction error:', error);
    return { success: false, error: error?.message || 'Could not check payment status.' };
  }
}

export async function recordMerchantCashSaleAction(params: {
  uid: string;
  merchantType: MerchantPosType;
  merchantId: string;
  items: MerchantPosLineItem[];
  customAmountPence?: number;
  eventName?: string;
  potId?: string;
  customerNote?: string;
}): Promise<{ success: boolean; receiptNumber?: string; error?: string }> {
  try {
    const { firestore } = initializeAdminApp();
    const access = await resolveMerchantAccess(
      firestore,
      params.uid,
      params.merchantType,
      params.merchantId
    );
    if (!access.allowed) return { success: false, error: access.error };
    if (!access.hasActiveSubscription) {
      return { success: false, error: 'An active Listing or Storefront subscription is required to use the Mobile Event Till.' };
    }

    const cleanItems: MerchantPosLineItem[] = (params.items || [])
      .filter((i) => i.qty > 0 && i.unitPricePence > 0)
      .map((i) => ({
        id: i.id || undefined,
        name: String(i.name || 'Cash Item').slice(0, 80),
        qty: Math.round(i.qty),
        unitPricePence: Math.round(i.unitPricePence),
      }));

    const customPence = Math.max(0, Math.round(params.customAmountPence || 0));
    if (customPence > 0) {
      cleanItems.push({
        name: params.merchantType === 'courier' ? 'Cash Delivery / Tip' : 'Cash Stall Sale',
        qty: 1,
        unitPricePence: customPence,
      });
    }

    const totalPence = cleanItems.reduce((sum, item) => sum + item.unitPricePence * item.qty, 0);
    if (totalPence <= 0) {
      return { success: false, error: 'Enter at least one item or cash amount.' };
    }

    const rootRef = firestore.collection('merchant_pos_profiles').doc(access.merchantKey);
    const receiptNumber = makeReceiptNumber('CASH');
    const nowIso = new Date().toISOString();

    let potTitle: string | null = null;
    if (params.potId) {
      const potSnap = await rootRef.collection('qrPots').doc(params.potId).get();
      potTitle = potSnap.data()?.title || null;
    }

    const batch = firestore.batch();
    const auditRef = rootRef.collection('auditEntries').doc();
    batch.set(auditRef, {
      receiptNumber,
      source: params.potId ? 'quick_pay_qr' : 'mobile_till',
      paymentMethod: 'cash',
      grossAmountPence: totalPence,
      currency: 'gbp',
      potId: params.potId || null,
      potTitle,
      eventName: (params.eventName || '').trim() || null,
      items: cleanItems,
      operatorName: access.operatorName,
      customerName: null,
      customerEmail: null,
      customerNote: (params.customerNote || '').trim() || null,
      stripeSessionId: null,
      createdAt: nowIso,
    });

    if (params.potId) {
      batch.update(rootRef.collection('qrPots').doc(params.potId), {
        totalCashPence: FieldValue.increment(totalPence),
        txCount: FieldValue.increment(1),
      });
    }

    await batch.commit();
    return { success: true, receiptNumber };
  } catch (error: any) {
    console.error('recordMerchantCashSaleAction error:', error);
    return { success: false, error: error?.message || 'Failed to record cash sale.' };
  }
}

export async function getPublicMerchantQrPotAction(params: {
  merchantKey: string;
  potId: string;
}): Promise<{
  success: boolean;
  merchantName?: string;
  merchantType?: MerchantPosType;
  pot?: MerchantQrPot;
  stripeConnected?: boolean;
  error?: string;
}> {
  try {
    const { firestore } = initializeAdminApp();
    const rootRef = firestore.collection('merchant_pos_profiles').doc(params.merchantKey);
    const [rootSnap, potSnap] = await Promise.all([
      rootRef.get(),
      rootRef.collection('qrPots').doc(params.potId).get(),
    ]);
    if (!rootSnap.exists || !potSnap.exists) {
      return { success: false, error: 'Quick-Pay QR link not found.' };
    }
    const rootData = rootSnap.data() || {};
    const potData = potSnap.data() || {};
    if (potData.active === false) {
      return { success: false, error: 'This Quick-Pay QR standee is currently paused.' };
    }

    return {
      success: true,
      merchantName: rootData.merchantName || 'Local Merchant',
      merchantType: (rootData.merchantType || 'business') as MerchantPosType,
      pot: { id: potSnap.id, ...(potData as any) },
      stripeConnected: Boolean(rootData.stripeAccountId),
    };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Could not load Quick-Pay page.' };
  }
}

export async function createPublicMerchantQrPotCheckoutAction(params: {
  merchantKey: string;
  potId: string;
  amountPounds: number;
  customerNote?: string;
}): Promise<{ success: boolean; checkoutUrl?: string; error?: string }> {
  try {
    const stripe = getStripeClient();
    if (!stripe) return { success: false, error: 'Stripe is not configured on the server.' };

    const amountPence = Math.round(Number(params.amountPounds) * 100);
    if (!Number.isFinite(amountPence) || amountPence < 50) {
      return { success: false, error: 'Minimum card payment is £0.50.' };
    }

    const { firestore } = initializeAdminApp();
    const rootRef = firestore.collection('merchant_pos_profiles').doc(params.merchantKey);
    const [rootSnap, potSnap] = await Promise.all([
      rootRef.get(),
      rootRef.collection('qrPots').doc(params.potId).get(),
    ]);
    if (!rootSnap.exists || !potSnap.exists) {
      return { success: false, error: 'Quick-Pay QR not found.' };
    }
    const rootData = rootSnap.data() || {};
    const potData = potSnap.data() || {};
    if (potData.active === false) {
      return { success: false, error: 'This Quick-Pay QR is currently paused.' };
    }

    const stripeAccountId = rootData.stripeAccountId || null;
    const stripeStatus = await verifyStripeConnectReady(stripeAccountId);
    if (!stripeStatus.connected || !stripeAccountId) {
      return { success: false, error: 'This merchant is not currently accepting online card payments.' };
    }

    const requestRef = rootRef.collection('paymentRequests').doc();
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://www.my-community-hub.co.uk';

    const session = await stripe.checkout.sessions.create(
      {
        mode: 'payment',
        line_items: [
          {
            price_data: {
              currency: 'gbp',
              product_data: {
                name: `${rootData.merchantName || 'Merchant'} — ${potData.title || 'Quick Payment'}`,
              },
              unit_amount: amountPence,
            },
            quantity: 1,
          },
        ],
        success_url: `${baseUrl}/pay-merchant/${encodeURIComponent(params.merchantKey)}/receipt?status=success&req=${requestRef.id}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/pay-merchant/${encodeURIComponent(params.merchantKey)}/${encodeURIComponent(params.potId)}?status=cancelled`,
        metadata: {
          pt: 'merchant_pos_pot',
          mKey: params.merchantKey,
          potId: params.potId,
          reqId: requestRef.id,
        },
      },
      { stripeAccount: stripeAccountId }
    );

    await requestRef.set({
      status: 'pending',
      source: 'quick_pay_qr',
      totalPence: amountPence,
      potId: params.potId,
      potTitle: potData.title || '',
      eventName: potData.eventName || '',
      items: [{ name: potData.title || 'Quick Payment', qty: 1, unitPricePence: amountPence }],
      customerNote: (params.customerNote || '').trim().slice(0, 200),
      stripeSessionId: session.id,
      stripeAccountId,
      checkoutUrl: session.url || '',
      createdAt: new Date().toISOString(),
    });

    return { success: true, checkoutUrl: session.url || '' };
  } catch (error: any) {
    console.error('createPublicMerchantQrPotCheckoutAction error:', error);
    return { success: false, error: error?.message || 'Could not start checkout.' };
  }
}
