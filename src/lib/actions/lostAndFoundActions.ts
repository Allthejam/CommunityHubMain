
'use server';

import { initializeAdminApp, findCommunityLeaderIds } from "@/firebase/admin-app";
import { Timestamp } from "firebase-admin/firestore";
import { uploadImageAction } from "./storageActions";

type ActionResponse = {
  success: boolean;
  error?: string;
  item?: any;
};

type ReportItemParams = {
    type: 'lost' | 'found';
    description: string;
    location: string;
    date: Date | string;
    image: string | null;
    ownerId: string;
    communityId: string;
    reporterName: string;
    isAnonymous?: boolean;
}

export async function getLostAndFoundAction(communityId: string): Promise<{ success: boolean; data?: any[]; error?: string }> {
    if (!communityId) return { success: false, error: 'Community ID required' };
    try {
        const isDemo = communityId === '9ayHMyZf4SRw2gof1AM9' || communityId === 'c_showhome';
        const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
        const snapshot = await firestore.collection('lostAndFound')
            .where('communityId', '==', communityId)
            .get();
        const items = snapshot.docs.map(doc => {
            const d = doc.data() || {};
            return {
                id: doc.id,
                ...d,
                date: d.date?.toDate ? d.date.toDate().toISOString() : d.date,
                createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : d.createdAt,
            };
        });
        return { success: true, data: items };
    } catch (error: any) {
        console.error('Error fetching lost and found:', error);
        return { success: false, error: error.message };
    }
}

export async function getLostAndFoundForCommunitiesAction(
    communityIds: string[]
): Promise<{ success: boolean; data?: any[]; error?: string }> {
    const cleanIds = Array.from(new Set((communityIds || []).filter(Boolean))).slice(0, 15);
    if (cleanIds.length === 0) return { success: true, data: [] };

    try {
        const isDemo = cleanIds.includes('9ayHMyZf4SRw2gof1AM9') || cleanIds.includes('c_showhome');
        const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);

        const lists = await Promise.all(
            cleanIds.map(async (cid) => {
                const snap = await firestore
                    .collection('lostAndFound')
                    .where('communityId', '==', cid)
                    .get();
                return snap.docs.map((docSnap) => {
                    const d = docSnap.data() || {};
                    const dateIso = d.date?.toDate
                        ? d.date.toDate().toISOString()
                        : typeof d.date === 'string'
                          ? d.date
                          : d.createdAt?.toDate
                            ? d.createdAt.toDate().toISOString()
                            : new Date().toISOString();
                    const createdIso = d.createdAt?.toDate
                        ? d.createdAt.toDate().toISOString()
                        : typeof d.createdAt === 'string'
                          ? d.createdAt
                          : dateIso;

                    return {
                        id: docSnap.id,
                        type: d.type === 'found' ? 'found' : 'lost',
                        description: d.description || '',
                        location: d.location || '',
                        date: dateIso,
                        createdAt: createdIso,
                        image: d.image || null,
                        ownerId: d.ownerId || '',
                        communityId: d.communityId || cid,
                        reporterName: d.reporterName || 'Community Member',
                        isAnonymous: d.isAnonymous === true,
                        status: d.status || 'active',
                    };
                });
            })
        );

        const merged = lists
            .flat()
            .sort((a, b) => new Date(b.createdAt || b.date).getTime() - new Date(a.createdAt || a.date).getTime());

        return { success: true, data: merged };
    } catch (error: any) {
        console.error('Error fetching multi-community lost and found:', error);
        return { success: false, error: error.message };
    }
}

