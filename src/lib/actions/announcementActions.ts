

'use server';

import { initializeAdminApp } from "@/firebase/admin-app";
import { Timestamp, FieldValue } from "firebase-admin/firestore";
import { sendPushNotificationAction } from './notificationActions';
import { sendEmail } from './emailActions';

type ActionResponse = {
  success: boolean;
  error?: string;
};

async function dispatchAnnouncementNotifications(
  firestore: FirebaseFirestore.Firestore,
  announcementId: string,
  announcementData: any,
  shouldSendEmail = false
) {
  try {
    // Atomically mark notificationsDispatched = true so Admin App and Main App never double-send
    const annRef = firestore.collection('announcements').doc(announcementId);
    const shouldProceed = await firestore.runTransaction(async (tx) => {
      const snap = await tx.get(annRef);
      if (snap.exists && snap.data()?.notificationsDispatched === true) {
        return false;
      }
      if (snap.exists) {
        tx.update(annRef, {
          notificationsDispatched: true,
          notificationsDispatchedAt: Timestamp.now(),
        });
      }
      return true;
    });

    if (!shouldProceed) {
      return;
    }

    const isEmergency =
      announcementData.type === 'Emergency' ||
      announcementData.severity === 'emergency' ||
      announcementData.broadcastType === 'emergency';
    const isUrgent = announcementData.severity === 'urgent';

    const targetCommunitySet = new Set<string>();
    let isGlobalPlatform = false;

    if (announcementData.communityId) {
      targetCommunitySet.add(announcementData.communityId);
    }
    if (Array.isArray(announcementData.targetCommunityIds)) {
      announcementData.targetCommunityIds.forEach((id: string) => {
        if (id) targetCommunitySet.add(id);
      });
    }

    const aud = announcementData.audience;
    const targetRolesSet = new Set<string>();
    if (aud) {
      if (aud.type === 'all') {
        isGlobalPlatform = true;
      } else if (aud.type === 'roles' && Array.isArray(aud.roles)) {
        aud.roles.forEach((r: string) => {
          if (r) targetRolesSet.add(String(r).toLowerCase());
        });
      } else {
        const audCommunities: string[] = Array.isArray(aud.communities) ? aud.communities : [];
        const audRegions: string[] = Array.isArray(aud.regions) ? aud.regions : [];
        const audStates: string[] = Array.isArray(aud.states) ? aud.states : [];
        const audCountries: string[] = Array.isArray(aud.countries) ? aud.countries : [];

        audCommunities.forEach((id) => {
          if (id) targetCommunitySet.add(id);
        });

        if (audRegions.length > 0 || audStates.length > 0 || audCountries.length > 0) {
          const commSnap = await firestore.collection('communities').get();
          commSnap.forEach((cDoc) => {
            const c = cDoc.data();
            if (
              (c.regionId && audRegions.includes(c.regionId)) ||
              (c.stateId && audStates.includes(c.stateId)) ||
              (c.countryId && audCountries.includes(c.countryId)) ||
              (c.region && audRegions.includes(c.region)) ||
              (c.state && audStates.includes(c.state)) ||
              (c.country && audCountries.includes(c.country))
            ) {
              targetCommunitySet.add(cDoc.id);
            }
          });
        }

        if (
          announcementData.scope === 'platform' &&
          !announcementData.isRegionalNetwork &&
          aud.type !== 'location' &&
          targetCommunitySet.size === 0 &&
          audRegions.length === 0 &&
          audStates.length === 0 &&
          audCountries.length === 0
        ) {
          isGlobalPlatform = true;
        }
      }
    } else if (announcementData.scope === 'platform' && !announcementData.isRegionalNetwork && targetCommunitySet.size === 0) {
      isGlobalPlatform = true;
    }

    const usersSnapshot = await firestore.collection('users').get();
    if (usersSnapshot.empty) return;

    const matchedMembers: {
      id: string;
      email?: string;
      name?: string;
      pushAllowed: boolean;
      emailSubscribed: boolean;
      communityId?: string;
    }[] = [];

    const now = new Date();

    usersSnapshot.forEach((uDoc) => {
      const u = uDoc.data();
      const uid = uDoc.id;

      const userCommunities = new Set<string>();
      if (u.communityId) userCommunities.add(u.communityId);
      if (u.homeCommunityId) userCommunities.add(u.homeCommunityId);
      if (u.primaryHomeCommunityId) userCommunities.add(u.primaryHomeCommunityId);
      if (Array.isArray(u.memberOf)) {
        u.memberOf.forEach((cid: string) => {
          if (cid) userCommunities.add(cid);
        });
      }
      if (u.communityRoles && typeof u.communityRoles === 'object') {
        Object.keys(u.communityRoles).forEach((cid) => {
          if (cid) userCommunities.add(cid);
        });
      }

      const emailLower = typeof u.email === 'string' ? u.email.trim().toLowerCase() : '';
      const isSyntheticDemo =
        u.isDemo === true ||
        u.isSeeded === true ||
        uid.startsWith('demo_') ||
        emailLower.endsWith('@example.com') ||
        emailLower.endsWith('@communityhub.demo');
      if (isSyntheticDemo) return;

      const isCreator =
        uid === announcementData.ownerId || uid === announcementData.creatorId;
      let isTargeted = isGlobalPlatform || isCreator;

      if (!isTargeted && targetRolesSet.size > 0) {
        const uRole = String(u.role || '').toLowerCase();
        const uAccountType = String(u.accountType || '').toLowerCase();
        if (targetRolesSet.has(uRole) || targetRolesSet.has(uAccountType)) {
          isTargeted = true;
        }
      }

      if (!isTargeted && targetCommunitySet.size > 0) {
        for (const cid of userCommunities) {
          if (targetCommunitySet.has(cid)) {
            isTargeted = true;
            break;
          }
        }
      }

      if (!isTargeted) return;

      const standardEnabled = u.mailingLists?.standard !== false;
      let emergencyEnabled = u.mailingLists?.emergency !== false;
      const snoozedUntil = u.settings?.emergencyNotificationsSnoozedUntil?.toDate
        ? u.settings.emergencyNotificationsSnoozedUntil.toDate()
        : null;
      if (snoozedUntil && now < snoozedUntil) {
        emergencyEnabled = false;
      }

      const pushAllowed = isEmergency ? emergencyEnabled || isCreator : standardEnabled || isCreator;

      matchedMembers.push({
        id: uid,
        email: u.email,
        name: u.name || u.displayName || 'Community Member',
        pushAllowed,
        emailSubscribed: standardEnabled,
        communityId:
          announcementData.communityId ||
          u.primaryHomeCommunityId ||
          u.homeCommunityId ||
          u.communityId ||
          Array.from(targetCommunitySet)[0] ||
          '',
      });
    });

    const plainBody = (announcementData.message || '')
      .replace(/<[^>]*>?/gm, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const shortBody =
      plainBody.length > 140 ? plainBody.substring(0, 140) + '...' : plainBody;

    const pushTitle = isEmergency
      ? `🚨 EMERGENCY ALERT: ${announcementData.subject}`
      : isUrgent
      ? `⚠️ Urgent Announcement: ${announcementData.subject}`
      : `📢 Announcement: ${announcementData.subject}`;

    const pushRecipients = matchedMembers.filter((m) => m.pushAllowed).map((m) => m.id);

    if (pushRecipients.length > 0) {
      await sendPushNotificationAction({
        audience: { type: 'users', value: pushRecipients },
        notification: {
          title: pushTitle,
          body: shortBody || 'Tap to view the latest community announcement.',
          tag: `announcement-${announcementId}`,
          url: '/home',
        },
      });
    }

    // Create in-app notifications so NotificationBell & /notifications update immediately
    if (pushRecipients.length > 0) {
      const CHUNK_SIZE = 400;
      for (let i = 0; i < matchedMembers.length; i += CHUNK_SIZE) {
        const chunk = matchedMembers.slice(i, i + CHUNK_SIZE).filter((m) => m.pushAllowed);
        if (chunk.length === 0) continue;
        const batch = firestore.batch();
        const ts = Timestamp.now();

        chunk.forEach((member) => {
          const notifRef = firestore.collection('notifications').doc();
          batch.set(notifRef, {
            type: isEmergency ? 'Public Emergency Alert' : 'Community Announcement',
            subject: pushTitle,
            from:
              announcementData.sentBy ||
              announcementData.creator ||
              'Community Administration',
            date: ts,
            status: 'new',
            recipientId: member.id,
            relatedId: announcementId,
            actionUrl: '/home',
            details: {
              communityId: member.communityId || '',
              message: shortBody,
            },
          });
        });

        await batch.commit();
      }
    }

    // Send emails via strict BCC privacy isolation if Emergency or explicitly requested
    const finalShouldSendEmail = isEmergency || shouldSendEmail;
    if (finalShouldSendEmail) {
      const emailRecipients = matchedMembers
        .filter((m) => m.email && (isEmergency || m.emailSubscribed))
        .map((m) => ({ email: m.email!, name: m.name }));

      if (emailRecipients.length > 0) {
        const publicBase = (
          process.env.NEXT_PUBLIC_BASE_URL || 'https://www.my-community-hub.co.uk'
        ).replace(/\/+$/, '');
        let bannerImgUrl = '';
        if (typeof announcementData.image === 'string' && announcementData.image.trim()) {
          bannerImgUrl = announcementData.image.startsWith('http')
            ? announcementData.image.trim()
            : `${publicBase}/api/announcement-image/${encodeURIComponent(announcementId)}.jpg`;
        }

        const headerBg = isEmergency
          ? '#b91c1c'
          : isUrgent
          ? '#d97706'
          : '#0f172a';
        const senderLabel =
          announcementData.sentBy ||
          announcementData.creator ||
          'My Community Hub';

        const richHtml = `
          <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
            <div style="background:${headerBg};color:#ffffff;padding:22px 26px;">
              <div style="font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;opacity:0.88;margin-bottom:6px;">
                ${senderLabel} • Official Broadcast
              </div>
              <h1 style="margin:0;font-size:22px;line-height:1.3;font-weight:800;color:#ffffff;">
                ${announcementData.subject}
              </h1>
            </div>
            ${
              bannerImgUrl
                ? `<div style="background:#0f172a;text-align:center;"><img src="${bannerImgUrl}" alt="${String(
                    announcementData.subject || 'Announcement'
                  ).replace(/"/g, '&quot;')}" style="display:block;width:100%;max-height:360px;object-fit:cover;" /></div>`
                : ''
            }
            <div style="padding:24px 26px;color:#1e293b;font-size:15px;line-height:1.65;">
              ${announcementData.message}
              <div style="margin-top:26px;padding-top:18px;border-top:1px solid #e2e8f0;text-align:center;">
                <a href="${publicBase}/home" style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:8px;">
                  Open My Community Hub →
                </a>
              </div>
            </div>
            <div style="background:#f8fafc;padding:14px 26px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;text-align:center;">
              Sent from <strong>${senderLabel}</strong> via <a href="${publicBase}" style="color:#0284c7;text-decoration:none;">my-community-hub.co.uk</a>
            </div>
          </div>
        `;

        await sendEmail({
          to: [],
          bcc: emailRecipients,
          forceBcc: true,
          subject: pushTitle,
          htmlContent: richHtml,
        });
      }
    }
  } catch (notifyErr) {
    console.error('Error dispatching announcement notifications:', notifyErr);
  }
}

type CreatePlatformAnnouncementParams = {
  userId: string;
  subject: string;
  message: string;
  image: string | null;
  type: 'Standard' | 'Emergency';
  severity?: 'normal' | 'urgent';
  status: 'Live' | 'Scheduled';
  audience: any[];
  showOnLoginPage: boolean;
  scheduledDates: string;
  startDate: Date | null;
  endDate: Date | null;
  scope: 'platform' | 'community';
  sentBy: string;
  communityId?: string;
  coverageArea?: string;
  ownerId?: string;
};

export async function createPlatformAnnouncementAction(
  params: CreatePlatformAnnouncementParams
): Promise<ActionResponse> {
  try {
    const dbId = params.communityId === '9ayHMyZf4SRw2gof1AM9' ? 'comfeed' : undefined;
    const { firestore } = initializeAdminApp(dbId);
    const { userId, audience, ...restOfParams } = params;
    
    const finalAudienceObject = {
        countries: new Set<string>(),
        states: new Set<string>(),
        regions: new Set<string>(),
        communities: new Set<string>(),
    };

    if (Array.isArray(audience)) {
        audience.forEach((scope: any) => {
            if (scope.communities && scope.communities.length > 0) {
                scope.communities.forEach((id: string) => finalAudienceObject.communities.add(id));
            } else if (scope.regions && scope.regions.length > 0) {
                scope.regions.forEach((id: string) => finalAudienceObject.regions.add(id));
            } else if (scope.states && scope.states.length > 0) {
                scope.states.forEach((id: string) => finalAudienceObject.states.add(id));
            } else if (scope.country) {
                finalAudienceObject.countries.add(scope.country);
            }
        });
    }

    const announcementData: any = {
      ownerId: userId,
      subject: params.subject,
      message: params.message,
      image: params.image,
      type: params.type,
      severity: params.severity,
      status: params.status,
      audience: {
        type: 'location',
        countries: Array.from(finalAudienceObject.countries),
        states: Array.from(finalAudienceObject.states),
        regions: Array.from(finalAudienceObject.regions),
        communities: Array.from(finalAudienceObject.communities),
      },
      showOnLoginPage: params.showOnLoginPage,
      scheduledDates: params.scheduledDates,
      scope: params.scope,
      sentBy: params.sentBy,
      createdAt: Timestamp.now(),
      history: [
        {
          status: params.status,
          timestamp: Timestamp.now(),
          actorId: userId,
        }
      ]
    };

    if(params.startDate) {
        announcementData.startDate = Timestamp.fromDate(new Date(params.startDate));
    } else {
        announcementData.startDate = null;
    }
      
    if(params.endDate) {
        announcementData.endDate = Timestamp.fromDate(new Date(params.endDate));
    } else {
        announcementData.endDate = null;
    }
    
    const newDocRef = await firestore.collection('announcements').add(announcementData);

    try {
      await firestore.collection('audit_log').add({
        adminId: userId,
        adminName: params.sentBy || 'Platform Admin',
        action: params.type === 'Emergency' ? 'emergency_broadcast_dispatched' : 'platform_announcement_created',
        category: 'Broadcasts & Dispatches',
        details: `Dispatched ${params.type} platform broadcast: "${params.subject}" (Status: ${params.status})`,
        timestamp: Timestamp.now(),
        targetObject: {
          id: newDocRef.id,
          name: params.subject,
          type: 'Platform Announcement'
        }
      });
    } catch (auditErr) {
      console.warn("Could not log audit trail:", auditErr);
    }

    if (params.status === 'Live') {
      await dispatchAnnouncementNotifications(
        firestore,
        newDocRef.id,
        announcementData,
        params.type === 'Emergency' || Boolean((params as any).sendEmail)
      );
    }

    return { success: true };
  } catch (error: any) {
    console.error('Error creating platform announcement:', error);
    return { success: false, error: error.message || 'Failed to create announcement.' };
  }
}

type CreateCommunityAnnouncementParams = {
  userId: string;
  communityId: string;
  subject: string;
  message: string;
  image: string | null;
  type: 'Standard' | 'Emergency';
  severity?: 'normal' | 'urgent';
  status: 'Live' | 'Scheduled';
  scheduledDates: string;
  startDate: Date | null;
  endDate: Date | null;
  sentBy: string;
  sendEmail: boolean;
}

export async function createCommunityAnnouncementAction(
  params: CreateCommunityAnnouncementParams
): Promise<ActionResponse> {
  try {
    const dbId = params.communityId === '9ayHMyZf4SRw2gof1AM9' ? 'comfeed' : undefined;
    const { firestore } = initializeAdminApp(dbId);
    
    const { sendEmail: shouldSendEmail, userId, ...restOfData } = params;
    let finalShouldSendEmail = shouldSendEmail;

    if (params.type === 'Emergency') {
        finalShouldSendEmail = true;
    }

    const announcementData: any = {
      ...restOfData,
      communityId: params.communityId,
      targetCommunityIds: [params.communityId],
      ownerId: userId,
      scope: 'community',
      createdAt: Timestamp.now(),
      history: [
        {
          status: params.status,
          timestamp: Timestamp.now(),
          actorId: userId,
        }
      ]
    };

    if(params.startDate) {
        announcementData.startDate = Timestamp.fromDate(new Date(params.startDate));
    } else {
        announcementData.startDate = null;
    }
      
    if(params.endDate) {
        announcementData.endDate = Timestamp.fromDate(new Date(params.endDate));
    } else {
        announcementData.endDate = null;
    }

    const newDocRef = await firestore.collection('announcements').add(announcementData);

    try {
      await firestore.collection('audit_log').add({
        adminId: userId,
        adminName: params.sentBy || 'Platform Admin',
        action: params.type === 'Emergency' ? 'emergency_broadcast_dispatched' : 'platform_announcement_created',
        category: 'Broadcasts & Dispatches',
        details: `Dispatched ${params.type} platform broadcast: "${params.subject}" (Status: ${params.status})`,
        timestamp: Timestamp.now(),
        targetObject: {
          id: newDocRef.id,
          name: params.subject,
          type: 'Platform Announcement'
        }
      });
    } catch (auditErr) {
      console.warn("Could not log audit trail:", auditErr);
    }
    
    if (params.status === 'Live') {
      await dispatchAnnouncementNotifications(
        firestore,
        newDocRef.id,
        announcementData,
        finalShouldSendEmail
      );
    }

    return { success: true };
  } catch (error: any) {
    console.error('Error creating community announcement:', error);
    return { success: false, error: error.message || 'Failed to create announcement.' };
  }
}

export async function dispatchRegionalBroadcastNotificationsAction(params: {
  announcementId: string;
  subject: string;
  message: string;
  type: 'Standard' | 'Emergency';
  severity?: 'normal' | 'urgent';
  targetCommunityIds: string[];
  sentBy: string;
  creatorId: string;
}): Promise<ActionResponse> {
  try {
    const { firestore } = initializeAdminApp();
    await dispatchAnnouncementNotifications(
      firestore,
      params.announcementId,
      {
        subject: params.subject,
        message: params.message,
        type: params.type,
        severity: params.severity,
        scope: params.type === 'Emergency' ? 'community' : 'platform',
        isRegionalNetwork: true,
        targetCommunityIds: params.targetCommunityIds,
        sentBy: params.sentBy,
        creatorId: params.creatorId,
      },
      false // Regional page already handles its own Brevo emergency email template
    );
    return { success: true };
  } catch (error: any) {
    console.error('Error dispatching regional broadcast notifications:', error);
    return { success: false, error: error.message };
  }
}

export async function updateAnnouncementStatusAction(params: {
  announcementId: string;
  status: 'Paused' | 'Live' | 'Archived';
  actorId: string;
  communityId?: string;
}): Promise<ActionResponse> {
  const { announcementId, status, actorId, communityId } = params;

  if (!announcementId || !status || !actorId) {
    return { success: false, error: 'Announcement ID, status, and actor ID are required.' };
  }

  try {
    let dbId = communityId === '9ayHMyZf4SRw2gof1AM9' ? 'comfeed' : undefined;
    let { firestore } = initializeAdminApp(dbId);
    let announcementRef = firestore.collection('announcements').doc(announcementId);
    let docSnap = await announcementRef.get();

    if (!docSnap.exists && dbId === undefined) {
      const comfeedAdmin = initializeAdminApp('comfeed');
      const comfeedSnap = await comfeedAdmin.firestore.collection('announcements').doc(announcementId).get();
      if (comfeedSnap.exists) {
        firestore = comfeedAdmin.firestore;
        announcementRef = firestore.collection('announcements').doc(announcementId);
        docSnap = comfeedSnap;
      }
    }

    const previousStatus = docSnap.exists ? docSnap.data()?.status : null;

    await announcementRef.update({
      status: status,
      history: FieldValue.arrayUnion({
        status: status,
        timestamp: Timestamp.now(),
        actorId: actorId,
      }),
    });

    if (status === 'Live' && previousStatus !== 'Live' && docSnap.exists) {
      await dispatchAnnouncementNotifications(
        firestore,
        announcementId,
        docSnap.data(),
        docSnap.data()?.type === 'Emergency'
      );
    }

    return { success: true };
  } catch (error: any) {
    console.error(`Error updating announcement ${announcementId}:`, error);
    return { success: false, error: error.message || 'Failed to update announcement status.' };
  }
}

export async function ensureAnnouncementNotificationsDispatchedAction(
  announcementId: string
): Promise<ActionResponse> {
  if (!announcementId) return { success: false, error: 'Missing announcementId' };
  try {
    const { firestore } = initializeAdminApp();
    const docSnap = await firestore.collection('announcements').doc(announcementId).get();
    if (!docSnap.exists) {
      return { success: false, error: 'Announcement not found' };
    }
    const data = docSnap.data()!;
    if (data.status !== 'Live' || data.notificationsDispatched === true) {
      return { success: true };
    }
    await dispatchAnnouncementNotifications(
      firestore,
      announcementId,
      data,
      data.type === 'Emergency' || Boolean(data.sendEmail)
    );
    return { success: true };
  } catch (error: any) {
    console.error('Error in ensureAnnouncementNotificationsDispatchedAction:', error);
    return { success: false, error: error.message };
  }
}

export async function dispatchRoadAlertNotificationAction(params: {
  communityId: string;
  communityName: string;
  alertId: string;
  roadName: string;
  alertType: 'closure' | 'active_works' | 'event';
  description: string;
  autoRemoveDateLabel?: string;
  creatorUid?: string;
}): Promise<ActionResponse> {
  const {
    communityId,
    communityName,
    alertId,
    roadName,
    alertType,
    description,
    autoRemoveDateLabel,
    creatorUid,
  } = params;
  if (!communityId || !roadName) {
    return { success: false, error: 'Missing required road alert fields' };
  }

  try {
    const { firestore } = initializeAdminApp();

    // Prevent duplicate notification dispatch for the same road alert
    const alertRef = firestore
      .collection(`communities/${communityId}/road_alerts`)
      .doc(alertId);

    const shouldProceed = await firestore.runTransaction(async (tx) => {
      const snap = await tx.get(alertRef);
      if (snap.exists && snap.data()?.notificationsDispatched === true) {
        return false;
      }
      if (snap.exists) {
        tx.update(alertRef, {
          notificationsDispatched: true,
          notificationsDispatchedAt: Timestamp.now(),
        });
      }
      return true;
    });

    if (!shouldProceed) {
      return { success: true };
    }

    const usersSnapshot = await firestore.collection('users').get();
    if (usersSnapshot.empty) return { success: true };

    const targetIds: string[] = [];
    usersSnapshot.forEach((uDoc) => {
      const u = uDoc.data();
      const uid = uDoc.id;

      const userCommunities = new Set<string>();
      if (u.communityId) userCommunities.add(u.communityId);
      if (u.homeCommunityId) userCommunities.add(u.homeCommunityId);
      if (u.primaryHomeCommunityId) userCommunities.add(u.primaryHomeCommunityId);
      if (Array.isArray(u.memberOf)) {
        u.memberOf.forEach((cid: string) => {
          if (cid) userCommunities.add(cid);
        });
      }
      if (u.communityRoles && typeof u.communityRoles === 'object') {
        Object.keys(u.communityRoles).forEach((cid) => {
          if (cid) userCommunities.add(cid);
        });
      }

      const isMatched = userCommunities.has(communityId) || uid === creatorUid;
      if (!isMatched) return;

      const roadworksEnabled = u.mailingLists?.standard !== false && u.mailingLists?.roadworksAlerts !== false;
      if (roadworksEnabled || uid === creatorUid) {
        targetIds.push(uid);
      }
    });

    if (targetIds.length === 0) {
      return { success: true };
    }

    const typePrefix =
      alertType === 'closure'
        ? '🔴 Road Closure / Diversion'
        : alertType === 'event'
        ? '🎪 Event Road Notice'
        : '🚧 Popup Roadworks';

    const title = `${typePrefix}: ${roadName} (${communityName})`;
    const cleanDesc = description.replace(/\s+/g, ' ').trim();
    const shortBody =
      cleanDesc.length > 140 ? cleanDesc.substring(0, 140) + '...' : cleanDesc;

    // 1. Dispatch Web Push to phones & PCs
    await sendPushNotificationAction({
      audience: { type: 'users', value: targetIds },
      notification: {
        title,
        body: shortBody,
        tag: `road-alert-${alertId}`,
        url: '/travel',
      },
    });

    // 2. Write in-app notification documents for the Notifications Bell
    const CHUNK_SIZE = 400;
    for (let i = 0; i < targetIds.length; i += CHUNK_SIZE) {
      const chunk = targetIds.slice(i, i + CHUNK_SIZE);
      const batch = firestore.batch();
      const ts = Timestamp.now();

      chunk.forEach((uid) => {
        const notifRef = firestore.collection('notifications').doc();
        batch.set(notifRef, {
          type: 'Road Closure & Travel Alert',
          subject: title,
          from: `${communityName} Travel Noticeboard`,
          date: ts,
          status: 'new',
          recipientId: uid,
          relatedId: alertId,
          actionUrl: '/travel',
          details: {
            communityId,
            message: autoRemoveDateLabel
              ? `${shortBody} (Auto-removes ${autoRemoveDateLabel})`
              : shortBody,
          },
        });
      });

      await batch.commit();
    }

    return { success: true };
  } catch (error: any) {
    console.error('Error in dispatchRoadAlertNotificationAction:', error);
    return { success: false, error: error.message };
  }
}

export async function syncOfficialRoadClosureNotificationsAction(params: {
  communityId: string;
  communityName: string;
  closures: {
    id: string;
    road: string;
    title: string;
    summary: string;
    milesAway: number | null;
  }[];
}): Promise<ActionResponse> {
  const { communityId, communityName, closures } = params;
  if (!communityId || !Array.isArray(closures) || closures.length === 0) {
    return { success: true };
  }

  try {
    const { firestore } = initializeAdminApp();

    // Only notify for official closures within 20 miles of the community
    const nearbyClosures = closures
      .filter((c) => c.milesAway === null || c.milesAway <= 20)
      .slice(0, 2);

    if (nearbyClosures.length === 0) return { success: true };

    for (const closure of nearbyClosures) {
      const safeKey = Buffer.from(closure.id || closure.title)
        .toString('base64')
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 48);
      if (!safeKey) continue;

      const trackerRef = firestore
        .collection(`communities/${communityId}/notified_road_closures`)
        .doc(safeKey);

      const isNew = await firestore.runTransaction(async (tx) => {
        const snap = await tx.get(trackerRef);
        if (snap.exists) return false;
        tx.set(trackerRef, {
          road: closure.road,
          title: closure.title,
          notifiedAt: Timestamp.now(),
        });
        return true;
      });

      if (!isNew) continue;

      const usersSnapshot = await firestore.collection('users').get();
      if (usersSnapshot.empty) continue;

      const targetIds: string[] = [];
      usersSnapshot.forEach((uDoc) => {
        const u = uDoc.data();
        const uid = uDoc.id;

        const userCommunities = new Set<string>();
        if (u.communityId) userCommunities.add(u.communityId);
        if (u.homeCommunityId) userCommunities.add(u.homeCommunityId);
        if (u.primaryHomeCommunityId) userCommunities.add(u.primaryHomeCommunityId);
        if (Array.isArray(u.memberOf)) {
          u.memberOf.forEach((cid: string) => {
            if (cid) userCommunities.add(cid);
          });
        }
        if (u.communityRoles && typeof u.communityRoles === 'object') {
          Object.keys(u.communityRoles).forEach((cid) => {
            if (cid) userCommunities.add(cid);
          });
        }

        if (
          userCommunities.has(communityId) &&
          u.mailingLists?.standard !== false &&
          u.mailingLists?.roadworksAlerts !== false
        ) {
          targetIds.push(uid);
        }
      });

      if (targetIds.length === 0) continue;

      const pushTitle = `🔴 Official Road Alert (${closure.road}): ${closure.title}`;
      const cleanSummary = (closure.summary || '').replace(/\s+/g, ' ').trim();
      const shortBody =
        cleanSummary.length > 140 ? cleanSummary.substring(0, 140) + '...' : cleanSummary;

      await sendPushNotificationAction({
        audience: { type: 'users', value: targetIds },
        notification: {
          title: pushTitle,
          body: shortBody || `Traffic Scotland road notice near ${communityName}.`,
          tag: `official-road-${safeKey}`,
          url: '/travel',
        },
      });

      const CHUNK_SIZE = 400;
      for (let i = 0; i < targetIds.length; i += CHUNK_SIZE) {
        const chunk = targetIds.slice(i, i + CHUNK_SIZE);
        const batch = firestore.batch();
        const ts = Timestamp.now();

        chunk.forEach((uid) => {
          const notifRef = firestore.collection('notifications').doc();
          batch.set(notifRef, {
            type: 'Traffic Scotland Road Alert',
            subject: pushTitle,
            from: 'Traffic Scotland Live Feed',
            date: ts,
            status: 'new',
            recipientId: uid,
            relatedId: safeKey,
            actionUrl: '/travel',
            details: {
              communityId,
              message: shortBody,
            },
          });
        });

        await batch.commit();
      }
    }

    return { success: true };
  } catch (error: any) {
    console.error('Error in syncOfficialRoadClosureNotificationsAction:', error);
    return { success: false, error: error.message };
  }
}

