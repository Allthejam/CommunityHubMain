'use server';

import { initializeAdminApp } from '@/firebase/admin-app';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { sendPushNotificationAction } from './notificationActions';

const MAX_NETWORK_COMMUNITIES = 15;

export type NetworkMemberSummary = {
  id: string;
  name: string;
  region?: string;
  state?: string;
  settlementType?: string;
  provisionalByAdmin?: boolean;
  joinedVia?: 'founder' | 'accepted_invite' | 'approved_request';
  joinedAt: string;
};

export type NetworkInviteItem = {
  communityId: string;
  communityName: string;
  region?: string;
  invitedByCommunityId: string;
  invitedByCommunityName: string;
  invitedAt: string;
};

export type NetworkJoinRequestItem = {
  communityId: string;
  communityName: string;
  region?: string;
  requestedByUserId: string;
  requestedAt: string;
};

export type CommunityNetworkRecord = {
  id: string;
  name: string;
  description: string;
  founderCommunityId: string;
  founderCommunityName: string;
  memberCommunityIds: string[];
  memberCommunities: NetworkMemberSummary[];
  pendingInvites: NetworkInviteItem[];
  joinRequests: NetworkJoinRequestItem[];
  lastUpdatedByCommunityName?: string;
  createdAt?: string;
  updatedAt?: string;
};

const ADMIN_EMAILS = [
  'allan_jamieson@outlook.com',
  'west2uk@hotmail.co.uk',
  'a.jamieson@my-community-hub.co.uk',
  'info@my-community-hub.co.uk',
];

async function verifyLeaderOrAdmin(
  firestore: FirebaseFirestore.Firestore,
  userId: string,
  communityId: string
): Promise<{ allowed: boolean; isAdmin: boolean; error?: string }> {
  if (!userId) {
    return { allowed: false, isAdmin: false, error: 'Authentication required.' };
  }
  const userSnap = await firestore.collection('users').doc(userId).get();
  if (!userSnap.exists) {
    return { allowed: false, isAdmin: false, error: 'User profile not found.' };
  }
  const u = userSnap.data() || {};
  const email = String(u.email || '').toLowerCase().trim();
  const isAdmin =
    ADMIN_EMAILS.includes(email) ||
    ['admin', 'owner', 'administrator', 'superadmin'].includes(String(u.accountType || '').toLowerCase()) ||
    ['admin', 'owner', 'administrator', 'superadmin'].includes(String(u.role || '').toLowerCase()) ||
    u.isAdmin === true ||
    u.permissions?.isAdmin === true;

  if (isAdmin) {
    return { allowed: true, isAdmin: true };
  }

  const roleInComm = u.communityRoles?.[communityId]?.role;
  const homeId = u.primaryHomeCommunityId || u.homeCommunityId || u.communityId;
  const isLeaderRole = ['president', 'leader', 'vice-president'].includes(String(roleInComm || '').toLowerCase()) ||
    (homeId === communityId && ['president', 'leader', 'vice-president'].includes(String(u.role || '').toLowerCase()));

  if (!isLeaderRole) {
    return {
      allowed: false,
      isAdmin: false,
      error: 'Only a Community Leader or Platform Administrator can manage Community Networks.',
    };
  }

  return { allowed: true, isAdmin: false };
}

const LEADER_ROLES = ['leader', 'president', 'vice-president', 'owner', 'admin', 'administrator'];

async function findCommunityLeaderIds(
  firestore: FirebaseFirestore.Firestore,
  communityId: string
): Promise<string[]> {
  const leaderIds = new Set<string>();
  try {
    const [roleSnap, homeSnap, primarySnap, commSnap] = await Promise.all([
      firestore
        .collection('users')
        .where(`communityRoles.${communityId}.role`, 'in', LEADER_ROLES)
        .limit(10)
        .get(),
      firestore
        .collection('users')
        .where('homeCommunityId', '==', communityId)
        .where('role', 'in', LEADER_ROLES)
        .limit(10)
        .get(),
      firestore
        .collection('users')
        .where('primaryHomeCommunityId', '==', communityId)
        .where('role', 'in', LEADER_ROLES)
        .limit(10)
        .get(),
      firestore
        .collection('users')
        .where('communityId', '==', communityId)
        .where('role', 'in', LEADER_ROLES)
        .limit(10)
        .get(),
    ]);

    roleSnap.docs.forEach((d) => leaderIds.add(d.id));
    homeSnap.docs.forEach((d) => leaderIds.add(d.id));
    primarySnap.docs.forEach((d) => {
      leaderIds.add(d.id);
    });
    commSnap.docs.forEach((d) => {
      const u = d.data() || {};
      const trueHome = u.primaryHomeCommunityId || u.homeCommunityId || u.communityId;
      if (trueHome === communityId) {
        leaderIds.add(d.id);
      }
    });
  } catch (err) {
    console.warn('findCommunityLeaderIds warning:', err);
  }
  return Array.from(leaderIds);
}

async function notifyCommunitiesLeaders(
  firestore: FirebaseFirestore.Firestore,
  communityIds: string[],
  payload: {
    type: string;
    subject: string;
    message: string;
    from: string;
    networkId: string;
    networkName: string;
  }
) {
  const pushRecipientIds = new Set<string>();

  for (const cid of communityIds) {
    const leaderIds = await findCommunityLeaderIds(firestore, cid);

    if (leaderIds.length === 0) {
      // Community has no assigned leader yet — write a community-scoped notification so it appears
      // in that community's Back Office inbox immediately and awaits its incoming Leader.
      await firestore.collection('notifications').add({
        recipientId: `community_${cid}`,
        communityId: cid,
        type: payload.type,
        subject: payload.subject,
        from: payload.from,
        date: Timestamp.now(),
        status: 'new',
        details: {
          message: payload.message,
          networkId: payload.networkId,
          networkName: payload.networkName,
          communityId: cid,
        },
        actionUrl: '/leader/community-network',
      });
    } else {
      for (const leaderId of leaderIds) {
        pushRecipientIds.add(leaderId);
        await firestore.collection('notifications').add({
          recipientId: leaderId,
          communityId: cid,
          type: payload.type,
          subject: payload.subject,
          from: payload.from,
          date: Timestamp.now(),
          status: 'new',
          details: {
            message: payload.message,
            networkId: payload.networkId,
            networkName: payload.networkName,
            communityId: cid,
          },
          actionUrl: '/leader/community-network',
        });
      }
    }
  }

  // Trigger Web Push notifications to mobile & desktop devices for all resolved Leader accounts
  if (pushRecipientIds.size > 0) {
    await sendPushNotificationAction({
      audience: {
        type: 'users',
        value: Array.from(pushRecipientIds),
      },
      notification: {
        title: payload.subject,
        body: payload.message,
        tag: `community-network-${payload.networkId}`,
        url: '/leader/community-network',
      },
    }).catch((err) => console.warn('Push notification send warning:', err));
  }
}

