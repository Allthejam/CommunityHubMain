'use server';

import { initializeAdminApp, findCommunityLeaderIds } from "@/firebase/admin-app";
import { Timestamp } from "firebase-admin/firestore";

type ActionResponse = {
  success: boolean;
  error?: string;
};

export type CharityData = {
    title: string;
    category: string;
    address: string;
    description: string;
    website: string;
    email: string;
    phone: string;
    image: string | null;
    communityId: string;
    registrationNumber?: string;
    metaTitle?: string;
    metaDescription?: string;
};

export type CharityApplicationData = {
    title: string;
    description: string;
    website: string;
    contactPerson: string;
    contactNumber: string;
    image: string | null;
    communityId: string;
    userId?: string;
};

export async function getCharitiesAction(communityId: string): Promise<{ success: boolean; data?: any[]; error?: string }> {
    if (!communityId) return { success: false, error: 'Community ID required' };
    try {
        const isDemo = communityId === '9ayHMyZf4SRw2gof1AM9' || communityId === 'c_showhome';
        const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
        const snapshot = await firestore.collection('charities')
            .where('communityId', '==', communityId)
            .get();
        const items = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
        }));
        return { success: true, data: items };
    } catch (error: any) {
        console.error('Error fetching charities:', error);
        return { success: false, error: error.message };
    }
}

export async function applyForCharityListingAction(data: CharityApplicationData): Promise<ActionResponse> {
    const isDemo = data.communityId === '9ayHMyZf4SRw2gof1AM9' || data.communityId === 'c_showhome';
    const effectiveUserId = data.userId || (isDemo ? 'demo-personal' : '');
    if (!data.communityId || !data.title || !data.description || !effectiveUserId) {
        return { success: false, error: 'Missing required application fields.' };
    }
    try {
        const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
        const charityRef = firestore.collection('charities').doc();
        await charityRef.set({
            title: data.title,
            category: 'Community Support',
            description: data.description,
            website: data.website || '',
            image: data.image || null,
            communityId: data.communityId,
            submittedBy: effectiveUserId,
            contactPerson: data.contactPerson,
            contactNumber: data.contactNumber,
            status: isDemo ? 'Active' : 'Pending',
            createdAt: Timestamp.now(),
        });

        try {
            const leaderIds = await findCommunityLeaderIds(firestore, data.communityId, 1);
            if (leaderIds.length > 0) {
                await firestore.collection('notifications').add({
                    recipientId: leaderIds[0],
                    type: 'Charity Application',
                    subject: `New Charity Application: ${data.title}`,
                    from: data.contactPerson,
                    date: Timestamp.now(),
                    status: 'new',
                    relatedId: charityRef.id,
                    communityId: data.communityId,
                    targetApp: 'main'
                });
            }
        } catch (notifErr) {
            console.warn("Non-fatal warning sending charity notification:", notifErr);
        }

        return { success: true };
    } catch (error: any) {
        console.error("Error submitting charity application:", error);
        return { success: false, error: error.message };
    }
}

export async function createCharityAction(data: CharityData): Promise<ActionResponse> {
    if (!data.communityId || !data.title || !data.description) {
        return { success: false, error: 'Missing required fields.' };
    }
    try {
        const isDemo = data.communityId === '9ayHMyZf4SRw2gof1AM9' || data.communityId === 'c_showhome';
        const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
        await firestore.collection('charities').add({
            ...data,
            status: 'Pending', // All new listings must be approved
            createdAt: Timestamp.now(),
        });
        return { success: true };
    } catch (error: any) {
        console.error("Error creating charity:", error);
        return { success: false, error: error.message };
    }
}

export async function updateCharityAction(id: string, data: Partial<Omit<CharityData, 'communityId'>>, communityId?: string): Promise<ActionResponse> {
    if (!id) {
        return { success: false, error: 'Charity ID is required.' };
    }
    try {
        const isDemo = communityId === '9ayHMyZf4SRw2gof1AM9' || communityId === 'c_showhome';
        const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
        await firestore.collection('charities').doc(id).update({
            ...data,
            status: 'Pending', // Require re-approval on edit
            updatedAt: Timestamp.now(),
        });
        return { success: true };
    } catch (error: any) {
        console.error("Error updating charity:", error);
        return { success: false, error: error.message };
    }
}

export async function updateCharityStatusAction(id: string, status: 'Active' | 'Archived' | 'Pending' | 'Declined' | 'Paused', communityId?: string): Promise<ActionResponse> {
    if (!id) {
        return { success: false, error: 'Charity ID is required.' };
    }
    try {
        const isDemo = communityId === '9ayHMyZf4SRw2gof1AM9' || communityId === 'c_showhome';
        const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
        await firestore.collection('charities').doc(id).update({ status });
        return { success: true };
    } catch (error: any) {
        console.error("Error updating charity status:", error);
        return { success: false, error: error.message };
    }
}

export async function deleteCharityAction(id: string, communityId?: string): Promise<ActionResponse> {
    if (!id) {
        return { success: false, error: 'Charity ID is required.' };
    }
    try {
        const isDemo = communityId === '9ayHMyZf4SRw2gof1AM9' || communityId === 'c_showhome';
        const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
        await firestore.collection('charities').doc(id).delete();
        return { success: true };
    } catch (error: any) {
        console.error("Error deleting charity:", error);
        return { success: false, error: error.message };
    }
}