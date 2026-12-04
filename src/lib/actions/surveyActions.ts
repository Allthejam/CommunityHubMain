'use server';

import { initializeAdminApp } from '@/firebase/admin-app';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import {
  type CommunitySurvey,
  type PosterAccentTheme,
  type SurveyCategory,
  type SurveyQuestion,
  getLondonTodayIso,
  getSurveyLifecycleStatus,
} from '@/lib/types/surveys';

const MAX_SURVEY_DAYS = 180;

async function getUserAccessContext(
  firestore: FirebaseFirestore.Firestore,
  uid: string,
  communityId?: string,
  regionalNetworkId?: string
): Promise<{
  exists: boolean;
  displayName: string;
  isSiteAdmin: boolean;
  isCommunityLeader: boolean;
  isRegionalAdmin: boolean;
}> {
  if (!uid) {
    return {
      exists: false,
      displayName: 'Community Member',
      isSiteAdmin: false,
      isCommunityLeader: false,
      isRegionalAdmin: false,
    };
  }
  const userDoc = await firestore.collection('users').doc(uid).get();
  if (!userDoc.exists) {
    return {
      exists: false,
      displayName: 'Community Member',
      isSiteAdmin: false,
      isCommunityLeader: false,
      isRegionalAdmin: false,
    };
  }
  const u = userDoc.data() || {};
  const displayName =
    u.name || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email || 'Community Member';
  const accountType = String(u.accountType || '').toLowerCase();
  const role = String(u.role || '').toLowerCase();
  const siteAdminRoles = ['admin', 'administrator', 'superadmin', 'owner'];
  const allowedLeaderRoles = [
    'president',
    'leader',
    'vice-president',
    'admin',
    'administrator',
    'owner',
    'moderator',
  ];

  const isSiteAdmin =
    siteAdminRoles.includes(accountType) ||
    siteAdminRoles.includes(role) ||
    u.isAdmin === true ||
    u.isStaff === true;

  let isCommunityLeader = isSiteAdmin;
  if (!isCommunityLeader && communityId) {
    const commRole = String(u.communityRoles?.[communityId]?.role || '').toLowerCase();
    const isThisCommunityLeader =
      allowedLeaderRoles.includes(commRole) ||
      u.communityRoles?.[communityId]?.permissions?.hasBackOfficeAccess === true;
    const isLegacyPrimaryLeader =
      !u.communityRoles &&
      (u.primaryCommunityId === communityId || u.communityId === communityId) &&
      (allowedLeaderRoles.includes(accountType) ||
        allowedLeaderRoles.includes(role) ||
        u.permissions?.hasBackOfficeAccess === true);
    isCommunityLeader = isThisCommunityLeader || isLegacyPrimaryLeader;
  }

  let isRegionalAdmin = isSiteAdmin;
  if (!isRegionalAdmin) {
    const hasRegionalFlag =
      accountType === 'regional' || u.permissions?.isRegionalNetwork === true;
    if (hasRegionalFlag) {
      if (!regionalNetworkId) {
        isRegionalAdmin = true;
      } else {
        const netDoc = await firestore.collection('regional_networks').doc(regionalNetworkId).get();
        const netData = netDoc.data() || {};
        const matchesOwner =
          netData.adminUid === uid ||
          netData.ownerId === uid ||
          (Array.isArray(netData.adminUids) && netData.adminUids.includes(uid)) ||
          u.regionalNetworkId === regionalNetworkId;
        isRegionalAdmin = matchesOwner || hasRegionalFlag;
      }
    }
  }

  return { exists: true, displayName, isSiteAdmin, isCommunityLeader, isRegionalAdmin };
}