async function syncMemberCommunityDocs(
  firestore: FirebaseFirestore.Firestore,
  networkId: string,
  name: string,
  description: string,
  members: NetworkMemberSummary[],
  removedCommunityIds: string[] = []
) {
  // Fetch live settlementType from each member community doc so collective labels stay 100% current
  const commSnaps = await Promise.all(
    members.map((m) =>
      firestore
        .collection('communities')
        .doc(m.id)
        .get()
        .catch(() => null)
    )
  );
  const settlementById = new Map<string, string>();
  commSnaps.forEach((snap, idx) => {
    const fallback = members[idx]?.settlementType || '';
    const live = snap && snap.exists ? String(snap.data()?.settlementType || fallback) : fallback;
    if (members[idx]?.id) {
      settlementById.set(members[idx].id, live);
    }
  });

  const batch = firestore.batch();
  const memberIds = members.map((m) => m.id);
  const compactMembers = members.map((m) => ({
    id: m.id,
    name: m.name,
    region: m.region || '',
    settlementType: settlementById.get(m.id) || m.settlementType || '',
    provisionalByAdmin: Boolean(m.provisionalByAdmin),
  }));

  for (const m of members) {
    const commRef = firestore.collection('communities').doc(m.id);
    batch.set(
      commRef,
      {
        communityNetworkId: networkId,
        communityNetworkName: name,
        communityNetworkDescription: description || '',
        communityNetworkMemberIds: memberIds,
        communityNetworkMembers: compactMembers,
        communityNetworkProvisional: Boolean(m.provisionalByAdmin),
      },
      { merge: true }
    );
  }

  for (const removedId of removedCommunityIds) {
    const commRef = firestore.collection('communities').doc(removedId);
    batch.set(
      commRef,
      {
        communityNetworkId: FieldValue.delete(),
        communityNetworkName: FieldValue.delete(),
        communityNetworkDescription: FieldValue.delete(),
        communityNetworkMemberIds: FieldValue.delete(),
        communityNetworkMembers: FieldValue.delete(),
        communityNetworkProvisional: FieldValue.delete(),
      },
      { merge: true }
    );
  }

  await batch.commit();
}

function serializeNetworkDoc(docSnap: FirebaseFirestore.DocumentSnapshot): CommunityNetworkRecord {
  const d = docSnap.data() || {};
  return {
    id: docSnap.id,
    name: d.name || 'Community Network',
    description: d.description || '',
    founderCommunityId: d.founderCommunityId || '',
    founderCommunityName: d.founderCommunityName || '',
    memberCommunityIds: Array.isArray(d.memberCommunityIds) ? d.memberCommunityIds : [],
    memberCommunities: Array.isArray(d.memberCommunities) ? d.memberCommunities : [],
    pendingInvites: Array.isArray(d.pendingInvites) ? d.pendingInvites : [],
    joinRequests: Array.isArray(d.joinRequests) ? d.joinRequests : [],
    lastUpdatedByCommunityName: d.lastUpdatedByCommunityName || undefined,
    createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : d.createdAt || undefined,
    updatedAt: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : d.updatedAt || undefined,
  };
}

export async function updateCommunitySettlementTypeAction(params: {
  communityId: string;
  userId: string;
  settlementType: string;
}): Promise<{ success: boolean; settlementType?: string; error?: string }> {
  try {
    const { communityId, userId, settlementType } = params;
    if (!communityId) {
      return { success: false, error: 'Community ID is required.' };
    }

    const { firestore } = initializeAdminApp();
    const auth = await verifyLeaderOrAdmin(firestore, userId, communityId);
    if (!auth.allowed) {
      return { success: false, error: auth.error };
    }

    const cleanType = !settlementType || settlementType === 'none' ? '' : settlementType.trim();
    const commRef = firestore.collection('communities').doc(communityId);
    const commSnap = await commRef.get();
    if (!commSnap.exists) {
      return { success: false, error: 'Community not found.' };
    }

    await commRef.set(
      {
        settlementType: cleanType,
        updatedAt: Timestamp.now(),
      },
      { merge: true }
    );

    const commData = commSnap.data() || {};
    const networkId = commData.communityNetworkId;
    if (networkId) {
      const netRef = firestore.collection('community_networks').doc(networkId);
      const netSnap = await netRef.get();
      if (netSnap.exists) {
        const net = serializeNetworkDoc(netSnap);
        const updatedMembers = net.memberCommunities.map((m) =>
          m.id === communityId ? { ...m, settlementType: cleanType } : m
        );
        await netRef.update({
          memberCommunities: updatedMembers,
          updatedAt: Timestamp.now(),
        });
        await syncMemberCommunityDocs(
          firestore,
          networkId,
          net.name,
          net.description,
          updatedMembers
        );
      }
    }

    return { success: true, settlementType: cleanType };
  } catch (error: any) {
    console.error('updateCommunitySettlementTypeAction error:', error);
    return {
      success: false,
      error: error?.message || 'Failed to save community classification.',
    };
  }
}

