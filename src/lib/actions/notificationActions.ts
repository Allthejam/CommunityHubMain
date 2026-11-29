
'use server';

import 'dotenv/config';
import { initializeAdminApp } from "@/firebase/admin-app";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import * as webpush from 'web-push';

type ActionResponse = {
  success: boolean;
  error?: string;
};

const DEFAULT_VAPID_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
  'BGl1ZM5bQwHkzV_0gXhyTCSjJDn-Hz_0PqQAeP1EQk2_A1kjc7yWCZOgjKZScUTUcUB2G1BaNW3bmaV6SZqEFA4';

let cachedVapidReady = false;

async function ensureVapidConfigured(firestore: FirebaseFirestore.Firestore): Promise<boolean> {
  if (cachedVapidReady) return true;

  const envPrivateKey = process.env.VAPID_PRIVATE_KEY;
  if (envPrivateKey && DEFAULT_VAPID_PUBLIC_KEY) {
    webpush.setVapidDetails(
      'mailto:tech@my-community-hub.co.uk',
      DEFAULT_VAPID_PUBLIC_KEY,
      envPrivateKey
    );
    cachedVapidReady = true;
    // Automatically sync to Firestore platform_settings/web_push so cloud deployments have it without storing secrets in git
    firestore
      .collection('platform_settings')
      .doc('web_push')
      .set(
        {
          publicKey: DEFAULT_VAPID_PUBLIC_KEY,
          privateKey: envPrivateKey,
          updatedAt: Timestamp.now(),
        },
        { merge: true }
      )
      .catch(() => {});
    return true;
  }

  try {
    const snap = await firestore.collection('platform_settings').doc('web_push').get();
    if (snap.exists) {
      const data = snap.data();
      const pubKey = data?.publicKey || DEFAULT_VAPID_PUBLIC_KEY;
      const privKey = data?.privateKey;
      if (pubKey && privKey) {
        webpush.setVapidDetails('mailto:tech@my-community-hub.co.uk', pubKey, privKey);
        cachedVapidReady = true;
        return true;
      }
    }
  } catch (err) {
    console.warn('Could not load VAPID keys from platform_settings/web_push:', err);
  }

  console.warn('VAPID keys not configured. Push notifications will not work.');
  return false;
}

type PushNotificationPayload = {
    audience: {
        type: 'users' | 'topic';
        value: string[];
    };
    notification: {
        title: string;
        body: string;
        tag?: string;
        url?: string;
    };
}

export async function sendPushNotificationAction(params: PushNotificationPayload): Promise<ActionResponse> {
    const { firestore } = initializeAdminApp();
    const { audience, notification } = params;

    const isReady = await ensureVapidConfigured(firestore);
    if (!isReady) {
        return { success: false, error: "VAPID keys are not configured on the server." };
    }
  
    if (audience.type !== 'users' || audience.value.length === 0) {
        return { success: true }; // No one to send to.
    }

    const payload = JSON.stringify(notification);

    try {
        const subscriptionsToDelete: { userId: string, docId: string }[] = [];

        await Promise.all(
            audience.value.map(async (userId) => {
                const subsSnapshot = await firestore.collection(`users/${userId}/pushSubscriptions`).get();
                if (subsSnapshot.empty) return;

                const pushPromises = subsSnapshot.docs.map(doc => {
                    const sub = doc.data() as webpush.PushSubscription;
                    return webpush.sendNotification(sub, payload, { timeout: 8000 })
                        .catch((error: any) => {
                            if (error.statusCode === 410 || error.statusCode === 404) {
                                subscriptionsToDelete.push({ userId, docId: doc.id });
                            } else {
                                console.error(`Error sending push to user ${userId}, endpoint ${sub.endpoint}:`, error.body || error.message);
                            }
                        });
                });
                await Promise.all(pushPromises);
            })
        );

        if (subscriptionsToDelete.length > 0) {
            const batch = firestore.batch();
            subscriptionsToDelete.forEach(({ userId, docId }) => {
                const subRef = firestore.collection(`users/${userId}/pushSubscriptions`).doc(docId);
                batch.delete(subRef);
            });
            await batch.commit();
            console.log(`Deleted ${subscriptionsToDelete.length} stale push subscriptions.`);
        }

        return { success: true };
    } catch (error: any) {
        console.error("Error sending push notifications:", error);
        return { success: false, error: error.message };
    }
}

export async function updateNotificationStatusAction(params: {
  notificationId: string;
  status: string;
  actor?: string;
  assignedTo?: { id: string; name: string };
}): Promise<ActionResponse> {
  const { notificationId, status, actor, assignedTo } = params;
  if (!notificationId || !status) {
    return { success: false, error: 'Notification ID and status are required.' };
  }
  
  try {
    const { firestore } = initializeAdminApp();
    const notificationRef = firestore.collection('notifications').doc(notificationId);
    
    const updateData: { [key: string]: any } = { 
        status: status,
        lastInteractedAt: Timestamp.now()
    };

    if (status.toLowerCase() === 'read') {
        updateData.readAt = Timestamp.now();
    }

    updateData.history = FieldValue.arrayUnion({
        action: status,
        actor: actor || 'User',
        timestamp: Timestamp.now()
    });

    if (status === 'Assigned' && assignedTo) {
        updateData.assignedTo = assignedTo;
    }
    
    // If marking as read, check if we need to enrich it with a decline reason for older notifications
    if (status === 'read') {
        try {
            const notificationDoc = await notificationRef.get();
            if (notificationDoc.exists()) {
                const data = notificationDoc.data()!;
                if (
                    data.type === 'Special Access Request' && 
                    data.subject.toLowerCase().includes('declined') && 
                    !data.details?.declineReason && 
                    data.relatedId
                ) {
                    const requestRef = firestore.collection('access_requests').doc(data.relatedId);
                    const requestDoc = await requestRef.get();
                    if (requestDoc.exists() && requestDoc.data()?.declineReason) {
                        updateData['details.declineReason'] = requestDoc.data()!.declineReason;
                    }
                }
            }
        } catch (enrichError: any) {
            // Log the enrichment error but don't fail the entire status update.
            // The main goal is to mark the notification as read.
            console.error(`[Enrichment Error] Failed to get decline reason for notification ${notificationId}: ${enrichError.message}`);
        }
    }

    await notificationRef.update(updateData);
    
    return { success: true };
  } catch (error: any) {
    console.error(`Error updating notification ${notificationId} to status ${status}:`, error);
    return { success: false, error: error.message || 'Failed to update notification status.' };
  }
}

export async function deleteNotificationAction(params: {
  notificationId: string;
}): Promise<ActionResponse> {
  const { notificationId } = params;
  if (!notificationId) {
    return { success: false, error: 'Notification ID is required.' };
  }
  
  try {
    const { firestore } = initializeAdminApp();
    const notificationRef = firestore.collection('notifications').doc(notificationId);
    await notificationRef.delete();
    return { success: true };
  } catch (error: any) {
    console.error(`Error deleting notification ${notificationId}:`, error);
    return { success: false, error: error.message || 'Failed to delete notification.' };
  }
}
