'use server';

import { initializeAdminApp } from '@/firebase/admin-app';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';

type ActionResponse = {
  success: boolean;
  error?: string;
};

export async function muteCommunityGeofenceAction(params: {
  userId: string;
  communityId: string;
  communityName?: string;
}): Promise<ActionResponse> {
  const { userId, communityId, communityName } = params;
  if (!userId || !communityId) {
    return { success: false, error: 'User ID and Community ID are required.' };
  }
  try {
    const { firestore } = initializeAdminApp();
    const userRef = firestore.collection('users').doc(userId);

    const updatePayload: Record<string, any> = {
      mutedGeofences: FieldValue.arrayUnion(communityId),
      updatedAt: Timestamp.now(),
    };
    if (communityName) {
      updatePayload[`mutedGeofenceNames.${communityId}`] = communityName;
    }

    await userRef.set(updatePayload, { merge: true });

    return { success: true };
  } catch (error: any) {
    console.error('Error in muteCommunityGeofenceAction:', error);
    return { success: false, error: error.message };
  }
}

export async function unmuteCommunityGeofenceAction(params: {
  userId: string;
  communityId: string;
}): Promise<ActionResponse> {
  const { userId, communityId } = params;
  if (!userId || !communityId) {
    return { success: false, error: 'User ID and Community ID are required.' };
  }
  try {
    const { firestore } = initializeAdminApp();
    const userRef = firestore.collection('users').doc(userId);

    await userRef.update({
      mutedGeofences: FieldValue.arrayRemove(communityId),
      [`mutedGeofenceNames.${communityId}`]: FieldValue.delete(),
      updatedAt: Timestamp.now(),
    });

    return { success: true };
  } catch (error: any) {
    console.error('Error in unmuteCommunityGeofenceAction:', error);
    return { success: false, error: error.message };
  }
}

export async function getCommuteListCommunitiesAction(userId: string): Promise<{
  success: boolean;
  items: Array<{ id: string; name: string }>;
  error?: string;
}> {
  if (!userId) {
    return { success: false, items: [], error: 'User ID is required.' };
  }
  try {
    const { firestore } = initializeAdminApp();
    const userSnap = await firestore.collection('users').doc(userId).get();
    if (!userSnap.exists) {
      return { success: true, items: [] };
    }
    const data = userSnap.data() || {};
    const ids: string[] = Array.isArray(data.mutedGeofences) ? data.mutedGeofences : [];
    const savedNames: Record<string, string> = data.mutedGeofenceNames || {};

    if (ids.length === 0) {
      return { success: true, items: [] };
    }

    const items = await Promise.all(
      ids.map(async (id) => {
        if (savedNames[id]) {
          return { id, name: savedNames[id] };
        }
        try {
          const commSnap = await firestore.collection('communities').doc(id).get();
          const commData = commSnap.exists ? commSnap.data() : null;
          return { id, name: commData?.name || id };
        } catch {
          return { id, name: id };
        }
      })
    );

    return { success: true, items };
  } catch (error: any) {
    console.error('Error in getCommuteListCommunitiesAction:', error);
    return { success: false, items: [], error: error.message };
  }
}