export async function createCommunityNetworkAction(params: {
  communityId: string;
  userId: string;
  name: string;
  description?: string;
}): Promise<{ success: boolean; networkId?: string; error?: string }> {
  const { firestore } = initializeAdminApp();
  try {
    const cleanName = (params.name || '').trim();
    if (cleanName.length < 3) {
      return { success: false, error: 'Please enter a network name of at least 3 characters.' };
    }

    const auth = await verifyLeaderOrAdmin(firestore, params.userId, params.communityId);
    if (!auth.allowed) {
      return { success: false, error: auth.error };
    }

    const commSnap = await firestore.collection('communities').doc(params.communityId).get();
    if (!commSnap.exists) {
      return { success: false, error: 'Community not found.' };
    }
    const commData = commSnap.data() || {};
    if (commData.communityNetworkId) {
      return {
        success: false,
        error: `${commData.name || 'This community'} already belongs to "${commData.communityNetworkName || 'a Community Network'}". A community can only belong to one network at a time.`,
      };
    }

    // Check duplicate network name
    const dupSnap = await firestore
      .collection('community_networks')
      .where('nameLower', '==', cleanName.toLowerCase())
      .limit(1)
      .get();
    if (!dupSnap.empty) {
      return {
        success: false,
        error: `A Community Network named "${cleanName}" already exists. Search for it below to request membership!`,
      };
    }

    const nowIso = new Date().toISOString();
    const founderMember: NetworkMemberSummary = {
      id: params.communityId,
      name: commData.name || 'Community',
      region: commData.region || '',
      state: commData.state || '',
      provisionalByAdmin: false,
      joinedVia: 'founder',
      joinedAt: nowIso,
    };

    const netRef = firestore.collection('community_networks').doc();
    const cleanDesc = (params.description || '').trim();

    await netRef.set({
      name: cleanName,
      nameLower: cleanName.toLowerCase(),
      description: cleanDesc,
      founderCommunityId: params.communityId,
      founderCommunityName: founderMember.name,
      memberCommunityIds: [params.communityId],
      memberCommunities: [founderMember],
      pendingInvites: [],
      joinRequests: [],
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });

    await syncMemberCommunityDocs(firestore, netRef.id, cleanName, cleanDesc, [founderMember]);

    // Clean up any open invites/requests for this community across other networks since it is now locked in its own group
    const otherNetsSnap = await firestore.collection('community_networks').get();
    for (const d of otherNetsSnap.docs) {
      if (d.id === netRef.id) continue;
      const od = serializeNetworkDoc(d);
      const hasInv = od.pendingInvites.some((i) => i.communityId === params.communityId);
      const hasReq = od.joinRequests.some((r) => r.communityId === params.communityId);
      if (hasInv || hasReq) {
        await d.ref.update({
          pendingInvites: od.pendingInvites.filter((i) => i.communityId !== params.communityId),
          joinRequests: od.joinRequests.filter((r) => r.communityId !== params.communityId),
          updatedAt: Timestamp.now(),
        });
      }
    }

    return { success: true, networkId: netRef.id };
  } catch (error: any) {
    console.error('createCommunityNetworkAction error:', error);
    return { success: false, error: error.message || 'Failed to create Community Network.' };
  }
}

export async function updateCommunityNetworkDetailsAction(params: {
  networkId: string;
  actingCommunityId: string;
  userId: string;
  name: string;
  description?: string;
}): Promise<{ success: boolean; error?: string }> {
  const { firestore } = initializeAdminApp();
  try {
    const cleanName = (params.name || '').trim();
    if (cleanName.length < 3) {
      return { success: false, error: 'Network name must be at least 3 characters.' };
    }

    const auth = await verifyLeaderOrAdmin(firestore, params.userId, params.actingCommunityId);
    if (!auth.allowed) {
      return { success: false, error: auth.error };
    }

    const netRef = firestore.collection('community_networks').doc(params.networkId);
    const netSnap = await netRef.get();
    if (!netSnap.exists) {
      return { success: false, error: 'Community Network not found.' };
    }
    const net = serializeNetworkDoc(netSnap);

    if (!auth.isAdmin && !net.memberCommunityIds.includes(params.actingCommunityId)) {
      return { success: false, error: 'Only member communities of this network can edit its details.' };
    }

    if (cleanName.toLowerCase() !== net.name.toLowerCase()) {
      const dupSnap = await firestore
        .collection('community_networks')
        .where('nameLower', '==', cleanName.toLowerCase())
        .limit(1)
        .get();
      if (!dupSnap.empty && dupSnap.docs[0].id !== params.networkId) {
        return { success: false, error: `Another Community Network is already using the name "${cleanName}".` };
      }
    }

    const actingMember = net.memberCommunities.find((m) => m.id === params.actingCommunityId);
    const actingName = actingMember?.name || (auth.isAdmin ? 'Platform Admin' : 'Member Community');
    const cleanDesc = (params.description || '').trim();
    const oldName = net.name;

    await netRef.update({
      name: cleanName,
      nameLower: cleanName.toLowerCase(),
      description: cleanDesc,
      lastUpdatedByCommunityName: actingName,
      updatedAt: Timestamp.now(),
    });

    await syncMemberCommunityDocs(firestore, params.networkId, cleanName, cleanDesc, net.memberCommunities);

    const otherMemberIds = net.memberCommunityIds.filter((id) => id !== params.actingCommunityId);
    if (otherMemberIds.length > 0 && oldName !== cleanName) {
      await notifyCommunitiesLeaders(firestore, otherMemberIds, {
        type: 'Community Network',
        subject: `Network Renamed to "${cleanName}"`,
        message: `${actingName} updated your Community Network name from "${oldName}" to "${cleanName}".`,
        from: actingName,
        networkId: params.networkId,
        networkName: cleanName,
      });
    }

    return { success: true };
  } catch (error: any) {
    console.error('updateCommunityNetworkDetailsAction error:', error);
    return { success: false, error: error.message || 'Failed to update network details.' };
  }
}

