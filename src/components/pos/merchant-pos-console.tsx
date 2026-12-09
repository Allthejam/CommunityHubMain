'use client';

import * as React from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  QrCode,
  Plus,
  Minus,
  Trash2,
  Banknote,
  CreditCard,
  CheckCircle2,
  Loader2,
  Store,
  Receipt,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  Download,
  Printer,
  Truck,
  Sparkles,
  ShoppingBag,
  ExternalLink,
  Lock,
  Eye,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import {
  type MerchantPosType,
  type MerchantPosCatalogItem,
  type MerchantQrPot,
  type MerchantPosAuditEntry,
  type MerchantPosLineItem,
  getMerchantPosOverviewAction,
  importBusinessShopProductsAction,
  createMerchantPosCatalogItemAction,
  deleteMerchantPosCatalogItemAction,
  createMerchantQrPotAction,
  toggleMerchantQrPotAction,
  createMerchantPosQrCheckoutAction,
  getMerchantPosPaymentStatusAction,
  recordMerchantCashSaleAction,
  createCourierStripeConnectLinkAction,
} from '@/lib/actions/merchantPosActions';
import { createStripeConnectAccountLinkForBusiness } from '@/lib/actions/stripeActions';

function formatGbp(pence: number): string {
  return `£${((pence || 0) / 100).toFixed(2)}`;
}

function QrImage({ value, size = 220 }: { value: string; size?: number }) {
  const [src, setSrc] = React.useState('');
  React.useEffect(() => {
    if (!value) return;
    QRCode.toDataURL(value, { width: size * 2, margin: 2 })
      .then(setSrc)
      .catch(() => setSrc(''));
  }, [value, size]);

  if (!src) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-xl bg-muted/50 flex items-center justify-center"
      >
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="Payment QR Code" style={{ width: size, height: size }} className="rounded-xl border bg-white p-2 shadow-xs" />
  );
}

interface MerchantPosConsoleProps {
  uid: string;
  merchantType: MerchantPosType;
  merchantId: string;
  returnPath: string;
}