function serializeSurvey(id: string, data: Record<string, any>): CommunitySurvey {
  return {
    id,
    scope: data.scope === 'regional' ? 'regional' : 'community',
    communityId: data.communityId || undefined,
    communityName: data.communityName || undefined,
    regionalNetworkId: data.regionalNetworkId || undefined,
    regionalNetworkName: data.regionalNetworkName || undefined,
    targetCommunityIds: Array.isArray(data.targetCommunityIds) ? data.targetCommunityIds : [],
    mode: data.mode === 'native' ? 'native' : 'external',
    title: String(data.title || ''),
    subtitle: data.subtitle || '',
    category: (data.category || 'General Community') as SurveyCategory,
    description: String(data.description || ''),
    keyPoints: Array.isArray(data.keyPoints) ? data.keyPoints : [],
    audience: String(data.audience || 'Open to all local residents'),
    organiserName: String(data.organiserName || ''),
    organiserContact: data.organiserContact || '',
    estimatedMinutes: String(data.estimatedMinutes || '3–5 minutes'),
    isAnonymous: data.isAnonymous !== false,
    externalUrl: data.externalUrl || '',
    questions: Array.isArray(data.questions) ? data.questions : [],
    startDate: String(data.startDate || ''),
    endDate: String(data.endDate || ''),
    posterImageUrl: data.posterImageUrl || '',
    posterFileName: data.posterFileName || '',
    coverImageUrl: data.coverImageUrl || '',
    posterAccentColor: (data.posterAccentColor || 'teal') as PosterAccentTheme,
    approvalStatus:
      data.approvalStatus === 'approved' || data.approvalStatus === 'declined'
        ? data.approvalStatus
        : 'pending',
    declineReason: data.declineReason || '',
    submittedByUid: String(data.submittedByUid || ''),
    submittedByName: String(data.submittedByName || 'Community Member'),
    submittedByRole:
      data.submittedByRole === 'leader' || data.submittedByRole === 'regional'
        ? data.submittedByRole
        : 'member',
    approvedByUid: data.approvedByUid || undefined,
    approvedByName: data.approvedByName || undefined,
    approvedAt: data.approvedAt || undefined,
    clicksCount: Number(data.clicksCount || 0),
    responsesCount: Number(data.responsesCount || 0),
    posterDownloadsCount: Number(data.posterDownloadsCount || 0),
    respondedUids: Array.isArray(data.respondedUids) ? data.respondedUids : [],
    createdAt: data.createdAt || '',
    updatedAt: data.updatedAt || '',
  };
}

export async function listPublicSurveysAction(params: {
  communityId?: string;
  viewerUid?: string;
}): Promise<{ success: boolean; surveys: CommunitySurvey[]; error?: string }> {
  try {
    const isDemo =
      params.communityId === '9ayHMyZf4SRw2gof1AM9' || params.communityId === 'c_showhome';
    const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);

    const queries: Promise<FirebaseFirestore.QuerySnapshot>[] = [];
    if (params.communityId) {
      queries.push(
        firestore.collection('surveys').where('communityId', '==', params.communityId).get(),
        firestore
          .collection('surveys')
          .where('targetCommunityIds', 'array-contains', params.communityId)
          .get()
      );
    } else {
      queries.push(
        firestore.collection('surveys').where('approvalStatus', '==', 'approved').limit(50).get()
      );
    }

    if (params.viewerUid) {
      queries.push(
        firestore.collection('surveys').where('submittedByUid', '==', params.viewerUid).get()
      );
    }

    const snapshots = await Promise.all(queries);
    const byId = new Map<string, CommunitySurvey>();

    snapshots.forEach((snap) => {
      snap.forEach((docSnap) => {
        const s = serializeSurvey(docSnap.id, docSnap.data() || {});
        const isVisible =
          s.approvalStatus === 'approved' ||
          (Boolean(params.viewerUid) && s.submittedByUid === params.viewerUid);
        if (isVisible) {
          byId.set(docSnap.id, s);
        }
      });
    });

    const surveys = Array.from(byId.values()).sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    return { success: true, surveys };
  } catch (error: any) {
    console.error('listPublicSurveysAction error:', error);
    return { success: false, surveys: [], error: error?.message || 'Failed to load surveys.' };
  }
}