export async function inviteOrAddCommunityToNetworkAction(params: {
  networkId: string;
  actingCommunityId: string;
  targetCommunityId: string;
  userId: string;
  adminDirectAdd?: boolean;
}): Promise<{ success: boolean; mode?: 'added' | 'invited'; error?: string }> {
  const { firestore } = initializeAdminApp();
  try {
    const auth = await verifyLeaderOrAdmin(firestore, params.userId, params.actingCommunityId);
    if (!auth.allowed) {
      return { success: false, error: auth.error };
    }

    const [netSnap, targetSnap] = await Promise.all([
      firestore.collection('community_networks').doc(params.networkId).get(),
      firestore.collection('communities').doc(params.targetCommunityId).get(),
    ]);

    if (!netSnap.exists) return { success: false, error: 'Community Network not found.' };
    if (!targetSnap.exists) return { success: false, error: 'Target community not found.' };

    const net = serializeNetworkDoc(netSnap);
    if (!auth.isAdmin && !net.memberCommunityIds.includes(params.actingCommunityId)) {
      return { success: false, error: 'Only member communities can invite neighbours to this network.' };
    }

    if (net.memberCommunityIds.includes(params.targetCommunityId)) {
      return { success: false, error: 'That community is already a member of this network.' };
    }

    if (net.memberCommunityIds.length >= MAX_NETWORK_COMMUNITIES) {
      return {
        success: false,
        error: `Community Networks are capped at ${MAX_NETWORK_COMMUNITIES} linked communities to keep local feeds genuinely local.`,
      };
    }

    // Strict Rule: Check if target community is already a member of ANY network (locked from invitation!)
    const allNetsSnap = await firestore.collection('community_networks').get();
    const existingMembershipNet = allNetsSnap.docs
      .map(serializeNetworkDoc)
      .find((n) => n.memberCommunityIds.includes(params.targetCommunityId));

    const targetData = targetSnap.data() || {};
    if (existingMembershipNet || targetData.communityNetworkId) {
      const lockedTo = existingMembershipNet?.name || targetData.communityNetworkName || 'another Community Network';
      return {
        success: false,
        error: `${targetData.name || 'That community'} is already a member of "${lockedTo}" and is locked from invitation.`,
      };
    }

    const actingMember = net.memberCommunities.find((m) => m.id === params.actingCommunityId);
    const actingName = actingMember?.name || net.founderCommunityName || 'Member Community';
    const nowIso = new Date().toISOString();

    // Only auto-complete if the target community ALREADY submitted a Join Request to THIS network
    const existingRequest = net.joinRequests.find((r) => r.communityId === params.targetCommunityId);
    if (existingRequest) {
      const newMember: NetworkMemberSummary = {
        id: params.targetCommunityId,
        name: targetData.name || 'Community',
        region: targetData.region || '',
        state: targetData.state || '',
        provisionalByAdmin: false,
        joinedVia: 'approved_request',
        joinedAt: nowIso,
      };
      const updatedMembers = [...net.memberCommunities, newMember];
      const updatedIds = updatedMembers.map((m) => m.id);
      const remainingInvites = net.pendingInvites.filter((i) => i.communityId !== params.targetCommunityId);
      const remainingRequests = net.joinRequests.filter((r) => r.communityId !== params.targetCommunityId);

      await firestore.collection('community_networks').doc(params.networkId).update({
        memberCommunityIds: updatedIds,
        memberCommunities: updatedMembers,
        pendingInvites: remainingInvites,
        joinRequests: remainingRequests,
        updatedAt: Timestamp.now(),
      });

      await syncMemberCommunityDocs(firestore, params.networkId, net.name, net.description, updatedMembers);
      return { success: true, mode: 'added' };
    }

    // STRICT INVITE FLOW: Never add to memberCommunities or touch target community doc until its Leader accepts!
    if (net.pendingInvites.some((i) => i.communityId === params.targetCommunityId)) {
      return { success: false, error: `An invitation is already pending for ${targetData.name || 'that community'}.` };
    }

    const invite: NetworkInviteItem = {
      communityId: params.targetCommunityId,
      communityName: targetData.name || 'Community',
      region: targetData.region || '',
      invitedByCommunityId: params.actingCommunityId,
      invitedByCommunityName: actingName,
      invitedAt: nowIso,
    };

    await firestore.collection('community_networks').doc(params.networkId).update({
      pendingInvites: [...net.pendingInvites, invite],
      updatedAt: Timestamp.now(),
    });

    await notifyCommunitiesLeaders(firestore, [params.targetCommunityId], {
      type: 'Community Network Invite',
      subject: `Pending Invitation: Join "${net.name}" Community Network`,
      message: `${actingName} invited ${invite.communityName} to join the "${net.name}" Community Network. Open your Community Network page to accept or decline.`,
      from: actingName,
      networkId: params.networkId,
      networkName: net.name,
    });

    return { success: true, mode: 'invited' };
  } catch (error: any) {
    console.error('inviteOrAddCommunityToNetworkAction error:', error);
    return { success: false, error: error.message || 'Failed to invite community.' };
  }
}

export async function respondToNetworkInviteAction(params: {
  networkId: string;
  communityId: string;
  userId: string;
  accept: boolean;
}): Promise<{ success: boolean; error?: string }> {
  const { firestore } = initializeAdminApp();
  try {
    const auth = await verifyLeaderOrAdmin(firestore, params.userId, params.communityId);
    if (!auth.allowed) return { success: false, error: auth.error };

    const [netSnap, commSnap] = await Promise.all([
      firestore.collection('community_networks').doc(params.networkId).get(),
      firestore.collection('communities').doc(params.communityId).get(),
    ]);

    if (!netSnap.exists) return { success: false, error: 'Community Network no longer exists.' };
    if (!commSnap.exists) return { success: false, error: 'Community not found.' };

    const net = serializeNetworkDoc(netSnap);
    const commData = commSnap.data() || {};
    const remainingInvites = net.pendingInvites.filter((i) => i.communityId !== params.communityId);

    const decliningOrJoiningName = commData.name || 'Invited Community';

    if (!params.accept) {
      await firestore.collection('community_networks').doc(params.networkId).update({
        pendingInvites: remainingInvites,
        updatedAt: Timestamp.now(),
      });

      // Notify all member Leaders of the network that the invitation was declined
      await notifyCommunitiesLeaders(firestore, net.memberCommunityIds, {
        type: 'Community Network',
        subject: `Invitation Declined: ${decliningOrJoiningName} Declined "${net.name}"`,
        message: `${decliningOrJoiningName} has declined the invitation to join the "${net.name}" Community Network.`,
        from: decliningOrJoiningName,
        networkId: params.networkId,
        networkName: net.name,
      });

      return { success: true };
    }

    if (commData.communityNetworkId && commData.communityNetworkId !== params.networkId) {
      return {
        success: false,
        error: `${commData.name || 'Your community'} is already in "${commData.communityNetworkName}". Leave that network first before joining another.`,
      };
    }

    if (net.memberCommunityIds.length >= MAX_NETWORK_COMMUNITIES) {
      return { success: false, error: `This network has reached the ${MAX_NETWORK_COMMUNITIES}-community maximum.` };
    }

    const newMember: NetworkMemberSummary = {
      id: params.communityId,
      name: commData.name || 'Community',
      region: commData.region || '',
      state: commData.state || '',
      provisionalByAdmin: false,
      joinedVia: 'accepted_invite',
      joinedAt: new Date().toISOString(),
    };

    const updatedMembers = net.memberCommunityIds.includes(params.communityId)
      ? net.memberCommunities
      : [...net.memberCommunities, newMember];
    const updatedIds = updatedMembers.map((m) => m.id);
    const remainingRequests = net.joinRequests.filter((r) => r.communityId !== params.communityId);

    await firestore.collection('community_networks').doc(params.networkId).update({
      memberCommunityIds: updatedIds,
      memberCommunities: updatedMembers,
      pendingInvites: remainingInvites,
      joinRequests: remainingRequests,
      updatedAt: Timestamp.now(),
    });

    await syncMemberCommunityDocs(firestore, params.networkId, net.name, net.description, updatedMembers);

    await notifyCommunitiesLeaders(
      firestore,
      net.memberCommunityIds.filter((id) => id !== params.communityId),
      {
        type: 'Community Network',
        subject: `Invitation Accepted: ${newMember.name} Joined "${net.name}"!`,
        message: `${newMember.name} accepted the invitation and is now part of the "${net.name}" Community Network.`,
        from: newMember.name,
        networkId: params.networkId,
        networkName: net.name,
      }
    );

    return { success: true };
  } catch (error: any) {
    console.error('respondToNetworkInviteAction error:', error);
    return { success: false, error: error.message || 'Failed to respond to invitation.' };
  }
}

