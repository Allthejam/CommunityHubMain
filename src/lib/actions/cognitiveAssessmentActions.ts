'use server';

import { initializeAdminApp } from '@/firebase/admin-app';
import { FieldValue } from 'firebase-admin/firestore';

export type SavedCognitiveCertificate = {
  certId: string;
  userId: string;
  userName: string;
  communityId: string;
  communityName: string;
  isPrivate: boolean;
  scaledScore: number;
  percentile: number;
  ukPercentile: number;
  band: string;
  totalCorrect: number;
  accuracyPct: number;
  totalTimeSec: number;
  pillars: {
    fluidReasoning: number;
    visualProcessing: number;
    workingMemory: number;
  };
  thinkerName: string;
  thinkerInitials: string;
  countedTowardTownAverage: boolean;
  dateStr: string;
  createdAt: string;
};

export type CommunityCognitiveStandingRow = {
  communityId: string;
  communityName: string;
  count: number;
  avgScore: number;
  unlocked: boolean;
  isUserTown: boolean;
  isCollectivePeer: boolean;
};

const OFFICIAL_COOLDOWN_MS = 90 * 24 * 60 * 60 * 1000; // 90 days between town-average contributions
const UNLOCK_THRESHOLD = 15;

export async function saveCognitiveAssessmentResultAction(input: {
  userId: string;
  userName: string;
  communityId: string;
  communityName: string;
  isPrivate: boolean;
  scaledScore: number;
  percentile: number;
  ukPercentile: number;
  band: string;
  totalCorrect: number;
  accuracyPct: number;
  totalTimeSec: number;
  pillars: {
    fluidReasoning: number;
    visualProcessing: number;
    workingMemory: number;
  };
  thinkerName: string;
  thinkerInitials: string;
  isDemoSimulation?: boolean;
}): Promise<{
  success: boolean;
  certificate?: SavedCognitiveCertificate;
  countedTowardTownAverage?: boolean;
  error?: string;
}> {
  try {
    const { firestore: db } = initializeAdminApp();

    const cleanScore = Math.max(75, Math.min(145, Math.round(Number(input.scaledScore) || 100)));
    const cleanCorrect = Math.max(0, Math.min(36, Math.round(Number(input.totalCorrect) || 0)));
    const randA = Math.floor(1000 + Math.random() * 9000);
    const randB = Math.floor(1000 + Math.random() * 9000);
    const certId = `MCH-${randA}-${randB}`;
    const now = new Date();
    const nowIso = now.toISOString();
    const dateStr = now.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    const cleanCommunityId = (input.communityId || '').trim() || 'general';
    let cleanCommunityName = (input.communityName || '').trim() || 'Local Community';

    // Look up authoritative community name if real communityId
    if (cleanCommunityId !== 'general') {
      const commSnap = await db.collection('communities').doc(cleanCommunityId).get();
      if (commSnap.exists) {
        const cData = commSnap.data();
        if (cData?.name) {
          cleanCommunityName = String(cData.name);
        }
      }
    }

    let countedTowardTownAverage = false;

    // Only real logged-in users taking a non-demo-auto-finished test count toward official town averages
    const isEligibleForTownStats =
      Boolean(input.userId) &&
      !input.userId.startsWith('demo-') &&
      cleanCommunityId !== 'general' &&
      !input.isDemoSimulation;

    if (isEligibleForTownStats) {
      const userRef = db.collection('users').doc(input.userId);
      const statsRef = db.collection('cognitive_community_stats').doc(cleanCommunityId);

      await db.runTransaction(async (tx) => {
        const [userSnap, statsSnap] = await Promise.all([tx.get(userRef), tx.get(statsRef)]);
        const userData = userSnap.exists ? userSnap.data() : null;
        const lastBenchmarkRaw = userData?.lastOfficialCognitiveBenchmarkAt;
        const lastMs = lastBenchmarkRaw ? new Date(String(lastBenchmarkRaw)).getTime() : 0;

        if (!lastMs || isNaN(lastMs) || now.getTime() - lastMs >= OFFICIAL_COOLDOWN_MS) {
          countedTowardTownAverage = true;
          const prevCount = Number(statsSnap.data()?.count || 0);
          const prevTotal = Number(statsSnap.data()?.totalScore || 0);
          const nextCount = prevCount + 1;
          const nextTotal = prevTotal + cleanScore;
          const nextAvg = Number((nextTotal / nextCount).toFixed(1));

          tx.set(
            statsRef,
            {
              communityId: cleanCommunityId,
              communityName: cleanCommunityName,
              count: nextCount,
              totalScore: nextTotal,
              avgScore: nextAvg,
              stage1Total: FieldValue.increment(input.pillars.fluidReasoning),
              stage2Total: FieldValue.increment(input.pillars.visualProcessing),
              stage3Total: FieldValue.increment(input.pillars.workingMemory),
              updatedAt: nowIso,
            },
            { merge: true }
          );

          if (userSnap.exists) {
            tx.update(userRef, {
              lastOfficialCognitiveBenchmarkAt: nowIso,
              latestCognitiveCertId: certId,
            });
          }
        } else if (userSnap.exists) {
          tx.update(userRef, {
            latestCognitiveCertId: certId,
          });
        }
      });
    }

    const certificate: SavedCognitiveCertificate = {
      certId,
      userId: input.userId || 'guest',
      userName: (input.userName || '').trim() || 'Community Member',
      communityId: cleanCommunityId,
      communityName: cleanCommunityName,
      isPrivate: Boolean(input.isPrivate),
      scaledScore: cleanScore,
      percentile: Math.max(1, Math.min(99, Math.round(Number(input.percentile) || 50))),
      ukPercentile: Math.max(1, Math.min(99, Math.round(Number(input.ukPercentile) || 50))),
      band: input.band || 'Average Range',
      totalCorrect: cleanCorrect,
      accuracyPct: Math.max(0, Math.min(100, Math.round(Number(input.accuracyPct) || 0))),
      totalTimeSec: Math.max(1, Math.round(Number(input.totalTimeSec) || 1)),
      pillars: {
        fluidReasoning: Math.max(0, Math.min(100, Math.round(Number(input.pillars.fluidReasoning) || 50))),
        visualProcessing: Math.max(0, Math.min(100, Math.round(Number(input.pillars.visualProcessing) || 50))),
        workingMemory: Math.max(0, Math.min(100, Math.round(Number(input.pillars.workingMemory) || 50))),
      },
      thinkerName: input.thinkerName || 'Alan Turing (1912–1954)',
      thinkerInitials: input.thinkerInitials || 'AT',
      countedTowardTownAverage,
      dateStr,
      createdAt: nowIso,
    };

    if (input.userId && !input.userId.startsWith('demo-') && input.userId !== 'guest') {
      await db.collection('cognitive_certificates').doc(certId).set(certificate);
    }

    return {
      success: true,
      certificate,
      countedTowardTownAverage,
    };
  } catch (error: any) {
    console.error('Error saving cognitive assessment result:', error);
    return {
      success: false,
      error: error?.message || 'Could not save certificate.',
    };
  }
}

