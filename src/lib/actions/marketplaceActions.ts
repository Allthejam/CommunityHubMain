
'use server';

import { initializeAdminApp } from "@/firebase/admin-app";
import { Timestamp } from "firebase-admin/firestore";
import { uploadImageAction } from "./storageActions";

type ActionResponse = {
  success: boolean;
  error?: string;
  item?: any;
};

type MarketplaceItemData = {
  ownerId: string;
  ownerName: string;
  ownerAvatar: string;
  communityId: string;
  title: string;
  description: string;
  listingType: 'For Sale' | 'To Swap' | 'Free' | 'Looking For';
  price?: number;
  image?: string | null;
};

export async function getMarketplaceListingsAction(communityId: string): Promise<{ success: boolean; data?: any[]; error?: string }> {
  if (!communityId) return { success: false, error: 'Community ID required' };
  try {
    const isDemo = communityId === '9ayHMyZf4SRw2gof1AM9' || communityId === 'c_showhome';
    const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
    const snapshot = await firestore.collection(`communities/${communityId}/marketplace`).get();
    const items = snapshot.docs.map(doc => {
      const d = doc.data();
      return {
        id: doc.id,
        ...d,
        createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : d.createdAt,
        expiresAt: d.expiresAt?.toDate ? d.expiresAt.toDate().toISOString() : d.expiresAt,
      };
    });
    return { success: true, data: items };
  } catch (error: any) {
    console.error('Error fetching marketplace listings:', error);
    return { success: false, error: error.message };
  }
}

export async function getMarketplaceListingsForCommunitiesAction(
  communityIds: string[]
): Promise<{ success: boolean; data?: any[]; error?: string }> {
  const cleanIds = Array.from(new Set((communityIds || []).filter(Boolean))).slice(0, 15);
  if (cleanIds.length === 0) return { success: true, data: [] };

  try {
    const isDemo = cleanIds.includes('9ayHMyZf4SRw2gof1AM9') || cleanIds.includes('c_showhome');
    const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
    const nowMs = Date.now();

    const perCommunityLists = await Promise.all(
      cleanIds.map(async (cid) => {
        const snapshot = await firestore.collection(`communities/${cid}/marketplace`).get();
        return snapshot.docs.map((docSnap) => {
          const d = docSnap.data() || {};
          const createdIso = d.createdAt?.toDate
            ? d.createdAt.toDate().toISOString()
            : typeof d.createdAt === 'string'
              ? d.createdAt
              : new Date().toISOString();
          const expiresIso = d.expiresAt?.toDate
            ? d.expiresAt.toDate().toISOString()
            : typeof d.expiresAt === 'string'
              ? d.expiresAt
              : null;

          return {
            id: docSnap.id,
            ownerId: d.ownerId || '',
            ownerName: d.ownerName || 'Community Member',
            ownerAvatar: d.ownerAvatar || '',
            communityId: d.communityId || cid,
            title: d.title || '',
            description: d.description || '',
            listingType: d.listingType || 'For Sale',
            price: typeof d.price === 'number' ? d.price : Number(d.price || 0),
            image: d.image || null,
            status: d.status || 'active',
            createdAt: createdIso,
            expiresAt: expiresIso,
          };
        });
      })
    );

    const merged = perCommunityLists
      .flat()
      .filter((item) => {
        if (item.status && item.status !== 'active') return false;
        if (!item.expiresAt) return true;
        const expMs = new Date(item.expiresAt).getTime();
        return isNaN(expMs) ? true : expMs > nowMs;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return { success: true, data: merged };
  } catch (error: any) {
    console.error('Error fetching multi-community marketplace listings:', error);
    return { success: false, error: error.message };
  }
}

export async function createMarketplaceListingAction(data: MarketplaceItemData): Promise<ActionResponse> {
  const isDemo = data.communityId === '9ayHMyZf4SRw2gof1AM9' || data.communityId === 'c_showhome';
  const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
  try {
    const now = new Date();
    const expiresAt = new Date();
    expiresAt.setDate(now.getDate() + 21);

    let finalImageUrl: string | null = data.image || null;
    if (finalImageUrl && finalImageUrl.startsWith('data:')) {
      try {
        const uploadRes = await uploadImageAction({
          base64Data: finalImageUrl,
          path: `marketplace/${data.communityId}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`,
        });
        if (uploadRes.success && uploadRes.url) {
          finalImageUrl = uploadRes.url;
        } else if (finalImageUrl.length > 750_000) {
          finalImageUrl = null;
        }
      } catch (uploadErr) {
        console.warn('Marketplace image upload fallback:', uploadErr);
        if (finalImageUrl && finalImageUrl.length > 750_000) {
          finalImageUrl = null;
        }
      }
    }

    const payload = {
      ...data,
      image: finalImageUrl,
      ownerId: data.ownerId || (isDemo ? 'demo-personal' : ''),
      ownerName: data.ownerName || (isDemo ? 'Demo Resident' : 'Community Member'),
      price: data.price ? Number(data.price) : 0,
      status: 'active',
      createdAt: Timestamp.now(),
      expiresAt: Timestamp.fromDate(expiresAt),
    };

    const docRef = await firestore.collection(`communities/${data.communityId}/marketplace`).add(payload);

    return {
      success: true,
      item: {
        id: docRef.id,
        ...data,
        image: finalImageUrl,
        ownerId: payload.ownerId,
        ownerName: payload.ownerName,
        price: payload.price,
        status: 'active',
        createdAt: now.toISOString(),
        expiresAt: expiresAt.toISOString(),
      },
    };
  } catch (error: any) {
    console.error("Error creating marketplace listing:", error);
    return { success: false, error: error.message };
  }
}

export async function deleteMarketplaceListingAction(params: { communityId: string, itemId: string, userId: string }): Promise<ActionResponse> {
  const { communityId, itemId, userId } = params;
  try {
    const isDemo = communityId === '9ayHMyZf4SRw2gof1AM9' || communityId === 'c_showhome';
    const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
    const itemRef = firestore.doc(`communities/${communityId}/marketplace/${itemId}`);
    const itemDoc = await itemRef.get();

    if (!itemDoc.exists && !isDemo) {
      throw new Error("Item not found.");
    }
    if (itemDoc.exists && itemDoc.data()?.ownerId !== userId && !isDemo) {
      throw new Error("You do not have permission to delete this item.");
    }

    if (itemDoc.exists) {
      await itemRef.delete();
    }
    return { success: true };
  } catch (error: any) {
    console.error("Error deleting marketplace item:", error);
    return { success: false, error: error.message };
  }
}