export async function requestToJoinNetworkAction(params: {
  networkId: string;
  communityId: string;
  userId: string;
}): Promise<{ success: boolean; autoJoined?: boolean; error?: string }> {
  const { firestore } = initializeAdminApp();
  try {
    const auth = await verifyLeaderOrAdmin(firestore, params.userId, params.communityId);
    if (!auth.allowed) return { success: false, error: auth.error };

    const [netSnap, commSnap] = await Promise.all([
      firestore.collection('community_networks').doc(params.networkId).get(),
      firestore.collection('communities').doc(params.communityId).get(),
    ]);

    if (!netSnap.exists) return { success: false, error: 'Community Network not found.' };
    if (!commSnap.exists) return { success: false, error: 'Community not found.' };

    const net = serializeNetworkDoc(netSnap);
    const commData = commSnap.data() || {};

    if (commData.communityNetworkId) {
      return {
        success: false,
        error: `${commData.name || 'This community'} already belongs to "${commData.communityNetworkName || 'a network'}".`,
      };
    }

    if (net.memberCommunityIds.length >= MAX_NETWORK_COMMUNITIES) {
      return { success: false, error: `This network has reached the ${MAX_NETWORK_COMMUNITIES}-community limit.` };
    }

    // If this network already invited this community, auto-accept right away!
    if (net.pendingInvites.some((i) => i.communityId === params.communityId)) {
      const acceptRes = await respondToNetworkInviteAction({
        networkId: params.networkId,
        communityId: params.communityId,
        userId: params.userId,
        accept: true,
      });
      return { ...acceptRes, autoJoined: acceptRes.success };
    }

    if (net.joinRequests.some((r) => r.communityId === params.communityId)) {
      return { success: false, error: 'A membership request to this network is already pending approval.' };
    }

    const reqItem: NetworkJoinRequestItem = {
      communityId: params.communityId,
      communityName: commData.name || 'Community',
      region: commData.region || '',
      requestedByUserId: params.userId,
      requestedAt: new Date().toISOString(),
    };

    await firestore.collection('community_networks').doc(params.networkId).update({
      joinRequests: [...net.joinRequests, reqItem],
      updatedAt: Timestamp.now(),
    });

    // Notify ALL member community Leaders — any equal-partner community in the network can approve!
    await notifyCommunitiesLeaders(firestore, net.memberCommunityIds, {
      type: 'Community Network Request',
      subject: `${reqItem.communityName} Requested to Join "${net.name}"`,
      message: `${reqItem.communityName}${reqItem.region ? ` (${reqItem.region})` : ''} has requested to join the "${net.name}" Community Network. Any member Leader can approve or decline in Community Network settings.`,
      from: reqItem.communityName,
      networkId: params.networkId,
      networkName: net.name,
    });

    return { success: true };
  } catch (error: any) {
    console.error('requestToJoinNetworkAction error:', error);
    return { success: false, error: error.message || 'Failed to submit membership request.' };
  }
}