export function MerchantPosConsole({
  uid,
  merchantType,
  merchantId,
  returnPath,
}: MerchantPosConsoleProps) {
  const { toast } = useToast();
  const [loading, setLoading] = React.useState(true);
  const [merchantKey, setMerchantKey] = React.useState('');
  const [merchantName, setMerchantName] = React.useState('');
  const [subscriptionUnlocked, setSubscriptionUnlocked] = React.useState(merchantType === 'courier');
  const [showLockOverlay, setShowLockOverlay] = React.useState(true);
  const [stripeConnected, setStripeConnected] = React.useState(false);
  const [stripeStatusReason, setStripeStatusReason] = React.useState('');
  const [catalogItems, setCatalogItems] = React.useState<MerchantPosCatalogItem[]>([]);
  const [qrPots, setQrPots] = React.useState<MerchantQrPot[]>([]);
  const [recentSales, setRecentSales] = React.useState<MerchantPosAuditEntry[]>([]);
  const [totals, setTotals] = React.useState({ grossPence: 0, cardPence: 0, cashPence: 0, txCount: 0 });

  // Till basket state
  const [basket, setBasket] = React.useState<MerchantPosLineItem[]>([]);
  const [customAmountPounds, setCustomAmountPounds] = React.useState('');
  const [eventName, setEventName] = React.useState('');
  const [isCharging, setIsCharging] = React.useState(false);
  const [isRecordingCash, setIsRecordingCash] = React.useState(false);

  // Active QR checkout modal state
  const [activeQrModal, setActiveQrModal] = React.useState<{
    requestId: string;
    checkoutUrl: string;
    totalPence: number;
    status: 'pending' | 'paid' | 'expired';
    receiptNumber?: string;
  } | null>(null);

  // Add item form
  const [newItemName, setNewItemName] = React.useState('');
  const [newItemPrice, setNewItemPrice] = React.useState('');
  const [newItemCategory, setNewItemCategory] = React.useState('General');
  const [addingItem, setAddingItem] = React.useState(false);
  const [importingProducts, setImportingProducts] = React.useState(false);

  // Add QR standee form
  const [newPotTitle, setNewPotTitle] = React.useState('');
  const [newPotDesc, setNewPotDesc] = React.useState('');
  const [newPotEvent, setNewPotEvent] = React.useState('');
  const [newPotPresets, setNewPotPresets] = React.useState(
    merchantType === 'courier' ? '2, 3, 5, 10' : '5, 10, 15, 20'
  );
  const [creatingPot, setCreatingPot] = React.useState(false);

  // Stripe connect redirect
  const [connectingStripe, setConnectingStripe] = React.useState(false);

  const loadOverview = React.useCallback(async () => {
    if (!uid || !merchantId) return;
    setLoading(true);
    const res = await getMerchantPosOverviewAction({ uid, merchantType, merchantId });
    if (res.success) {
      setMerchantKey(res.merchantKey || '');
      setMerchantName(res.merchantName || '');
      setSubscriptionUnlocked(merchantType === 'courier' ? true : Boolean(res.subscriptionUnlocked));
      setStripeConnected(Boolean(res.stripeConnected));
      setStripeStatusReason(res.stripeStatusReason || '');
      setCatalogItems(res.catalogItems || []);
      setQrPots(res.qrPots || []);
      setRecentSales(res.recentSales || []);
      if (res.totals) setTotals(res.totals);
    } else if (res.error) {
      toast({ variant: 'destructive', title: 'Could not load Till', description: res.error });
    }
    setLoading(false);
  }, [uid, merchantType, merchantId, toast]);

  React.useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Poll Stripe payment status while QR modal is open
  React.useEffect(() => {
    if (!activeQrModal || activeQrModal.status !== 'pending' || !merchantKey) return;
    const interval = setInterval(async () => {
      const st = await getMerchantPosPaymentStatusAction({
        merchantKey,
        requestId: activeQrModal.requestId,
      });
      if (st.success && st.status && st.status !== 'pending') {
        setActiveQrModal((prev) =>
          prev
            ? {
                ...prev,
                status: st.status!,
                receiptNumber: st.receiptNumber,
              }
            : null
        );
        if (st.status === 'paid') {
          setBasket([]);
          setCustomAmountPounds('');
          loadOverview();
          toast({
            title: 'Payment Received!',
            description: `Card/QR payment confirmed (${st.receiptNumber || ''}).`,
          });
        }
      }
    }, 2500);
    return () => clearInterval(interval);
  }, [activeQrModal, merchantKey, loadOverview, toast]);

  const basketTotalPence = React.useMemo(() => {
    const itemsSum = basket.reduce((sum, i) => sum + i.unitPricePence * i.qty, 0);
    const customNum = parseFloat(customAmountPounds);
    const customPence = Number.isFinite(customNum) && customNum > 0 ? Math.round(customNum * 100) : 0;
    return itemsSum + customPence;
  }, [basket, customAmountPounds]);

  const addToBasket = (item: MerchantPosCatalogItem) => {
    setBasket((prev) => {
      const existing = prev.find((p) => p.id === item.id);
      if (existing) {
        return prev.map((p) => (p.id === item.id ? { ...p, qty: p.qty + 1 } : p));
      }
      return [...prev, { id: item.id, name: item.name, qty: 1, unitPricePence: item.pricePence }];
    });
  };

  const adjustQty = (index: number, delta: number) => {
    setBasket((prev) =>
      prev
        .map((item, idx) => (idx === index ? { ...item, qty: item.qty + delta } : item))
        .filter((item) => item.qty > 0)
    );
  };

  const handleConnectStripe = async () => {
    setConnectingStripe(true);
    try {
      const res =
        merchantType === 'courier'
          ? await createCourierStripeConnectLinkAction({ uid, returnPath })
          : await createStripeConnectAccountLinkForBusiness(merchantId, returnPath);
      if (res.success && res.url) {
        window.location.href = res.url;
      } else {
        toast({
          variant: 'destructive',
          title: 'Stripe Connect Error',
          description: res.error || 'Could not start Stripe onboarding.',
        });
      }
    } finally {
      setConnectingStripe(false);
    }
  };

  const handleImportShopProducts = async () => {
    if (merchantType === 'courier') return;
    setImportingProducts(true);
    const res = await importBusinessShopProductsAction({
      uid,
      merchantType,
      merchantId,
    });
    setImportingProducts(false);
    if (res.success) {
      toast({
        title: 'Shop Products Imported',
        description:
          (res.importedCount || 0) > 0
            ? `Added ${res.importedCount} product${res.importedCount === 1 ? '' : 's'} from your Virtual High Street shop.`
            : 'All your active shop products are already in your Till catalogue.',
      });
      loadOverview();
    } else {
      toast({ variant: 'destructive', title: 'Import failed', description: res.error });
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseFloat(newItemPrice);
    if (!newItemName.trim() || !Number.isFinite(price) || price <= 0) return;
    setAddingItem(true);
    const res = await createMerchantPosCatalogItemAction({
      uid,
      merchantType,
      merchantId,
      name: newItemName,
      pricePounds: price,
      category: newItemCategory,
    });
    setAddingItem(false);
    if (res.success) {
      setNewItemName('');
      setNewItemPrice('');
      toast({ title: 'Till item added' });
      loadOverview();
    } else {
      toast({ variant: 'destructive', title: 'Error', description: res.error });
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    const res = await deleteMerchantPosCatalogItemAction({ uid, merchantType, merchantId, itemId });
    if (res.success) {
      loadOverview();
    }
  };

  const handleChargeByQr = async () => {
    const customNum = parseFloat(customAmountPounds);
    const customAmountPence =
      Number.isFinite(customNum) && customNum > 0 ? Math.round(customNum * 100) : 0;
    setIsCharging(true);
    const res = await createMerchantPosQrCheckoutAction({
      uid,
      merchantType,
      merchantId,
      items: basket,
      customAmountPence,
      eventName,
    });
    setIsCharging(false);
    if (res.success && res.requestId && res.checkoutUrl) {
      setActiveQrModal({
        requestId: res.requestId,
        checkoutUrl: res.checkoutUrl,
        totalPence: res.totalPence || basketTotalPence,
        status: 'pending',
      });
    } else {
      toast({ variant: 'destructive', title: 'Could not generate QR', description: res.error });
    }
  };

  const handleRecordCash = async () => {
    const customNum = parseFloat(customAmountPounds);
    const customAmountPence =
      Number.isFinite(customNum) && customNum > 0 ? Math.round(customNum * 100) : 0;
    setIsRecordingCash(true);
    const res = await recordMerchantCashSaleAction({
      uid,
      merchantType,
      merchantId,
      items: basket,
      customAmountPence,
      eventName,
    });
    setIsRecordingCash(false);
    if (res.success) {
      toast({
        title: 'Cash Sale Recorded',
        description: `Receipt ${res.receiptNumber} saved to your Sales Log.`,
      });
      setBasket([]);
      setCustomAmountPounds('');
      loadOverview();
    } else {
      toast({ variant: 'destructive', title: 'Error', description: res.error });
    }
  };

  const handleCreatePot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPotTitle.trim()) return;
    setCreatingPot(true);
    const presetAmounts = newPotPresets
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 1);
    const res = await createMerchantQrPotAction({
      uid,
      merchantType,
      merchantId,
      title: newPotTitle,
      description: newPotDesc,
      eventName: newPotEvent,
      presetAmounts,
    });
    setCreatingPot(false);
    if (res.success) {
      setNewPotTitle('');
      setNewPotDesc('');
      setNewPotEvent('');
      toast({ title: 'Quick-Pay QR Created' });
      loadOverview();
    } else {
      toast({ variant: 'destructive', title: 'Error', description: res.error });
    }
  };

  const handlePrintStandee = async (pot: MerchantQrPot) => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://www.my-community-hub.co.uk';
    const url = `${origin}/pay-merchant/${encodeURIComponent(merchantKey)}/${encodeURIComponent(pot.id)}`;
    const qrData = await QRCode.toDataURL(url, { width: 420, margin: 2 });
    const win = window.open('', '_blank', 'width=720,height=960');
    if (!win) return;
    win.document.write(`<!doctype html>
<html>
<head>
  <title>${pot.title} — Quick-Pay QR Standee</title>
  <style>
    @page { size: A5 portrait; margin: 12mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 0; text-align: center; color: #0f172a; }
    .card { border: 3px solid #0284c7; border-radius: 20px; padding: 28px; max-width: 460px; margin: 20px auto; }
    .badge { display: inline-block; background: #e0f2fe; color: #0369a1; font-weight: 800; font-size: 12px; padding: 6px 14px; border-radius: 999px; text-transform: uppercase; letter-spacing: 0.06em; }
    h1 { font-size: 26px; margin: 14px 0 8px; }
    p { font-size: 14px; color: #475569; margin: 0 0 18px; }
    img { width: 260px; height: 260px; border: 1px solid #cbd5e1; border-radius: 14px; padding: 10px; }
    .sub { font-size: 12px; font-weight: 700; margin-top: 14px; color: #0f172a; }
    .foot { font-size: 11px; color: #64748b; margin-top: 16px; border-top: 1px solid #e2e8f0; padding-top: 12px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${merchantName}</div>
    <h1>${pot.title}</h1>
    ${pot.description ? `<p>${pot.description}</p>` : '<p>Scan with your phone camera to pay securely with Apple Pay, Google Pay, or Card.</p>'}
    <img src="${qrData}" alt="QR Code" onload="window.print()" />
    <div class="sub">SCAN TO PAY • APPLE PAY • GOOGLE PAY • CARD</div>
    <div class="foot">Powered by Community Hub • 0% Platform Fee</div>
  </div>
</body>
</html>`);
    win.document.close();
  };

  const handleExportCsv = () => {
    const headers = ['Receipt #', 'Date', 'Method', 'Source', 'Event', 'Items', 'Gross (£)'];
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      headers.map(esc).join(','),
      ...recentSales.map((s) =>
        [
          s.receiptNumber,
          s.createdAt,
          s.paymentMethod === 'cash' ? 'Cash' : 'Card / QR',
          s.source,
          s.eventName || s.potTitle || '',
          (s.items || []).map((i) => `${i.qty}x ${i.name}`).join('; '),
          ((s.grossAmountPence || 0) / 100).toFixed(2),
        ]
          .map(esc)
          .join(',')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${merchantKey}-pos-sales.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const roleHeading =
    merchantType === 'courier'
      ? 'Doorstep Till & Tip QR'
      : merchantType === 'enterprise'
        ? 'Enterprise Event Till & QR Payments'
        : 'Market & Event Mobile Till';

  const roleSub =
    merchantType === 'courier'
      ? 'Take instant contactless QR payments or customer tips at the doorstep, and log cash-in-hand deliveries — 0% Community Hub commission.'
      : 'Take contactless Apple Pay, Google Pay & card payments at farmers markets, pop-up stalls, or events using just your phone — 0% Community Hub commission (Stripe standard card fee only).';

  const publicOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://www.my-community-hub.co.uk';

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-teal-600" />
      </div>
    );
  }

  const isPreviewLocked = merchantType !== 'courier' && !subscriptionUnlocked;
  const billingHref = merchantType === 'enterprise' ? '/enterprise/billing' : '/business/billing';
  const listingsHref = merchantType === 'enterprise' ? '/enterprise/groups' : '/business/listings';

  const displayCatalogItems: MerchantPosCatalogItem[] =
    isPreviewLocked && catalogItems.length === 0
      ? [
          { id: 'demo-1', name: 'Artisan Coffee', pricePence: 350, category: 'Drinks', active: true, createdAt: '' },
          { id: 'demo-2', name: 'Sourdough Loaf', pricePence: 450, category: 'Bakery', active: true, createdAt: '' },
          { id: 'demo-3', name: 'Local Honey Jar', pricePence: 650, category: 'Pantry', active: true, createdAt: '' },
          { id: 'demo-4', name: 'Homemade Cake Slice', pricePence: 380, category: 'Bakery', active: true, createdAt: '' },
          { id: 'demo-5', name: 'Market Tote Bag', pricePence: 1200, category: 'Merch', active: true, createdAt: '' },
          { id: 'demo-6', name: 'Local Gift Hamper', pricePence: 2400, category: 'Gifts', active: true, createdAt: '' },
        ]
      : catalogItems;

  const displayBasket: MerchantPosLineItem[] =
    isPreviewLocked && basket.length === 0
      ? [
          { name: 'Artisan Coffee', qty: 2, unitPricePence: 350 },
          { name: 'Sourdough Loaf', qty: 1, unitPricePence: 450 },
        ]
      : basket;

  const displayBasketTotalPence = isPreviewLocked && basket.length === 0 ? 1150 : basketTotalPence;

  return (
    <div className="relative space-y-5">
      {/* Sticky/Top Preview Mode Bar when locked */}
      {isPreviewLocked && (
        <div className="rounded-xl border-2 border-amber-400/80 bg-gradient-to-r from-amber-50 via-white to-teal-50 dark:from-amber-950/40 dark:via-slate-900 dark:to-teal-950/40 p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <Badge className="bg-amber-500 text-slate-950 font-bold text-[10px] uppercase tracking-wider">
                  Preview Mode &bull; Read-Only
                </Badge>
                <span className="font-bold text-foreground">
                  Subscribe to unlock live contactless QR payments &amp; till controls
                </span>
              </div>
              <p className="text-muted-foreground mt-0.5">
                You&apos;re viewing a non-functional preview of the Mobile Event Till with sample items.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!showLockOverlay && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowLockOverlay(true)}
                className="h-8 text-xs gap-1.5 font-semibold"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                Show Upgrade Info
              </Button>
            )}
            <Button
              asChild
              size="sm"
              className="h-8 text-xs bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-700 hover:to-sky-700 text-white font-bold"
            >
              <Link href={listingsHref}>Activate a Subscription</Link>
            </Button>
          </div>
        </div>
      )}

      {/* Dismissible Upgrade Popup Overlay (faded till visible behind) */}
      {isPreviewLocked && showLockOverlay && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Market & Event Mobile Till Subscriber Perk"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[2px]"
        >
          <Card className="relative w-full max-w-xl border-t-4 border-t-amber-500 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <button
              type="button"
              onClick={() => setShowLockOverlay(false)}
              className="absolute top-3 right-3 z-10 rounded-full p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              aria-label="Hide notice and preview till"
              title="Hide notice & preview till"
            >
              <X className="h-4 w-4" />
            </button>
            <CardHeader className="text-center space-y-3 bg-gradient-to-b from-amber-50/70 to-transparent dark:from-amber-950/30 pb-4">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-600 flex items-center justify-center">
                <Lock className="h-7 w-7" />
              </div>
              <Badge className="mx-auto bg-amber-500 text-slate-950 font-bold text-[10px] uppercase tracking-wider">
                Subscriber Perk &bull; 0% Commission POS
              </Badge>
              <CardTitle className="text-2xl font-black">{roleHeading}</CardTitle>
              <CardDescription className="text-sm max-w-lg mx-auto leading-relaxed">
                The Mobile Event Till &amp; Quick-Pay QR Standee console is included as a free perk with any active{' '}
                <strong>{merchantType === 'enterprise' ? 'Enterprise' : 'Business'} Listing or Storefront subscription</strong>{' '}
                for <strong>{merchantName || 'this account'}</strong>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs text-center">
              <div className="rounded-xl border bg-muted/30 p-4 text-left space-y-1.5">
                <p className="font-bold text-foreground">What unlocks automatically once subscribed:</p>
                <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                  <li>Take Apple Pay, Google Pay &amp; Card payments at markets &amp; events using just your phone</li>
                  <li>One-click import of your Virtual High Street shop products into your mobile till</li>
                  <li>Printable reusable Quick-Pay QR counter standees &amp; CSV sales receipts</li>
                  <li><strong>0% Community Hub commission</strong> (standard Stripe card processing fee only)</li>
                </ul>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                <Button asChild className="bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-700 hover:to-sky-700 text-white font-bold">
                  <Link href={listingsHref}>Activate a Subscription</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href={billingHref}>Manage Billing</Link>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowLockOverlay(false)}
                  className="gap-1.5 text-muted-foreground hover:text-foreground"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Hide &amp; Preview Till
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Real Till Console — faded & non-functional when unsubscribed */}
      <div
        aria-disabled={isPreviewLocked}
        className={
          isPreviewLocked
            ? 'space-y-6 opacity-55 pointer-events-none select-none grayscale-[15%] transition-opacity'
            : 'space-y-6'
        }
      >
      {/* Hero Banner */}
      <div className="rounded-2xl overflow-hidden border-2 border-teal-300/80 dark:border-teal-700/60 shadow-md bg-gradient-to-r from-slate-900 via-teal-800 to-sky-700 text-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-white/20 text-white border-white/30 text-[10px] font-bold uppercase tracking-wider">
                <Sparkles className="h-3 w-3 mr-1" /> Back-Office POS
              </Badge>
              <Badge className="bg-emerald-500/25 text-emerald-100 border-emerald-400/40 text-[10px] font-bold">
                0% Community Hub Commission
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black flex items-center gap-2.5">
              {merchantType === 'courier' ? (
                <Truck className="h-7 w-7 text-teal-200 shrink-0" />
              ) : (
                <Store className="h-7 w-7 text-teal-200 shrink-0" />
              )}
              {roleHeading}
            </h1>
            <p className="text-sm text-sky-100 leading-relaxed">{roleSub}</p>
          </div>

          <div className="flex flex-col items-end gap-2">
            <Badge className="bg-black/30 text-white border-white/20 px-3 py-1 text-xs">
              Active Account: <strong className="ml-1">{merchantName}</strong>
            </Badge>
            <Button
              size="sm"
              variant="outline"
              onClick={loadOverview}
              className="bg-white/15 border-white/30 text-white hover:bg-white/25 text-xs gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
        </div>
      </div>

      {/* Stripe Connect Status Banner */}
      {stripeConnected ? (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-800 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 font-semibold">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              Stripe Connected — QR Card, Apple Pay &amp; Google Pay payments settle directly to your bank (0% Community Hub fee).
            </span>
          </div>
          <Button size="sm" variant="outline" onClick={handleConnectStripe} disabled={connectingStripe} className="h-7 text-xs">
            Manage Stripe
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-300 bg-amber-50/80 dark:bg-amber-950/30 dark:border-amber-800 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5 text-amber-950 dark:text-amber-200 max-w-2xl">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Connect Stripe to Enable Live QR / Card Payments</p>
              <p className="text-amber-900/80 dark:text-amber-200/80 mt-0.5">
                {stripeStatusReason || 'Complete Stripe onboarding so payments go straight to your bank. Cash sales logging is ready to use right now.'}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            onClick={handleConnectStripe}
            disabled={connectingStripe}
            className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold gap-1.5"
          >
            {connectingStripe && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Connect Stripe
          </Button>
        </div>
      )}

      {/* Transparent Stripe Fee & 0% Platform Commission Notice */}
      <div className="rounded-xl border border-sky-200 dark:border-sky-800/60 bg-sky-50/60 dark:bg-sky-950/20 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-start gap-2.5 text-sky-950 dark:text-sky-100">
          <CreditCard className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-bold">
              0% Community Hub Commission &bull; Stripe Card Processing Fees Apply Per Transaction
            </p>
            <p className="text-sky-900/80 dark:text-sky-200/80 leading-relaxed">
              Community Hub takes <strong>£0 commission</strong>. Card &amp; QR payments go directly into your connected Stripe account, and Stripe deducts its standard processing fee from each transaction (typically <strong>1.5% + 20p</strong> for standard UK cards; higher for European/international cards). <strong>Cash sales logged here have £0 fees.</strong>
            </p>
          </div>
        </div>
        <Badge className="bg-emerald-600 text-white shrink-0 w-fit text-[10px] font-bold">
          0% Platform Fee
        </Badge>
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="till" className="space-y-4">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="till" className="gap-1.5">
            <CreditCard className="h-4 w-4" /> Mobile Till
          </TabsTrigger>
          <TabsTrigger value="qr" className="gap-1.5">
            <QrCode className="h-4 w-4" /> {merchantType === 'courier' ? 'Tip & Quick-Pay QR' : 'Quick-Pay QR Standees'}
          </TabsTrigger>
          <TabsTrigger value="sales" className="gap-1.5">
            <Receipt className="h-4 w-4" /> Sales &amp; Receipts ({totals.txCount})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: MOBILE TILL */}
        <TabsContent value="till" className="space-y-4">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left: Quick Items & Add Item */}
            <div className="lg:col-span-7 space-y-4">
              <Card>
                <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base font-bold">Quick-Tap Till Items</CardTitle>
                    <CardDescription className="text-xs">
                      Tap items to add them to the customer&apos;s basket
                    </CardDescription>
                  </div>
                  {merchantType !== 'courier' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleImportShopProducts}
                      disabled={importingProducts}
                      className="h-8 text-xs gap-1.5 font-semibold"
                    >
                      {importingProducts ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ShoppingBag className="h-3.5 w-3.5 text-teal-600" />
                      )}
                      Import Shop Products
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="space-y-4">
                  {displayCatalogItems.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6 border border-dashed rounded-xl">
                      No quick-tap items yet. Add items below{merchantType !== 'courier' ? ' or click "Import Shop Products"' : ''}, or type a custom amount on the right.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {displayCatalogItems.map((item) => (
                        <div
                          key={item.id}
                          className="relative group rounded-xl border bg-card hover:border-teal-500 transition-colors p-3 flex flex-col justify-between gap-1.5"
                        >
                          <button
                            type="button"
                            onClick={() => addToBasket(item)}
                            className="text-left space-y-1 w-full"
                          >
                            <p className="font-bold text-xs leading-snug line-clamp-2 pr-4">{item.name}</p>
                            <p className="text-sm font-black text-teal-700 dark:text-teal-300">
                              {formatGbp(item.pricePence)}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(item.id)}
                            className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-rose-600 transition-opacity"
                            title="Remove item"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick Add Item Form */}
                  <form onSubmit={handleAddItem} className="pt-3 border-t grid grid-cols-12 gap-2 items-end">
                    <div className="col-span-6 space-y-1">
                      <Label className="text-[11px] font-semibold">New Till Item</Label>
                      <Input
                        placeholder={merchantType === 'courier' ? 'e.g. Local Delivery' : 'e.g. Sourdough Loaf'}
                        value={newItemName}
                        onChange={(e) => setNewItemName(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="col-span-3 space-y-1">
                      <Label className="text-[11px] font-semibold">Price (£)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="4.50"
                        value={newItemPrice}
                        onChange={(e) => setNewItemPrice(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="col-span-3">
                      <Button type="submit" size="sm" disabled={addingItem} className="w-full h-8 text-xs gap-1">
                        <Plus className="h-3.5 w-3.5" /> Add
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            </div>

            {/* Right: Current Sale Basket */}
            <div className="lg:col-span-5">
              <Card className="border-t-4 border-t-teal-600 shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-bold flex items-center justify-between">
                    <span>Current Sale</span>
                    <span className="text-xl font-black text-teal-700 dark:text-teal-300">
                      {formatGbp(displayBasketTotalPence)}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold">Event / Stall / Job Label (Optional)</Label>
                    <Input
                      placeholder={
                        merchantType === 'courier'
                          ? 'e.g. Doorstep Order #104'
                          : 'e.g. Saturday Town Market'
                      }
                      value={eventName}
                      onChange={(e) => setEventName(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>

                  {displayBasket.length > 0 && (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {displayBasket.map((line, idx) => (
                        <div
                          key={`${line.name}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-2"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate">{line.name}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {formatGbp(line.unitPricePence)} each
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="h-6 w-6"
                              onClick={() => adjustQty(idx, -1)}
                            >
                              <Minus className="h-3 w-3" />
                            </Button>
                            <span className="w-5 text-center font-bold">{line.qty}</span>
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="h-6 w-6"
                              onClick={() => adjustQty(idx, 1)}
                            >
                              <Plus className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold">Add Custom Amount (£)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00"
                      value={customAmountPounds}
                      onChange={(e) => setCustomAmountPounds(e.target.value)}
                      className="h-9 text-sm font-bold"
                    />
                  </div>

                  <div className="space-y-2 pt-2 border-t">
                    <Button
                      type="button"
                      disabled={isCharging || !stripeConnected || basketTotalPence < 50}
                      onClick={handleChargeByQr}
                      className="w-full h-11 bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-700 hover:to-sky-700 text-white font-bold gap-2 text-sm"
                    >
                      {isCharging ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <QrCode className="h-4 w-4" />
                      )}
                      Charge {formatGbp(basketTotalPence)} by QR / Card
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={isRecordingCash || basketTotalPence <= 0}
                      onClick={handleRecordCash}
                      className="w-full h-10 font-bold gap-2 text-xs"
                    >
                      {isRecordingCash ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Banknote className="h-4 w-4 text-emerald-600" />
                      )}
                      Record {formatGbp(basketTotalPence)} Cash Sale
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* TAB 2: REUSABLE QUICK-PAY / TIP QR STANDEES */}
        <TabsContent value="qr" className="space-y-4">
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-5 h-fit border-t-4 border-t-sky-600">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-bold">
                  {merchantType === 'courier' ? 'Create Doorstep / Tip QR' : 'Create Reusable Quick-Pay QR'}
                </CardTitle>
                <CardDescription className="text-xs">
                  Print and place on your stall counter, van window, or phone screen so customers can scan and pay any amount.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreatePot} className="space-y-3 text-xs">
                  <div className="space-y-1">
                    <Label className="font-semibold">QR Title *</Label>
                    <Input
                      required
                      placeholder={
                        merchantType === 'courier'
                          ? 'e.g. Courier Tip Jar / Doorstep Pay'
                          : 'e.g. Town Market Stall Quick-Pay'
                      }
                      value={newPotTitle}
                      onChange={(e) => setNewPotTitle(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="font-semibold">Short Note (Optional)</Label>
                    <Input
                      placeholder="e.g. Scan to pay securely with Apple Pay or Card"
                      value={newPotDesc}
                      onChange={(e) => setNewPotDesc(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="font-semibold">Preset £ Amounts (comma separated)</Label>
                    <Input
                      value={newPotPresets}
                      onChange={(e) => setNewPotPresets(e.target.value)}
                      placeholder="5, 10, 15, 20"
                    />
                  </div>
                  <Button type="submit" disabled={creatingPot} className="w-full bg-sky-600 hover:bg-sky-700 text-white font-bold gap-1.5">
                    {creatingPot && <Loader2 className="h-4 w-4 animate-spin" />}
                    Create Quick-Pay QR
                  </Button>
                </form>
              </CardContent>
            </Card>

            <div className="lg:col-span-7 space-y-4">
              {qrPots.length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="py-12 text-center text-xs text-muted-foreground">
                    No reusable Quick-Pay QR standees created yet.
                  </CardContent>
                </Card>
              ) : (
                qrPots.map((pot) => {
                  const potUrl = `${publicOrigin}/pay-merchant/${encodeURIComponent(merchantKey)}/${encodeURIComponent(pot.id)}`;
                  return (
                    <Card key={pot.id}>
                      <CardContent className="p-4 flex flex-col sm:flex-row items-center gap-4">
                        <QrImage value={potUrl} size={132} />
                        <div className="flex-1 space-y-2 text-xs w-full">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-bold text-sm">{pot.title}</h3>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-muted-foreground">
                                {pot.active ? 'Active' : 'Paused'}
                              </span>
                              <Switch
                                checked={pot.active}
                                onCheckedChange={async (checked) => {
                                  await toggleMerchantQrPotAction({
                                    uid,
                                    merchantType,
                                    merchantId,
                                    potId: pot.id,
                                    active: checked,
                                  });
                                  loadOverview();
                                }}
                              />
                            </div>
                          </div>
                          {pot.description && <p className="text-muted-foreground">{pot.description}</p>}
                          <p className="font-semibold text-teal-700 dark:text-teal-300">
                            Taken via QR: {formatGbp((pot.totalCardPence || 0) + (pot.totalCashPence || 0))} ({pot.txCount || 0} payments)
                          </p>
                          <div className="flex flex-wrap gap-2 pt-1">
                            <Button size="sm" variant="outline" onClick={() => handlePrintStandee(pot)} className="h-8 text-xs gap-1.5">
                              <Printer className="h-3.5 w-3.5 text-teal-600" /> Print Standee
                            </Button>
                            <Button size="sm" variant="ghost" asChild className="h-8 text-xs gap-1">
                              <a href={potUrl} target="_blank" rel="noopener noreferrer">
                                <ExternalLink className="h-3.5 w-3.5" /> Open Pay Link
                              </a>
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </div>
          </div>
        </TabsContent>

        {/* TAB 3: SALES & RECEIPTS AUDIT */}
        <TabsContent value="sales" className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card>
              <CardHeader className="py-3">
                <CardDescription className="text-xs">Total Taken</CardDescription>
                <CardTitle className="text-xl font-black text-teal-700 dark:text-teal-300">
                  {formatGbp(totals.grossPence)}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="py-3">
                <CardDescription className="text-xs">Card / QR Sales</CardDescription>
                <CardTitle className="text-xl font-black text-sky-600">{formatGbp(totals.cardPence)}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="py-3">
                <CardDescription className="text-xs">Cash Sales</CardDescription>
                <CardTitle className="text-xl font-black text-emerald-600">{formatGbp(totals.cashPence)}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="py-3">
                <CardDescription className="text-xs">Transactions</CardDescription>
                <CardTitle className="text-xl font-black">{totals.txCount}</CardTitle>
              </CardHeader>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base font-bold">Recent Sales &amp; Receipts</CardTitle>
                <CardDescription className="text-xs">Exportable audit trail for bookkeeping</CardDescription>
              </div>
              {recentSales.length > 0 && (
                <Button size="sm" variant="outline" onClick={handleExportCsv} className="h-8 text-xs gap-1.5">
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {recentSales.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-8">No sales recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {recentSales.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-lg border p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold">{s.receiptNumber}</span>
                          <Badge
                            variant="secondary"
                            className={
                              s.paymentMethod === 'cash'
                                ? 'bg-emerald-100 text-emerald-800 text-[10px]'
                                : 'bg-sky-100 text-sky-800 text-[10px]'
                            }
                          >
                            {s.paymentMethod === 'cash' ? 'Cash' : 'Card / QR'}
                          </Badge>
                          {(s.eventName || s.potTitle) && (
                            <span className="text-muted-foreground">{s.eventName || s.potTitle}</span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {(s.items || []).map((i) => `${i.qty}× ${i.name}`).join(', ')} •{' '}
                          {new Date(s.createdAt).toLocaleString('en-GB')}
                        </p>
                      </div>
                      <span className="font-black text-sm">{formatGbp(s.grossAmountPence)}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Live Customer QR Checkout Modal */}
      <Dialog open={Boolean(activeQrModal)} onOpenChange={(o) => !o && setActiveQrModal(null)}>
        {activeQrModal && (
          <DialogContent className="max-w-sm text-center">
            <DialogHeader>
              <DialogTitle className="text-center font-black">
                {activeQrModal.status === 'paid'
                  ? 'Payment Confirmed!'
                  : `Ask Customer to Scan — ${formatGbp(activeQrModal.totalPence)}`}
              </DialogTitle>
              <DialogDescription className="text-center text-xs">
                {activeQrModal.status === 'paid'
                  ? `Receipt ${activeQrModal.receiptNumber} saved automatically.`
                  : 'Customer scans with their phone camera to pay via Apple Pay, Google Pay, or Card.'}
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col items-center justify-center py-3 space-y-3">
              {activeQrModal.status === 'paid' ? (
                <div className="py-6 space-y-2">
                  <CheckCircle2 className="h-16 w-16 text-emerald-600 mx-auto" />
                  <p className="text-2xl font-black text-emerald-700">{formatGbp(activeQrModal.totalPence)}</p>
                  <p className="font-mono text-xs text-muted-foreground">{activeQrModal.receiptNumber}</p>
                </div>
              ) : (
                <>
                  <QrImage value={activeQrModal.checkoutUrl} size={230} />
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
                    <span>Waiting for customer payment...</span>
                  </div>
                  <Button size="sm" variant="link" asChild className="text-xs">
                    <a href={activeQrModal.checkoutUrl} target="_blank" rel="noopener noreferrer">
                      Open Checkout Link Directly <ExternalLink className="h-3 w-3 ml-1" />
                    </a>
                  </Button>
                </>
              )}
            </div>

            <Button
              type="button"
              variant={activeQrModal.status === 'paid' ? 'default' : 'outline'}
              onClick={() => setActiveQrModal(null)}
              className="w-full"
            >
              {activeQrModal.status === 'paid' ? 'Done — Next Customer' : 'Close'}
            </Button>
          </DialogContent>
        )}
      </Dialog>
      </div>
    </div>
  );
}