export async function listLeaderSurveysAction(params: {
  communityId: string;
  uid: string;
}): Promise<{ success: boolean; surveys: CommunitySurvey[]; error?: string }> {
  try {
    const isDemo =
      params.communityId === '9ayHMyZf4SRw2gof1AM9' || params.communityId === 'c_showhome';
    const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);
    const access = await getUserAccessContext(firestore, params.uid, params.communityId);
    if (!access.isCommunityLeader) {
      return { success: false, surveys: [], error: 'Leader permission required.' };
    }

    const [localSnap, regionalSnap] = await Promise.all([
      firestore.collection('surveys').where('communityId', '==', params.communityId).get(),
      firestore
        .collection('surveys')
        .where('targetCommunityIds', 'array-contains', params.communityId)
        .get(),
    ]);

    const byId = new Map<string, CommunitySurvey>();
    [localSnap, regionalSnap].forEach((snap) => {
      snap.forEach((docSnap) => {
        byId.set(docSnap.id, serializeSurvey(docSnap.id, docSnap.data() || {}));
      });
    });

    const surveys = Array.from(byId.values()).sort((a, b) => {
      if (a.approvalStatus === 'pending' && b.approvalStatus !== 'pending') return -1;
      if (b.approvalStatus === 'pending' && a.approvalStatus !== 'pending') return 1;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

    return { success: true, surveys };
  } catch (error: any) {
    console.error('listLeaderSurveysAction error:', error);
    return { success: false, surveys: [], error: error?.message || 'Failed to load leader surveys.' };
  }
}

export async function listRegionalSurveysAction(params: {
  regionalNetworkId: string;
  uid: string;
}): Promise<{ success: boolean; surveys: CommunitySurvey[]; error?: string }> {
  try {
    const { firestore } = initializeAdminApp();
    const access = await getUserAccessContext(
      firestore,
      params.uid,
      undefined,
      params.regionalNetworkId
    );
    if (!access.isRegionalAdmin) {
      return { success: false, surveys: [], error: 'Regional authority permission required.' };
    }

    const snap = await firestore
      .collection('surveys')
      .where('regionalNetworkId', '==', params.regionalNetworkId)
      .get();

    const surveys = snap.docs
      .map((d) => serializeSurvey(d.id, d.data() || {}))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    return { success: true, surveys };
  } catch (error: any) {
    console.error('listRegionalSurveysAction error:', error);
    return { success: false, surveys: [], error: error?.message || 'Failed to load regional surveys.' };
  }
}

export interface CreateSurveyInput {
  uid: string;
  scope: 'community' | 'regional';
  communityId?: string;
  communityName?: string;
  regionalNetworkId?: string;
  regionalNetworkName?: string;
  targetCommunityIds?: string[];
  mode: 'external' | 'native';
  title: string;
  subtitle?: string;
  category: SurveyCategory;
  description: string;
  keyPoints?: string[];
  audience?: string;
  organiserName: string;
  organiserContact?: string;
  estimatedMinutes?: string;
  isAnonymous?: boolean;
  externalUrl?: string;
  questions?: SurveyQuestion[];
  startDate: string;
  endDate: string;
  posterImageUrl?: string;
  posterFileName?: string;
  coverImageUrl?: string;
  posterAccentColor?: PosterAccentTheme;
}

export async function createSurveyAction(
  input: CreateSurveyInput
): Promise<{ success: boolean; surveyId?: string; approvalStatus?: 'pending' | 'approved'; error?: string }> {
  try {
    if (!input.uid) return { success: false, error: 'You must be signed in to create a survey.' };
    const title = input.title?.trim();
    const description = input.description?.trim();
    const organiserName = input.organiserName?.trim();
    const startDate = input.startDate?.trim();
    const endDate = input.endDate?.trim();

    if (!title || !description || !organiserName) {
      return { success: false, error: 'Title, description, and organiser name are required.' };
    }
    if (!startDate || !endDate) {
      return { success: false, error: 'Both a start date and an end date are required.' };
    }
    const startMs = Date.parse(`${startDate}T00:00:00Z`);
    const endMs = Date.parse(`${endDate}T00:00:00Z`);
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      return { success: false, error: 'Invalid start or end date.' };
    }
    if (endMs < startMs) {
      return { success: false, error: 'End date must be on or after the start date.' };
    }
    const durationDays = Math.round((endMs - startMs) / (24 * 60 * 60 * 1000));
    if (durationDays > MAX_SURVEY_DAYS) {
      return {
        success: false,
        error: `Surveys cannot run indefinitely (maximum duration is ${MAX_SURVEY_DAYS} days).`,
      };
    }

    if (input.mode === 'external') {
      const url = (input.externalUrl || '').trim();
      if (!url || !/^https?:\/\//i.test(url)) {
        return { success: false, error: 'Please enter a valid survey URL starting with http:// or https://.' };
      }
    } else {
      const validQuestions = (input.questions || []).filter((q) => q.prompt?.trim());
      if (validQuestions.length === 0) {
        return { success: false, error: 'Add at least one question for a built-in interactive survey.' };
      }
    }

    const isDemo =
      input.communityId === '9ayHMyZf4SRw2gof1AM9' || input.communityId === 'c_showhome';
    const { firestore } = initializeAdminApp(isDemo ? 'comfeed' : undefined);

    const access = await getUserAccessContext(
      firestore,
      input.uid,
      input.communityId,
      input.regionalNetworkId
    );
    if (!access.exists) {
      return { success: false, error: 'User profile not found.' };
    }

    if (input.scope === 'regional' && !access.isRegionalAdmin) {
      return { success: false, error: 'Only regional network administrators can publish regional surveys.' };
    }

    if (input.scope === 'community' && !input.communityId) {
      return { success: false, error: 'Community ID is required.' };
    }

    // Resolve community name or regional target communities if not provided
    let communityName = input.communityName || '';
    if (input.scope === 'community' && input.communityId && !communityName) {
      const cDoc = await firestore.collection('communities').doc(input.communityId).get();
      communityName = cDoc.data()?.name || 'Your Community';
    }

    let regionalNetworkName = input.regionalNetworkName || '';
    let targetCommunityIds = Array.isArray(input.targetCommunityIds) ? input.targetCommunityIds : [];
    if (input.scope === 'regional' && input.regionalNetworkId) {
      const netDoc = await firestore
        .collection('regional_networks')
        .doc(input.regionalNetworkId)
        .get();
      const netData = netDoc.data() || {};
      if (!regionalNetworkName) regionalNetworkName = netData.name || 'Regional Network';
      if (targetCommunityIds.length === 0 && Array.isArray(netData.communityIds)) {
        targetCommunityIds = netData.communityIds;
      }
    }

    const canAutoApprove =
      (input.scope === 'community' && access.isCommunityLeader) ||
      (input.scope === 'regional' && access.isRegionalAdmin);

    const approvalStatus: 'pending' | 'approved' = canAutoApprove ? 'approved' : 'pending';
    const submittedByRole: 'member' | 'leader' | 'regional' =
      input.scope === 'regional' && access.isRegionalAdmin
        ? 'regional'
        : access.isCommunityLeader
          ? 'leader'
          : 'member';

    const nowIso = new Date().toISOString();
    const cleanedKeyPoints = (input.keyPoints || [])
      .map((p) => p.trim())
      .filter(Boolean)
      .slice(0, 10);

    const cleanedQuestions =
      input.mode === 'native'
        ? (input.questions || [])
            .filter((q) => q.prompt?.trim())
            .map((q, idx) => ({
              id: q.id || `q_${idx + 1}`,
              prompt: q.prompt.trim(),
              type: q.type || 'single_choice',
              required: q.required !== false,
              options:
                q.type === 'single_choice' || q.type === 'multi_choice'
                  ? (q.options || []).map((o) => o.trim()).filter(Boolean)
                  : [],
            }))
        : [];

    const docData = {
      scope: input.scope,
      communityId: input.scope === 'community' ? input.communityId || '' : '',
      communityName: input.scope === 'community' ? communityName : '',
      regionalNetworkId: input.scope === 'regional' ? input.regionalNetworkId || '' : '',
      regionalNetworkName: input.scope === 'regional' ? regionalNetworkName : '',
      targetCommunityIds: input.scope === 'regional' ? targetCommunityIds : [],
      mode: input.mode,
      title,
      subtitle: (input.subtitle || '').trim(),
      category: input.category || 'General Community',
      description,
      keyPoints: cleanedKeyPoints,
      audience: (input.audience || 'Open to all local residents').trim(),
      organiserName,
      organiserContact: (input.organiserContact || '').trim(),
      estimatedMinutes: (input.estimatedMinutes || '3–5 minutes').trim(),
      isAnonymous: input.isAnonymous !== false,
      externalUrl: input.mode === 'external' ? (input.externalUrl || '').trim() : '',
      questions: cleanedQuestions,
      startDate,
      endDate,
      posterImageUrl: input.posterImageUrl || '',
      posterFileName: input.posterFileName || '',
      coverImageUrl: input.coverImageUrl || '',
      posterAccentColor: input.posterAccentColor || 'teal',
      approvalStatus,
      declineReason: '',
      submittedByUid: input.uid,
      submittedByName: access.displayName,
      submittedByRole,
      approvedByUid: canAutoApprove ? input.uid : '',
      approvedByName: canAutoApprove ? access.displayName : '',
      approvedAt: canAutoApprove ? nowIso : '',
      clicksCount: 0,
      responsesCount: 0,
      posterDownloadsCount: 0,
      respondedUids: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const ref = await firestore.collection('surveys').add(docData);

    // If pending member submission, notify community leaders in-app
    if (approvalStatus === 'pending' && input.communityId) {
      try {
        const commDoc = await firestore.collection('communities').doc(input.communityId).get();
        const commData = commDoc.data() || {};
        const leaderIds = new Set<string>();
        if (commData.leaderId) leaderIds.add(commData.leaderId);
        if (commData.ownerId) leaderIds.add(commData.ownerId);
        if (Array.isArray(commData.leaders)) {
          commData.leaders.forEach((l: any) => {
            if (typeof l === 'string') leaderIds.add(l);
            else if (l?.uid) leaderIds.add(l.uid);
          });
        }
        const ts = Timestamp.now();
        await Promise.all(
          Array.from(leaderIds).map((leaderUid) =>
            firestore.collection('notifications').add({
              type: 'Survey Submission',
              subject: `New survey awaiting approval: "${title}"`,
              from: access.displayName,
              date: ts,
              status: 'new',
              recipientId: leaderUid,
              relatedId: ref.id,
              actionUrl: '/leader/surveys',
              details: {
                surveyId: ref.id,
                communityId: input.communityId,
                organiserName,
                startDate,
                endDate,
                message: `${access.displayName} submitted a survey ("${title}") running ${startDate} to ${endDate}. Review and approve it in Leader Surveys.`,
              },
            })
          )
        );
      } catch (notifyErr) {
        console.warn('Could not notify leaders about pending survey:', notifyErr);
      }
    }

    return { success: true, surveyId: ref.id, approvalStatus };
  } catch (error: any) {
    console.error('createSurveyAction error:', error);
    return { success: false, error: error?.message || 'Failed to create survey.' };
  }
}

export async function reviewSurveyAction(params: {
  surveyId: string;
  uid: string;
  decision: 'approved' | 'declined';
  declineReason?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    if (!params.surveyId || !params.uid) {
      return { success: false, error: 'Missing survey or user ID.' };
    }
    const { firestore } = initializeAdminApp();
    const ref = firestore.collection('surveys').doc(params.surveyId);
    const snap = await ref.get();
    if (!snap.exists) return { success: false, error: 'Survey not found.' };

    const data = snap.data() || {};
    const access = await getUserAccessContext(
      firestore,
      params.uid,
      data.communityId,
      data.regionalNetworkId
    );
    const allowed =
      (data.scope === 'regional' && access.isRegionalAdmin) ||
      (data.scope !== 'regional' && access.isCommunityLeader);
    if (!allowed) {
      return { success: false, error: 'Leader or regional admin permission required.' };
    }

    const nowIso = new Date().toISOString();
    await ref.update({
      approvalStatus: params.decision,
      declineReason: params.decision === 'declined' ? (params.declineReason || '').trim() : '',
      approvedByUid: params.uid,
      approvedByName: access.displayName,
      approvedAt: nowIso,
      updatedAt: nowIso,
    });

    if (data.submittedByUid && data.submittedByUid !== params.uid) {
      await firestore
        .collection('notifications')
        .add({
          type: 'Survey Review',
          subject:
            params.decision === 'approved'
              ? `Your survey "${data.title}" has been approved!`
              : `Your survey "${data.title}" was declined`,
          from: access.displayName,
          date: Timestamp.now(),
          status: 'new',
          recipientId: data.submittedByUid,
          relatedId: params.surveyId,
          actionUrl: `/surveys?id=${params.surveyId}`,
          details: {
            surveyId: params.surveyId,
            decision: params.decision,
            declineReason: params.declineReason || '',
            message:
              params.decision === 'approved'
                ? `Your survey "${data.title}" is approved and scheduled to run from ${data.startDate} to ${data.endDate}.`
                : `Your survey "${data.title}" was declined.${params.declineReason ? ` Reason: ${params.declineReason}` : ''}`,
          },
        })
        .catch(() => {});
    }

    return { success: true };
  } catch (error: any) {
    console.error('reviewSurveyAction error:', error);
    return { success: false, error: error?.message || 'Failed to update survey status.' };
  }
}

export async function deleteSurveyAction(params: {
  surveyId: string;
  uid: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    if (!params.surveyId || !params.uid) {
      return { success: false, error: 'Missing survey or user ID.' };
    }
    const { firestore } = initializeAdminApp();
    const ref = firestore.collection('surveys').doc(params.surveyId);
    const snap = await ref.get();
    if (!snap.exists) return { success: false, error: 'Survey not found.' };

    const data = snap.data() || {};
    const access = await getUserAccessContext(
      firestore,
      params.uid,
      data.communityId,
      data.regionalNetworkId
    );
    const isOwnerWhilePending =
      data.submittedByUid === params.uid && data.approvalStatus === 'pending';
    const isAdmin =
      (data.scope === 'regional' && access.isRegionalAdmin) ||
      (data.scope !== 'regional' && access.isCommunityLeader);

    if (!isOwnerWhilePending && !isAdmin) {
      return { success: false, error: 'You do not have permission to delete this survey.' };
    }

    await ref.delete();
    return { success: true };
  } catch (error: any) {
    console.error('deleteSurveyAction error:', error);
    return { success: false, error: error?.message || 'Failed to delete survey.' };
  }
}

export async function recordSurveyMetricAction(params: {
  surveyId: string;
  metric: 'click' | 'poster_download';
}): Promise<{ success: boolean }> {
  try {
    if (!params.surveyId) return { success: false };
    const { firestore } = initializeAdminApp();
    const field = params.metric === 'poster_download' ? 'posterDownloadsCount' : 'clicksCount';
    await firestore
      .collection('surveys')
      .doc(params.surveyId)
      .update({
        [field]: FieldValue.increment(1),
      });
    return { success: true };
  } catch {
    return { success: false };
  }
}

export async function submitNativeSurveyResponseAction(params: {
  surveyId: string;
  uid?: string;
  answers: Record<string, string | string[] | number>;
}): Promise<{ success: boolean; error?: string }> {
  try {
    if (!params.surveyId) return { success: false, error: 'Survey ID is required.' };
    const { firestore } = initializeAdminApp();
    const ref = firestore.collection('surveys').doc(params.surveyId);
    const snap = await ref.get();
    if (!snap.exists) return { success: false, error: 'Survey not found.' };

    const survey = serializeSurvey(snap.id, snap.data() || {});
    if (survey.mode !== 'native') {
      return { success: false, error: 'This survey uses an external link.' };
    }
    const status = getSurveyLifecycleStatus(survey, getLondonTodayIso());
    if (status !== 'live') {
      return {
        success: false,
        error: status === 'closed' ? 'This survey has now closed.' : 'This survey is not currently open.',
      };
    }

    if (params.uid && survey.respondedUids?.includes(params.uid)) {
      return { success: false, error: 'You have already completed this survey.' };
    }

    // Validate required questions
    for (const q of survey.questions || []) {
      if (!q.required) continue;
      const val = params.answers?.[q.id];
      const empty =
        val === undefined ||
        val === null ||
        val === '' ||
        (Array.isArray(val) && val.length === 0);
      if (empty) {
        return { success: false, error: `Please answer: "${q.prompt}"` };
      }
    }

    await Promise.all([
      ref.collection('responses').add({
        answers: params.answers || {},
        submittedByUid: survey.isAnonymous ? null : params.uid || null,
        submittedAt: new Date().toISOString(),
      }),
      ref.update({
        responsesCount: FieldValue.increment(1),
        ...(params.uid ? { respondedUids: FieldValue.arrayUnion(params.uid) } : {}),
        updatedAt: new Date().toISOString(),
      }),
    ]);

    return { success: true };
  } catch (error: any) {
    console.error('submitNativeSurveyResponseAction error:', error);
    return { success: false, error: error?.message || 'Failed to submit survey response.' };
  }
}

export async function getSurveyResponsesAction(params: {
  surveyId: string;
  uid: string;
}): Promise<{
  success: boolean;
  responses: Array<{ id: string; submittedAt: string; answers: Record<string, any> }>;
  error?: string;
}> {
  try {
    const { firestore } = initializeAdminApp();
    const ref = firestore.collection('surveys').doc(params.surveyId);
    const snap = await ref.get();
    if (!snap.exists) return { success: false, responses: [], error: 'Survey not found.' };

    const data = snap.data() || {};
    const access = await getUserAccessContext(
      firestore,
      params.uid,
      data.communityId,
      data.regionalNetworkId
    );
    const allowed =
      (data.scope === 'regional' && access.isRegionalAdmin) ||
      (data.scope !== 'regional' && access.isCommunityLeader);
    if (!allowed) {
      return { success: false, responses: [], error: 'Permission required to view responses.' };
    }

    const resSnap = await ref.collection('responses').orderBy('submittedAt', 'desc').get();
    const responses = resSnap.docs.map((d) => ({
      id: d.id,
      submittedAt: d.data().submittedAt || '',
      answers: d.data().answers || {},
    }));
    return { success: true, responses };
  } catch (error: any) {
    console.error('getSurveyResponsesAction error:', error);
    return { success: false, responses: [], error: error?.message || 'Failed to load responses.' };
  }
}