export async function respondToJoinRequestAction(params: {
  networkId: string;
  actingCommunityId: string;
  requestingCommunityId: string;
  userId: string;
  approve: boolean;
}): Promise<{ success: boolean; error?: string }> {
  const { firestore } = initializeAdminApp();
  try {
    const auth = await verifyLeaderOrAdmin(firestore, params.userId, params.actingCommunityId);
    if (!auth.allowed) return { success: false, error: auth.error };

    const [netSnap, reqCommSnap] = await Promise.all([
      firestore.collection('community_networks').doc(params.networkId).get(),
      firestore.collection('communities').doc(params.requestingCommunityId).get(),
    ]);

    if (!netSnap.exists) return { success: false, error: 'Community Network not found.' };
    if (!reqCommSnap.exists) return { success: false, error: 'Requesting community not found.' };

    const net = serializeNetworkDoc(netSnap);
    if (!auth.isAdmin && !net.memberCommunityIds.includes(params.actingCommunityId)) {
      return { success: false, error: 'Only member communities of this network can approve membership requests.' };
    }

    const remainingRequests = net.joinRequests.filter((r) => r.communityId !== params.requestingCommunityId);
    const actingMember = net.memberCommunities.find((m) => m.id === params.actingCommunityId);
    const actingName = actingMember?.name || (auth.isAdmin ? 'Platform Admin' : 'Member Community');
    const reqData = reqCommSnap.data() || {};

    const reqCommunityName = reqData.name || 'Requesting Community';

    if (!params.approve) {
      await firestore.collection('community_networks').doc(params.networkId).update({
        joinRequests: remainingRequests,
        updatedAt: Timestamp.now(),
      });

      // Notify the requesting community's Leader(s) that their membership request was declined
      await notifyCommunitiesLeaders(firestore, [params.requestingCommunityId], {
        type: 'Community Network',
        subject: `Membership Request Declined: "${net.name}"`,
        message: `Your request for ${reqCommunityName} to join the "${net.name}" Community Network was declined by ${actingName}.`,
        from: net.name,
        networkId: params.networkId,
        networkName: net.name,
      });

      // Also notify fellow network member Leaders (excluding the acting community)
      const fellowMemberIds = net.memberCommunityIds.filter((id) => id !== params.actingCommunityId);
      if (fellowMemberIds.length > 0) {
        await notifyCommunitiesLeaders(firestore, fellowMemberIds, {
          type: 'Community Network',
          subject: `Request Declined: ${reqCommunityName} ("${net.name}")`,
          message: `${actingName} declined ${reqCommunityName}'s request to join "${net.name}".`,
          from: actingName,
          networkId: params.networkId,
          networkName: net.name,
        });
      }

      return { success: true };
    }

    if (reqData.communityNetworkId && reqData.communityNetworkId !== params.networkId) {
      await firestore.collection('community_networks').doc(params.networkId).update({
        joinRequests: remainingRequests,
        updatedAt: Timestamp.now(),
      });
      return {
        success: false,
        error: `${reqData.name || 'That community'} has already joined another network.`,
      };
    }

    if (net.memberCommunityIds.length >= MAX_NETWORK_COMMUNITIES) {
      return { success: false, error: `This network has reached the ${MAX_NETWORK_COMMUNITIES}-community limit.` };
    }

    const newMember: NetworkMemberSummary = {
      id: params.requestingCommunityId,
      name: reqData.name || 'Community',
      region: reqData.region || '',
      state: reqData.state || '',
      provisionalByAdmin: false,
      joinedVia: 'approved_request',
      joinedAt: new Date().toISOString(),
    };

    const updatedMembers = net.memberCommunityIds.includes(params.requestingCommunityId)
      ? net.memberCommunities
      : [...net.memberCommunities, newMember];
    const updatedIds = updatedMembers.map((m) => m.id);
    const remainingInvites = net.pendingInvites.filter((i) => i.communityId !== params.requestingCommunityId);

    await firestore.collection('community_networks').doc(params.networkId).update({
      memberCommunityIds: updatedIds,
      memberCommunities: updatedMembers,
      joinRequests: remainingRequests,
      pendingInvites: remainingInvites,
      updatedAt: Timestamp.now(),
    });

    await syncMemberCommunityDocs(firestore, params.networkId, net.name, net.description, updatedMembers);

    // 1. Notify the newly approved community's Leader(s) directly
    await notifyCommunitiesLeaders(firestore, [params.requestingCommunityId], {
      type: 'Community Network',
      subject: `Membership Approved: Welcome to "${net.name}"!`,
      message: `${actingName} approved ${newMember.name}'s request to join the "${net.name}" Community Network!`,
      from: actingName,
      networkId: params.networkId,
      networkName: net.name,
    });

    // 2. Notify all fellow member Leaders in the network
    const otherFellowIds = net.memberCommunityIds.filter(
      (id) => id !== params.actingCommunityId && id !== params.requestingCommunityId
    );
    if (otherFellowIds.length > 0) {
      await notifyCommunitiesLeaders(firestore, otherFellowIds, {
        type: 'Community Network',
        subject: `New Member Approved: ${newMember.name} Joined "${net.name}"`,
        message: `${actingName} approved ${newMember.name} into the "${net.name}" Community Network.`,
        from: actingName,
        networkId: params.networkId,
        networkName: net.name,
      });
    }

    return { success: true };
  } catch (error: any) {
    console.error('respondToJoinRequestAction error:', error);
    return { success: false, error: error.message || 'Failed to process membership request.' };
  }
}

export async function cancelNetworkInviteOrRequestAction(params: {
  networkId: string;
  actingCommunityId: string;
  targetCommunityId: string;
  userId: string;
  kind: 'invite' | 'request';
}): Promise<{ success: boolean; error?: string }> {
  const { firestore } = initializeAdminApp();
  try {
    const auth = await verifyLeaderOrAdmin(firestore, params.userId, params.actingCommunityId);
    if (!auth.allowed) return { success: false, error: auth.error };

    const netRef = firestore.collection('community_networks').doc(params.networkId);
    const netSnap = await netRef.get();
    if (!netSnap.exists) return { success: true };
    const net = serializeNetworkDoc(netSnap);

    if (params.kind === 'invite') {
      await netRef.update({
        pendingInvites: net.pendingInvites.filter((i) => i.communityId !== params.targetCommunityId),
        updatedAt: Timestamp.now(),
      });
    } else {
      await netRef.update({
        joinRequests: net.joinRequests.filter((r) => r.communityId !== params.targetCommunityId),
        updatedAt: Timestamp.now(),
      });
    }
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || 'Failed to cancel.' };
  }
}

