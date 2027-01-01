'use server';

import { initializeAdminApp } from '@/firebase/admin-app';
import { FieldPath } from 'firebase-admin/firestore';

const MAX_FAVOURITE_COMMUNITIES = 8;

export type FavouriteCommunityAlertSnippet = {
  id: string;
  title: string;
  type: 'Emergency' | 'Urgent';
  message: string;
};

export type FavouriteCommunityPulseItem = {
  id: string;
  name: string;
  region: string;
  state: string;
  settlementType?: string;
  communityNetworkName?: string | null;
  status: string;
  isHomeCommunity: boolean;
  lastVisitedIso: string | null;
  activeAlerts: FavouriteCommunityAlertSnippet[];
  nextEvent: {
    id: string;
    title: string;
    dateIso: string;
  } | null;
  latestNews: {
    id: string;
    title: string;
    dateIso: string;
  } | null;
  counts: {
    businesses: number;
    events: number;
    jobs: number;
  };
};

function toDateSafe(raw: any): Date | null {
  if (!raw) return null;
  if (typeof raw?.toDate === 'function') {
    const d = raw.toDate();
    return isNaN(d.getTime()) ? null : d;
  }
  if (typeof raw?._seconds === 'number') {
    return new Date(raw._seconds * 1000);
  }
  if (typeof raw?.seconds === 'number') {
    return new Date(raw.seconds * 1000);
  }
  const d = new Date(raw);
  return isNaN(d.getTime()) ? null : d;
}

export async function recordCommunityVisitAction(params: {
  userId: string;
  communityId: string;
}): Promise<{ success: boolean }> {
  try {
    const cleanUser = (params.userId || '').trim();
    const cleanComm = (params.communityId || '').trim();
    if (!cleanUser || !cleanComm || cleanUser.startsWith('demo-')) {
      return { success: false };
    }
    const { firestore } = initializeAdminApp();
    await firestore
      .collection('users')
      .doc(cleanUser)
      .set(
        {
          communityLastVisited: {
            [cleanComm]: new Date().toISOString(),
          },
        },
        { merge: true }
      );
    return { success: true };
  } catch (err) {
    console.warn('Could not record community visit timestamp:', err);
    return { success: false };
  }
}