export async function flagRoadAlertToLeadersAction(params: {
  communityId: string;
  communityName: string;
  alertId: string;
  roadName: string;
  reason: string;
  reporterUid?: string;
}): Promise<ActionResponse> {
  const { communityId, communityName, alertId, roadName, reason } = params;
  if (!communityId || !alertId || !reason.trim()) {
    return { success: false, error: 'Missing required report details' };
  }

  try {
    const { firestore } = initializeAdminApp();

    // Mark the road alert document with a leader-only moderation flag
    const alertRef = firestore
      .collection(`communities/${communityId}/road_alerts`)
      .doc(alertId);

    const alertSnap = await alertRef.get();
    if (alertSnap.exists) {
      await alertRef.update({
        flaggedForLeader: true,
        flagReason: reason.trim(),
        flaggedAt: Timestamp.now(),
      });
    }

    // Find Leaders, Coordinators, and Platform Admins for this community
    const usersSnapshot = await firestore.collection('users').get();
    const leaderIds: string[] = [];

    usersSnapshot.forEach((uDoc) => {
      const u = uDoc.data();
      const uid = uDoc.id;
      const role = String(u.role || '').toLowerCase();
      const commRoleObj = u.communityRoles?.[communityId];
      const commRole =
        typeof commRoleObj === 'string'
          ? commRoleObj.toLowerCase()
          : String(commRoleObj?.role || '').toLowerCase();

      const isPlatformStaff =
        u.isAdmin === true ||
        u.isStaff === true ||
        role.includes('admin') ||
        role.includes('owner') ||
        role.includes('president');

      const isCommLeader =
        (u.communityId === communityId &&
          (role.includes('leader') ||
            role.includes('coordinator') ||
            role.includes('moderator') ||
            role.includes('president'))) ||
        commRole.includes('leader') ||
        commRole.includes('admin') ||
        commRole.includes('coordinator') ||
        commRole.includes('moderator');

      if (isPlatformStaff || isCommLeader) {
        leaderIds.push(uid);
      }
    });

    if (leaderIds.length > 0) {
      const subject = `🚩 Road Notice Reported (${communityName}): ${roadName}`;
      const bodyText = `Member report on "${roadName}": ${reason.trim()}`;

      await sendPushNotificationAction({
        audience: { type: 'users', value: leaderIds },
        notification: {
          title: subject,
          body: bodyText,
          tag: `road-flag-${alertId}`,
          url: '/travel',
        },
      });

      const batch = firestore.batch();
      const ts = Timestamp.now();
      leaderIds.forEach((leaderUid) => {
        const notifRef = firestore.collection('notifications').doc();
        batch.set(notifRef, {
          type: 'Leader Moderation Report',
          subject,
          from: `${communityName} Noticeboard Moderation`,
          date: ts,
          status: 'new',
          recipientId: leaderUid,
          relatedId: alertId,
          actionUrl: '/travel',
          details: {
            communityId,
            message: bodyText,
          },
        });
      });
      await batch.commit();
    }

    return { success: true };
  } catch (error: any) {
    console.error('Error in flagRoadAlertToLeadersAction:', error);
    return { success: false, error: error.message };
  }
}