export async function leaveCommunityNetworkAction(params: {
  networkId: string;
  communityId: string;
  userId: string;
}): Promise<{ success: boolean; dissolved?: boolean; error?: string }> {
  const { firestore } = initializeAdminApp();
  try {
    const auth = await verifyLeaderOrAdmin(firestore, params.userId, params.communityId);
    if (!auth.allowed) return { success: false, error: auth.error };

    const netRef = firestore.collection('community_networks').doc(params.networkId);
    const netSnap = await netRef.get();
    if (!netSnap.exists) {
      await syncMemberCommunityDocs(firestore, params.networkId, '', '', [], [params.communityId]);
      return { success: true, dissolved: true };
    }

    const net = serializeNetworkDoc(netSnap);
    const leavingMember = net.memberCommunities.find((m) => m.id === params.communityId);
    const remainingMembers = net.memberCommunities.filter((m) => m.id !== params.communityId);
    const remainingIds = remainingMembers.map((m) => m.id);

    if (remainingMembers.length === 0) {
      await netRef.delete();
      await syncMemberCommunityDocs(firestore, params.networkId, '', '', [], [params.communityId]);
      return { success: true, dissolved: true };
    }

    await netRef.update({
      memberCommunityIds: remainingIds,
      memberCommunities: remainingMembers,
      updatedAt: Timestamp.now(),
    });

    await syncMemberCommunityDocs(
      firestore,
      params.networkId,
      net.name,
      net.description,
      remainingMembers,
      [params.communityId]
    );

    if (leavingMember) {
      await notifyCommunitiesLeaders(firestore, remainingIds, {
        type: 'Community Network',
        subject: `Member Left Network: ${leavingMember.name} Left "${net.name}"`,
        message: `${leavingMember.name} has left the "${net.name}" Community Network.`,
        from: leavingMember.name,
        networkId: params.networkId,
        networkName: net.name,
      });
    }

    return { success: true, dissolved: false };
  } catch (error: any) {
    console.error('leaveCommunityNetworkAction error:', error);
    return { success: false, error: error.message || 'Failed to leave Community Network.' };
  }
}

export async function confirmProvisionalNetworkMembershipAction(params: {
  networkId: string;
  communityId: string;
  userId: string;
}): Promise<{ success: boolean; error?: string }> {
  const { firestore } = initializeAdminApp();
  try {
    const auth = await verifyLeaderOrAdmin(firestore, params.userId, params.communityId);
    if (!auth.allowed) return { success: false, error: auth.error };

    const netRef = firestore.collection('community_networks').doc(params.networkId);
    const netSnap = await netRef.get();
    if (!netSnap.exists) return { success: false, error: 'Community Network not found.' };
    const net = serializeNetworkDoc(netSnap);

    const updatedMembers = net.memberCommunities.map((m) =>
      m.id === params.communityId ? { ...m, provisionalByAdmin: false } : m
    );

    await netRef.update({
      memberCommunities: updatedMembers,
      updatedAt: Timestamp.now(),
    });

    await syncMemberCommunityDocs(firestore, params.networkId, net.name, net.description, updatedMembers);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || 'Failed to confirm network membership.' };
  }
}

export async function searchAllCommunityNetworksAction(params?: {
  queryText?: string;
}): Promise<{ success: boolean; networks: CommunityNetworkRecord[]; error?: string }> {
  const { firestore } = initializeAdminApp();
  try {
    const snap = await firestore.collection('community_networks').get();
    const q = (params?.queryText || '').trim().toLowerCase();
    const all = snap.docs.map(serializeNetworkDoc);
    const filtered = q
      ? all.filter(
          (n) =>
            n.name.toLowerCase().includes(q) ||
            n.description.toLowerCase().includes(q) ||
            n.memberCommunities.some(
              (m) =>
                m.name.toLowerCase().includes(q) ||
                (m.region && m.region.toLowerCase().includes(q))
            )
        )
      : all;

    filtered.sort((a, b) => a.name.localeCompare(b.name));
    return { success: true, networks: filtered };
  } catch (error: any) {
    console.error('searchAllCommunityNetworksAction error:', error);
    return { success: false, networks: [], error: error.message };
  }
}

/**
 * Self-healing migration: converts any non-founder member that was auto-linked without explicit
 * invite acceptance (`!m.joinedVia && m.id !== net.founderCommunityId`) back into a Pending Invitation
 * and wipes `communityNetwork*` from their `communities/{id}` document until their Leader accepts!
 */
export async function ensureStrictInviteAcceptanceAction(networkId: string): Promise<{ migratedCount: number }> {
  if (!networkId) return { migratedCount: 0 };
  const { firestore } = initializeAdminApp();
  try {
    const netRef = firestore.collection('community_networks').doc(networkId);
    const netSnap = await netRef.get();
    if (!netSnap.exists) return { migratedCount: 0 };

    const net = serializeNetworkDoc(netSnap);
    const confirmedMembers: NetworkMemberSummary[] = [];
    const unacceptedMembers: NetworkMemberSummary[] = [];

    for (const m of net.memberCommunities) {
      if (m.id === net.founderCommunityId) {
        confirmedMembers.push({ ...m, provisionalByAdmin: false, joinedVia: m.joinedVia || 'founder' });
      } else if (m.joinedVia === 'accepted_invite' || m.joinedVia === 'approved_request') {
        confirmedMembers.push(m);
      } else {
        unacceptedMembers.push(m);
      }
    }

    if (unacceptedMembers.length === 0) {
      return { migratedCount: 0 };
    }

    const existingInviteIds = new Set(net.pendingInvites.map((i) => i.communityId));
    const convertedInvites: NetworkInviteItem[] = [...net.pendingInvites];
    for (const um of unacceptedMembers) {
      if (!existingInviteIds.has(um.id)) {
        convertedInvites.push({
          communityId: um.id,
          communityName: um.name,
          region: um.region || '',
          invitedByCommunityId: net.founderCommunityId,
          invitedByCommunityName: net.founderCommunityName || 'Founding Community',
          invitedAt: um.joinedAt || new Date().toISOString(),
        });
      }
    }

    await netRef.update({
      memberCommunityIds: confirmedMembers.map((m) => m.id),
      memberCommunities: confirmedMembers,
      pendingInvites: convertedInvites,
      updatedAt: Timestamp.now(),
    });

    await syncMemberCommunityDocs(
      firestore,
      networkId,
      net.name,
      net.description,
      confirmedMembers,
      unacceptedMembers.map((m) => m.id)
    );

    return { migratedCount: unacceptedMembers.length };
  } catch (err) {
    console.warn('ensureStrictInviteAcceptanceAction warning:', err);
    return { migratedCount: 0 };
  }
}