export async function reportLostOrFoundItemAction(params: ReportItemParams): Promise<ActionResponse> {
    const isDemo = params.communityId === '9ayHMyZf4SRw2gof1AM9' || params.communityId === 'c_showhome';
    const effectiveOwnerId = params.ownerId || (isDemo ? 'demo-personal' : '');
    if (!params.communityId || !effectiveOwnerId) {
        return { success: false, error: 'User or community information is missing. Please make sure you are signed in.' };
    }
    
    try {
        const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
        const itemRef = firestore.collection('lostAndFound').doc();

        let finalImageUrl: string | null = params.image || null;
        if (finalImageUrl && finalImageUrl.startsWith('data:')) {
            try {
                const uploadRes = await uploadImageAction({
                    base64Data: finalImageUrl,
                    path: `lost_and_found/${params.communityId}/${itemRef.id}_${Date.now()}.jpg`,
                });
                if (uploadRes.success && uploadRes.url) {
                    finalImageUrl = uploadRes.url;
                } else if (finalImageUrl.length > 750_000) {
                    // Guard against exceeding Firestore's 1 MiB document size limit
                    finalImageUrl = null;
                }
            } catch (uploadErr) {
                console.warn('Lost & Found image upload fallback:', uploadErr);
                if (finalImageUrl && finalImageUrl.length > 750_000) {
                    finalImageUrl = null;
                }
            }
        }

        const parsedDate = params.date ? new Date(params.date) : new Date();
        const validDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
        const now = new Date();
        const reporterName = params.reporterName || (isDemo ? 'Demo Resident' : 'Community Member');
        const isAnonymous = params.isAnonymous ?? false;

        // 1. Commit the Lost & Found item FIRST so notification lookups can never block it
        await itemRef.set({
            type: params.type,
            description: params.description.trim(),
            location: params.location.trim(),
            image: finalImageUrl,
            ownerId: effectiveOwnerId,
            communityId: params.communityId,
            reporterName,
            isAnonymous,
            date: Timestamp.fromDate(validDate),
            status: 'active',
            createdAt: Timestamp.fromDate(now),
        });
        
        // 2. Notify community leaders safely using single-field index-free lookup
        try {
            const leaderIds = await findCommunityLeaderIds(firestore, params.communityId, 5);
            if (leaderIds.length > 0) {
                const notifBatch = firestore.batch();
                leaderIds.forEach((leaderId) => {
                    const notificationRef = firestore.collection('notifications').doc();
                    notifBatch.set(notificationRef, {
                        recipientId: leaderId,
                        type: 'Lost & Found Report',
                        subject: `New live ${params.type} item reported (#${itemRef.id.substring(0, 6)})`,
                        from: reporterName,
                        date: Timestamp.fromDate(now),
                        status: 'new',
                        relatedId: itemRef.id,
                        communityId: params.communityId,
                    });
                });
                await notifBatch.commit();
            }
        } catch (notifErr) {
            console.warn('Non-fatal warning notifying leaders of Lost & Found report:', notifErr);
        }

        return {
            success: true,
            item: {
                id: itemRef.id,
                type: params.type,
                description: params.description.trim(),
                location: params.location.trim(),
                image: finalImageUrl,
                ownerId: effectiveOwnerId,
                communityId: params.communityId,
                reporterName,
                isAnonymous,
                date: validDate.toISOString(),
                createdAt: now.toISOString(),
                status: 'active',
            },
        };
    } catch (error: any) {
        console.error("Error reporting lost or found item:", error);
        return { success: false, error: error.message || 'Could not report item.' };
    }
}

export async function updateLostAndFoundStatusAction(params: {
  itemId: string;
  status: 'active' | 'resolved' | 'rejected' | 'deleted';
  communityId: string;
}): Promise<ActionResponse> {
  const { itemId, status, communityId } = params;
  if (!itemId || !status || !communityId) {
    return { success: false, error: 'Item ID, status, and community ID are required.' };
  }

  try {
    const isDemo = communityId === '9ayHMyZf4SRw2gof1AM9' || communityId === 'c_showhome';
    const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
    const itemRef = firestore.collection('lostAndFound').doc(itemId);
    await itemRef.update({ status: status });
    return { success: true };
  } catch (error: any) {
    console.error(`Error updating item ${itemId} to status ${status}:`, error);
    return { success: false, error: error.message || 'Failed to update status.' };
  }
}

export async function deleteLostAndFoundItemAction(params: {
  itemId: string;
  communityId?: string;
}): Promise<ActionResponse> {
  const { itemId, communityId } = params;
  if (!itemId) {
    return { success: false, error: 'Item ID is required.' };
  }

  try {
    const isDemo = communityId === '9ayHMyZf4SRw2gof1AM9' || communityId === 'c_showhome';
    const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
    await firestore.collection('lostAndFound').doc(itemId).delete();
    return { success: true };
  } catch (error: any) {
    console.error(`Error deleting item ${itemId}:`, error);
    return { success: false, error: error.message || 'Failed to delete item.' };
  }
}