function parseAnyTimestampMs(val: any): number | null {
  if (!val) return null;
  if (typeof val?.toDate === 'function') return val.toDate().getTime();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  if (typeof val?._seconds === 'number') return val._seconds * 1000;
  const t = new Date(val).getTime();
  return Number.isNaN(t) ? null : t;
}

/**
 * Automated Scheduled Announcement Release & Expiry Processor:
 * 1. Promotes `status == "Scheduled"` announcements whose `startDate <= now` to `"Live"`
 *    and dispatches all queued in-app notifications, web push alerts, and private BCC Brevo emails.
 * 2. Archives `status == "Live"` announcements whose explicit `endDate <= now`, OR dateless
 *    announcements older than 14 days.
 */
export async function processScheduledAndExpiredAnnouncementsAction(): Promise<{
  success: boolean;
  activatedIds: string[];
  archivedIds: string[];
  nextDueInSeconds?: number | null;
  error?: string;
}> {
  const activatedIds: string[] = [];
  const archivedIds: string[] = [];
  let nearestFutureStartMs: number | null = null;

  try {
    const { firestore } = initializeAdminApp();
    const nowMs = Date.now();
    const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
    const announcementsRef = firestore.collection('announcements');

    // 1. Activate due Scheduled announcements & dispatch notifications + queued BCC emails
    const scheduledSnap = await announcementsRef
      .where('status', '==', 'Scheduled')
      .get();

    for (const docSnap of scheduledSnap.docs) {
      const data = docSnap.data();
      const startMs = parseAnyTimestampMs(data.startDate);

      // Only release once startDate has arrived (if startDate is missing, keep waiting unless manually released)
      if (startMs === null) {
        continue;
      }
      if (startMs > nowMs) {
        if (nearestFutureStartMs === null || startMs < nearestFutureStartMs) {
          nearestFutureStartMs = startMs;
        }
        continue;
      }

      // Atomically claim the Scheduled -> Live transition so overlapping runs never double-activate
      const claimedData = await firestore.runTransaction(async (tx) => {
        const fresh = await tx.get(docSnap.ref);
        if (!fresh.exists || fresh.data()?.status !== 'Scheduled') {
          return null;
        }
        const currentHistory = Array.isArray(fresh.data()?.history)
          ? fresh.data()!.history
          : [];
        tx.update(docSnap.ref, {
          status: 'Live',
          activatedAt: Timestamp.now(),
          history: [
            ...currentHistory,
            {
              status: 'Live',
              timestamp: Timestamp.now(),
              actorId: 'system-scheduled-release',
            },
          ],
        });
        return fresh.data();
      });

      if (claimedData) {
        activatedIds.push(docSnap.id);
        await dispatchAnnouncementNotifications(
          firestore,
          docSnap.id,
          { ...claimedData, status: 'Live' },
          Boolean(claimedData.sendEmail)
        );
      }
    }

    // 2. Auto-archive expired Live announcements (either explicit endDate <= now, or no endDate & >14 days old)
    const liveSnap = await announcementsRef.where('status', '==', 'Live').get();

    for (const docSnap of liveSnap.docs) {
      const data = docSnap.data();
      const endMs = parseAnyTimestampMs(data.endDate);
      const refStartMs =
        parseAnyTimestampMs(data.activatedAt) ??
        parseAnyTimestampMs(data.startDate) ??
        parseAnyTimestampMs(data.createdAt);

      const expiredByEndDate = endMs !== null && endMs <= nowMs;
      const expiredBy14DayFallback =
        endMs === null && refStartMs !== null && nowMs - refStartMs >= fourteenDaysMs;

      if (expiredByEndDate || expiredBy14DayFallback) {
        await docSnap.ref.update({
          status: 'Archived',
          archivedAt: Timestamp.now(),
          history: FieldValue.arrayUnion({
            status: 'Archived',
            timestamp: Timestamp.now(),
            actorId: expiredByEndDate
              ? 'system-scheduled-expiry'
              : 'system-auto-archive-14d',
          }),
        });
        archivedIds.push(docSnap.id);
      }
    }

    const nextDueInSeconds =
      nearestFutureStartMs !== null
        ? Math.max(1, Math.ceil((nearestFutureStartMs - Date.now()) / 1000))
        : null;

    return {
      success: true,
      activatedIds,
      archivedIds,
      nextDueInSeconds,
    };
  } catch (err: any) {
    console.error('[processScheduledAndExpiredAnnouncementsAction] Error:', err);
    return {
      success: false,
      activatedIds,
      archivedIds,
      error: err?.message || 'Failed processing scheduled announcements.',
    };
  }
}