export async function syncPendingNetworkInviteNotificationsAction(targetCommunityId?: string): Promise<void> {
  const { firestore } = initializeAdminApp();
  try {
    const netsSnap = await firestore.collection('community_networks').get();
    for (const d of netsSnap.docs) {
      const net = serializeNetworkDoc(d);
      for (const inv of net.pendingInvites) {
        if (targetCommunityId && inv.communityId !== targetCommunityId) continue;

        const existingNotifSnap = await firestore
          .collection('notifications')
          .where('communityId', '==', inv.communityId)
          .where('type', '==', 'Community Network Invite')
          .limit(5)
          .get();

        const alreadyHasInviteNotif = existingNotifSnap.docs.some(
          (nd) => nd.data()?.details?.networkId === net.id
        );

        if (!alreadyHasInviteNotif) {
          await notifyCommunitiesLeaders(firestore, [inv.communityId], {
            type: 'Community Network Invite',
            subject: `Pending Invitation: Join "${net.name}" Community Network`,
            message: `${inv.invitedByCommunityName} invited ${inv.communityName} to join the "${net.name}" Community Network. Open your Community Network page to accept or decline.`,
            from: inv.invitedByCommunityName || net.name,
            networkId: net.id,
            networkName: net.name,
          });
        }
      }
    }
  } catch (err) {
    console.warn('syncPendingNetworkInviteNotificationsAction warning:', err);
  }
}

export async function getCommunityNetworkDashboardDataAction(params: {
  communityId: string;
}): Promise<{
  success: boolean;
  community?: {
    id: string;
    name: string;
    region: string;
    state: string;
    country: string;
    communityNetworkId?: string;
    communityNetworkProvisional?: boolean;
  };
  currentNetwork?: CommunityNetworkRecord | null;
  incomingInvites: Array<{ network: CommunityNetworkRecord; invite: NetworkInviteItem }>;
  outgoingRequests: Array<{ network: CommunityNetworkRecord; request: NetworkJoinRequestItem }>;
  allNetworks: CommunityNetworkRecord[];
  availableCommunities: Array<{
    id: string;
    name: string;
    region: string;
    state: string;
    country: string;
    leaderCount: number;
    sameRegion: boolean;
    lockedNetworkName?: string | null;
  }>;
  error?: string;
}> {
  const { firestore } = initializeAdminApp();
  try {
    // First heal any auto-linked unaccepted members across networks so pending invites are strictly separated
    const initialNetsSnap = await firestore.collection('community_networks').get();
    for (const d of initialNetsSnap.docs) {
      const raw = d.data() || {};
      const members: any[] = Array.isArray(raw.memberCommunities) ? raw.memberCommunities : [];
      if (members.some((m) => m.id !== raw.founderCommunityId && !m.joinedVia)) {
        await ensureStrictInviteAcceptanceAction(d.id);
      }
    }

    const [commSnap, netSnap, allCommsSnap] = await Promise.all([
      firestore.collection('communities').doc(params.communityId).get(),
      firestore.collection('community_networks').get(),
      firestore.collection('communities').where('visibility', '==', 'public').get(),
    ]);

    if (!commSnap.exists) {
      return {
        success: false,
        incomingInvites: [],
        outgoingRequests: [],
        allNetworks: [],
        availableCommunities: [],
        error: 'Community not found.',
      };
    }

    const cData = commSnap.data() || {};
    const allNetworks = netSnap.docs.map(serializeNetworkDoc).sort((a, b) => a.name.localeCompare(b.name));

    const currentNetwork =
      allNetworks.find((n) => n.memberCommunityIds.includes(params.communityId)) || null;

    const incomingInvites: Array<{ network: CommunityNetworkRecord; invite: NetworkInviteItem }> = [];
    const outgoingRequests: Array<{ network: CommunityNetworkRecord; request: NetworkJoinRequestItem }> = [];

    for (const net of allNetworks) {
      const inv = net.pendingInvites.find((i) => i.communityId === params.communityId);
      if (inv) incomingInvites.push({ network: net, invite: inv });
      const req = net.joinRequests.find((r) => r.communityId === params.communityId);
      if (req) outgoingRequests.push({ network: net, request: req });
    }

    // Ensure every active pending invite across networks has an unread/active notification doc for its community
    await syncPendingNetworkInviteNotificationsAction(params.communityId);

    // Map every community currently in ANY network so they appear LOCKED from invitation
    const commToNetworkName = new Map<string, string>();
    allNetworks.forEach((n) => {
      n.memberCommunityIds.forEach((cid) => commToNetworkName.set(cid, n.name));
    });

    const myRegion = String(cData.region || '').toLowerCase().trim();
    const myState = String(cData.state || '').toLowerCase().trim();

    const availableCommunities = allCommsSnap.docs
      .filter((d) => d.id !== params.communityId && !(currentNetwork?.memberCommunityIds || []).includes(d.id))
      .map((d) => {
        const data = d.data() || {};
        const reg = String(data.region || '').trim();
        const st = String(data.state || '').trim();
        const sameRegion = Boolean(
          (myRegion && reg.toLowerCase() === myRegion) || (!myRegion && myState && st.toLowerCase() === myState)
        );
        const lockedNetworkName = commToNetworkName.get(d.id) || data.communityNetworkName || null;
        return {
          id: d.id,
          name: data.name || 'Unnamed Community',
          region: reg,
          state: st,
          country: data.country || '',
          leaderCount: Number(data.leaderCount || 0),
          sameRegion,
          lockedNetworkName,
        };
      })
      .sort((a, b) => {
        // Show available nearby communities first, then locked nearby, then alphabetical
        const aUnlocked = !a.lockedNetworkName;
        const bUnlocked = !b.lockedNetworkName;
        if (a.sameRegion && !b.sameRegion) return -1;
        if (!a.sameRegion && b.sameRegion) return 1;
        if (aUnlocked && !bUnlocked) return -1;
        if (!aUnlocked && bUnlocked) return 1;
        return a.name.localeCompare(b.name);
      });

    return {
      success: true,
      community: {
        id: commSnap.id,
        name: cData.name || 'Community',
        region: cData.region || '',
        state: cData.state || '',
        country: cData.country || '',
        communityNetworkId: currentNetwork?.id || undefined,
        communityNetworkProvisional: false,
      },
      currentNetwork,
      incomingInvites,
      outgoingRequests,
      allNetworks,
      availableCommunities,
    };
  } catch (error: any) {
    console.error('getCommunityNetworkDashboardDataAction error:', error);
    return {
      success: false,
      incomingInvites: [],
      outgoingRequests: [],
      allNetworks: [],
      availableCommunities: [],
      error: error.message || 'Failed to load Community Network data.',
    };
  }
}