export async function getCognitiveLeaderboardAction(params: {
  communityId?: string | null;
  communityName?: string | null;
}): Promise<{
  success: boolean;
  unlockThreshold: number;
  networkName: string | null;
  userTownRow: CommunityCognitiveStandingRow | null;
  collectiveRows: CommunityCognitiveStandingRow[];
  nationalRows: CommunityCognitiveStandingRow[];
}> {
  try {
    const { firestore: db } = initializeAdminApp();

    const cleanCommId = (params.communityId || '').trim();
    let cleanCommName = (params.communityName || '').trim() || 'Your Community';
    let networkName: string | null = null;
    const collectiveMemberMap = new Map<string, string>(); // id -> name

    if (cleanCommId) {
      const commSnap = await db.collection('communities').doc(cleanCommId).get();
      if (commSnap.exists) {
        const cData = commSnap.data();
        if (cData?.name) cleanCommName = String(cData.name);
        if (cData?.communityNetworkId && Array.isArray(cData?.communityNetworkMembers)) {
          networkName = cData.communityNetworkName ? String(cData.communityNetworkName) : null;
          for (const m of cData.communityNetworkMembers) {
            if (m?.id && m?.name) {
              collectiveMemberMap.set(String(m.id), String(m.name));
            }
          }
        }
      }
    }

    // Fetch all existing community cognitive stats documents
    const statsSnap = await db.collection('cognitive_community_stats').limit(200).get();
    const statsById = new Map<string, { communityId: string; communityName: string; count: number; avgScore: number }>();

    statsSnap.docs.forEach((d) => {
      const data = d.data();
      const cid = String(data.communityId || d.id);
      const count = Number(data.count || 0);
      const total = Number(data.totalScore || 0);
      const avgScore = count > 0 ? Number((total / count).toFixed(1)) : 0;
      statsById.set(cid, {
        communityId: cid,
        communityName: String(data.communityName || 'Community'),
        count,
        avgScore,
      });
    });

    const buildRow = (cid: string, fallbackName: string): CommunityCognitiveStandingRow => {
      const st = statsById.get(cid);
      const count = st?.count || 0;
      return {
        communityId: cid,
        communityName: st?.communityName || fallbackName,
        count,
        avgScore: st?.avgScore || 0,
        unlocked: count >= UNLOCK_THRESHOLD,
        isUserTown: Boolean(cleanCommId && cid === cleanCommId),
        isCollectivePeer: collectiveMemberMap.has(cid),
      };
    };

    const userTownRow = cleanCommId ? buildRow(cleanCommId, cleanCommName) : null;

    const sortStanding = (a: CommunityCognitiveStandingRow, b: CommunityCognitiveStandingRow) => {
      if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
      if (a.unlocked && b.unlocked && b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
      if (b.count !== a.count) return b.count - a.count;
      return a.communityName.localeCompare(b.communityName);
    };

    const collectiveRows: CommunityCognitiveStandingRow[] = [];
    if (collectiveMemberMap.size > 1) {
      collectiveMemberMap.forEach((mName, mId) => {
        collectiveRows.push(buildRow(mId, mName));
      });
      collectiveRows.sort(sortStanding);
    }

    const nationalMap = new Map<string, CommunityCognitiveStandingRow>();
    statsById.forEach((st, cid) => {
      if (st.count > 0) {
        nationalMap.set(cid, buildRow(cid, st.communityName));
      }
    });
    if (userTownRow) {
      nationalMap.set(userTownRow.communityId, userTownRow);
    }

    const nationalRows = Array.from(nationalMap.values()).sort(sortStanding).slice(0, 25);

    return {
      success: true,
      unlockThreshold: UNLOCK_THRESHOLD,
      networkName,
      userTownRow,
      collectiveRows,
      nationalRows,
    };
  } catch (error) {
    console.error('Error loading cognitive leaderboard:', error);
    return {
      success: false,
      unlockThreshold: UNLOCK_THRESHOLD,
      networkName: null,
      userTownRow: null,
      collectiveRows: [],
      nationalRows: [],
    };
  }
}

export async function getUserCognitiveCertificatesAction(params: {
  targetUserId: string;
  viewerUserId?: string | null;
}): Promise<{
  success: boolean;
  certificates: SavedCognitiveCertificate[];
}> {
  try {
    if (!params.targetUserId) {
      return { success: true, certificates: [] };
    }
    const { firestore: db } = initializeAdminApp();

    const snap = await db
      .collection('cognitive_certificates')
      .where('userId', '==', params.targetUserId)
      .get();

    const isOwner = Boolean(params.viewerUserId && params.viewerUserId === params.targetUserId);

    const list = snap.docs
      .map((d) => d.data() as SavedCognitiveCertificate)
      .filter((c) => (isOwner ? true : !c.isPrivate))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return {
      success: true,
      certificates: list,
    };
  } catch (error) {
    console.error('Error fetching user cognitive certificates:', error);
    return {
      success: false,
      certificates: [],
    };
  }
}

export async function toggleCognitiveCertificatePrivacyAction(params: {
  certId: string;
  userId: string;
  isPrivate: boolean;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const { firestore: db } = initializeAdminApp();
    const ref = db.collection('cognitive_certificates').doc(params.certId);
    const snap = await ref.get();
    if (!snap.exists) {
      return { success: false, error: 'Certificate not found.' };
    }
    if (snap.data()?.userId !== params.userId) {
      return { success: false, error: 'Permission denied.' };
    }
    await ref.update({ isPrivate: Boolean(params.isPrivate) });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Failed to update privacy.' };
  }
}

export async function deleteCognitiveCertificateAction(params: {
  certId: string;
  userId: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const { firestore: db } = initializeAdminApp();
    const ref = db.collection('cognitive_certificates').doc(params.certId);
    const snap = await ref.get();
    if (!snap.exists) {
      return { success: false, error: 'Certificate not found.' };
    }
    if (snap.data()?.userId !== params.userId) {
      return { success: false, error: 'Permission denied.' };
    }
    await ref.delete();
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Failed to delete certificate.' };
  }
}

export async function getCertificateForVerificationAction(certId: string): Promise<{
  success: boolean;
  certificate?: Omit<SavedCognitiveCertificate, 'userId'> & { displayRecipient: string };
}> {
  try {
    const cleanId = (certId || '').trim().toUpperCase();
    if (!cleanId) return { success: false };

    const { firestore: db } = initializeAdminApp();
    const snap = await db.collection('cognitive_certificates').doc(cleanId).get();
    if (!snap.exists) {
      return { success: false };
    }
    const data = snap.data() as SavedCognitiveCertificate;
    const { userId: _omit, ...publicFields } = data;
    return {
      success: true,
      certificate: {
        ...publicFields,
        displayRecipient: data.isPrivate ? 'Verified Community Member (Private)' : data.userName,
      },
    };
  } catch (error) {
    console.error('Error verifying cognitive certificate:', error);
    return { success: false };
  }
}
