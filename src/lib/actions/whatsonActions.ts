
'use server';

import { initializeAdminApp } from "@/firebase/admin-app";
import { Timestamp } from "firebase-admin/firestore";
import { uploadImageAction } from "./storageActions";

type ActionResponse = {
  success: boolean;
  error?: string;
};

type ItemData = {
    communityId: string;
    title: string;
    category: string;
    description: string;
    address: string;
    website: string;
    phone: string;
    email: string;
    social: string;
    openingHours: any;
    image: string | null;
    metaTitle?: string;
    metaDescription?: string;
    scope?: 'in' | 'around';
    areaName?: string;
};

async function resolveWhatsonImage(rawImage: string | null | undefined, communityId: string): Promise<string | null | undefined> {
    if (!rawImage || !rawImage.startsWith('data:')) return rawImage;
    try {
        const res = await uploadImageAction({
            base64Data: rawImage,
            path: `whatson/${communityId}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`,
        });
        if (res.success && res.url) return res.url;
    } catch (err) {
        console.warn("What's On image upload fallback:", err);
    }
    return rawImage.length > 750_000 ? null : rawImage;
}

export async function createWhatsonItemAction(data: ItemData): Promise<ActionResponse> {
    try {
        const isDemo = data.communityId === '9ayHMyZf4SRw2gof1AM9' || data.communityId === 'c_showhome';
        const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
        const imageUrl = await resolveWhatsonImage(data.image, data.communityId);
        await firestore.collection('whatson').add({
            ...data,
            image: imageUrl ?? null,
            status: 'Active',
            createdAt: Timestamp.now(),
        });
        return { success: true };
    } catch (error: any) {
        console.error("Error creating 'What's On' item:", error);
        return { success: false, error: error.message };
    }
}

export async function updateWhatsonItemAction(params: { communityId: string, itemId: string, data: Partial<ItemData> }): Promise<ActionResponse> {
    const { communityId, itemId, data } = params;
    try {
        const isDemo = communityId === '9ayHMyZf4SRw2gof1AM9' || communityId === 'c_showhome';
        const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
        const itemRef = firestore.collection('whatson').doc(itemId);
        const nextData: Partial<ItemData> = { ...data };
        if (nextData.image && nextData.image.startsWith('data:')) {
            nextData.image = (await resolveWhatsonImage(nextData.image, communityId)) ?? null;
        }
        await itemRef.update({
            ...nextData,
            updatedAt: Timestamp.now(),
        });
        return { success: true };
    } catch (error: any) {
        console.error("Error updating 'What's On' item:", error);
        return { success: false, error: error.message };
    }
}

export async function updateWhatsonStatusAction(params: {
  communityId: string;
  itemId: string;
  status: 'Active' | 'Temporarily Closed' | 'Archived';
}): Promise<ActionResponse> {
    const { communityId, itemId, status } = params;
    try {
        const isDemo = communityId === '9ayHMyZf4SRw2gof1AM9' || communityId === 'c_showhome';
        const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
        const itemRef = firestore.collection('whatson').doc(itemId);
        await itemRef.update({ status });
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function deleteWhatsonItemAction(params: {
  communityId: string;
  itemId: string;
}): Promise<ActionResponse> {
    const { communityId, itemId } = params;
     try {
        const isDemo = communityId === '9ayHMyZf4SRw2gof1AM9' || communityId === 'c_showhome';
        const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
        await firestore.collection('whatson').doc(itemId).delete();
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

    