export async function getFavouriteCommunitiesPulseAction(params: {
  userId: string;
}): Promise<{
  success: boolean;
  maxFavourites: number;
  totalSaved: number;
  items: FavouriteCommunityPulseItem[];
  error?: string;
}> {
  try {
    const cleanUserId = (params.userId || '').trim();
    if (!cleanUserId) {
      return {
        success: true,
        maxFavourites: MAX_FAVOURITE_COMMUNITIES,
        totalSaved: 0,
        items: [],
      };
    }

    const { firestore: db } = initializeAdminApp();
    const userSnap = await db.collection('users').doc(cleanUserId).get();
    if (!userSnap.exists) {
      return {
        success: true,
        maxFavourites: MAX_FAVOURITE_COMMUNITIES,
        totalSaved: 0,
        items: [],
      };
    }

    const userData = userSnap.data() || {};
    const rawFavs: string[] = Array.isArray(userData.favouriteCommunities)
      ? Array.from(new Set(userData.favouriteCommunities.filter(Boolean)))
      : [];
    const favIds = rawFavs.slice(0, MAX_FAVOURITE_COMMUNITIES);

    if (favIds.length === 0) {
      return {
        success: true,
        maxFavourites: MAX_FAVOURITE_COMMUNITIES,
        totalSaved: 0,
        items: [],
      };
    }

    const homeCommId =
      userData.primaryHomeCommunityId || userData.homeCommunityId || userData.communityId || '';
    const lastVisitedMap: Record<string, string> =
      userData.communityLastVisited && typeof userData.communityLastVisited === 'object'
        ? userData.communityLastVisited
        : {};

    // Because favIds.length <= 8 (strictly <= 10), every single Firestore lookup below executes in ONE round-trip!
    const [commSnap, annSnap, eventsSnap, newsSnap, bizSnap, jobsSnap] = await Promise.all([
      db.collection('communities').where(FieldPath.documentId(), 'in', favIds).get(),
      db.collection('announcements').where('communityId', 'in', favIds).get().catch(() => null),
      db.collection('events').where('communityId', 'in', favIds).get().catch(() => null),
      db.collection('news').where('communityId', 'in', favIds).get().catch(() => null),
      db.collection('businesses').where('primaryCommunityId', 'in', favIds).get().catch(() => null),
      db.collection('jobs').where('communityId', 'in', favIds).get().catch(() => null),
    ]);

    const commById = new Map<string, Record<string, any>>();
    commSnap.docs.forEach((d) => {
      commById.set(d.id, d.data() || {});
    });

    const alertsByComm = new Map<string, FavouriteCommunityAlertSnippet[]>();
    annSnap?.docs.forEach((d) => {
      const data = d.data() || {};
      const cid = String(data.communityId || '');
      if (!cid || data.status !== 'Live') return;
      if (data.type !== 'Emergency' && data.type !== 'Urgent') return;
      const list = alertsByComm.get(cid) || [];
      list.push({
        id: d.id,
        title: String(data.title || `${data.type} Notice`),
        type: data.type,
        message: String(data.content || data.message || '').replace(/<[^>]*>/g, '').slice(0, 140),
      });
      alertsByComm.set(cid, list);
    });

    const nowMs = Date.now();
    const startOfTodayMs = new Date().setHours(0, 0, 0, 0);

    const eventsByComm = new Map<
      string,
      Array<{ id: string; title: string; startMs: number; iso: string }>
    >();
    eventsSnap?.docs.forEach((d) => {
      const data = d.data() || {};
      const cid = String(data.communityId || '');
      if (!cid) return;
      if (data.status && !['Live', 'Upcoming', 'approved'].includes(String(data.status))) return;
      const startD = toDateSafe(data.startDate);
      const endD = toDateSafe(data.endDate) || startD;
      if (!startD) return;
      if ((endD?.getTime() || startD.getTime()) < startOfTodayMs) return;
      const list = eventsByComm.get(cid) || [];
      list.push({
        id: d.id,
        title: String(data.title || 'Community Event'),
        startMs: startD.getTime(),
        iso: startD.toISOString(),
      });
      eventsByComm.set(cid, list);
    });

    const newsByComm = new Map<
      string,
      Array<{ id: string; title: string; dateMs: number; iso: string }>
    >();
    newsSnap?.docs.forEach((d) => {
      const data = d.data() || {};
      const cid = String(data.communityId || '');
      if (!cid) return;
      if (data.status && !['Published', 'Live', 'approved'].includes(String(data.status))) return;
      const dt = toDateSafe(data.date || data.createdAt) || new Date(0);
      const list = newsByComm.get(cid) || [];
      list.push({
        id: d.id,
        title: String(data.title || 'Community Update'),
        dateMs: dt.getTime(),
        iso: dt.toISOString(),
      });
      newsByComm.set(cid, list);
    });

    const bizCountByComm = new Map<string, number>();
    bizSnap?.docs.forEach((d) => {
      const data = d.data() || {};
      const cid = String(data.primaryCommunityId || '');
      if (!cid || data.accountType === 'enterprise') return;
      const st = String(data.status || '');
      const isVisible =
        Boolean(data.isUnclaimed) ||
        Boolean(data.isFreeListing) ||
        st === 'Subscribed' ||
        st === 'Approved';
      if (!isVisible) return;
      bizCountByComm.set(cid, (bizCountByComm.get(cid) || 0) + 1);
    });

    const jobCountByComm = new Map<string, number>();
    jobsSnap?.docs.forEach((d) => {
      const data = d.data() || {};
      const cid = String(data.communityId || '');
      if (!cid) return;
      const exp = toDateSafe(data.expiresAt);
      if (exp && exp.getTime() < nowMs) return;
      jobCountByComm.set(cid, (jobCountByComm.get(cid) || 0) + 1);
    });

    // Preserve user's saved favourite ordering
    const items: FavouriteCommunityPulseItem[] = [];
    for (const cid of favIds) {
      const cData = commById.get(cid);
      if (!cData) continue;

      const commEvents = (eventsByComm.get(cid) || []).sort((a, b) => a.startMs - b.startMs);
      const commNews = (newsByComm.get(cid) || []).sort((a, b) => b.dateMs - a.dateMs);
      const alerts = (alertsByComm.get(cid) || []).sort((a, b) =>
        a.type === 'Emergency' && b.type !== 'Emergency' ? -1 : 1
      );

      items.push({
        id: cid,
        name: String(cData.name || 'Community Hub'),
        region: String(cData.region || cData.county || ''),
        state: String(cData.state || cData.country || 'UK'),
        settlementType: cData.settlementType ? String(cData.settlementType) : undefined,
        communityNetworkName: cData.communityNetworkId
          ? String(cData.communityNetworkName || 'Collective Group')
          : null,
        status: String(cData.status || 'active'),
        isHomeCommunity: cid === homeCommId,
        lastVisitedIso: lastVisitedMap[cid] || null,
        activeAlerts: alerts,
        nextEvent: commEvents[0]
          ? { id: commEvents[0].id, title: commEvents[0].title, dateIso: commEvents[0].iso }
          : null,
        latestNews: commNews[0]
          ? { id: commNews[0].id, title: commNews[0].title, dateIso: commNews[0].iso }
          : null,
        counts: {
          businesses: bizCountByComm.get(cid) || 0,
          events: commEvents.length,
          jobs: jobCountByComm.get(cid) || 0,
        },
      });
    }

    return {
      success: true,
      maxFavourites: MAX_FAVOURITE_COMMUNITIES,
      totalSaved: favIds.length,
      items,
    };
  } catch (error: any) {
    console.error('Error loading favourite communities pulse:', error);
    return {
      success: false,
      maxFavourites: MAX_FAVOURITE_COMMUNITIES,
      totalSaved: 0,
      items: [],
      error: error?.message || 'Could not load favourite communities.',
    };
  }
}
