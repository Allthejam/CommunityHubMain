'use server';

import { initializeAdminApp, DEFAULT_STORAGE_BUCKET } from '@/firebase/admin-app';
import { Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { uploadImageAction } from '@/lib/actions/storageActions';

type ActionResponse = {
  success: boolean;
  error?: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const UNOPENED_ARCHIVE_DAYS = 180; // 6 months unopened -> Auto-Archived
const OPENED_ARCHIVE_DAYS = 90; // 3 months after opened/resolved -> Auto-Archived
const ONE_YEAR_DELETE_DAYS = 365; // 1 year from creation -> Permanently deleted from DB & Storage
const ONE_YEAR_WARNING_DAYS = 335; // 30 days (~4 weeks) before 1-year permanent deletion -> Highlight & Warn

function toDateSafe(val: any): Date | null {
  if (!val) return null;
  if (typeof val?.toDate === 'function') {
    const d = val.toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }
  if (typeof val === 'object' && ('_seconds' in val || 'seconds' in val)) {
    const secs = val._seconds ?? val.seconds;
    const d = new Date(Number(secs) * 1000);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === 'string' || typeof val === 'number') {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function extractStorageObjectPath(imgUrl: string): string | null {
  if (!imgUrl || typeof imgUrl !== 'string') return null;
  const fbMatch = imgUrl.match(/firebasestorage\.googleapis\.com\/v0\/b\/[^/]+\/o\/([^?]+)/);
  if (fbMatch?.[1]) {
    return decodeURIComponent(fbMatch[1]);
  }
  const gcsMatch = imgUrl.match(/storage\.googleapis\.com\/[^/]+\/(.+)$/);
  if (gcsMatch?.[1]) {
    return decodeURIComponent(gcsMatch[1].split('?')[0]);
  }
  return null;
}

export async function updateReportStatusAction(params: {
  reportId: string;
  status: string;
  resolutionNotes?: string;
  resolvedBy?: string;
  acknowledgedBy?: string;
  archivedBy?: string;
  archiveMode?: 'manual' | 'auto';
  reportType: 'community' | 'platform';
}): Promise<ActionResponse> {
  const {
    reportId,
    status,
    resolutionNotes,
    resolvedBy,
    acknowledgedBy,
    archivedBy,
    archiveMode,
    reportType,
  } = params;

  if (!reportId || !status) {
    return { success: false, error: 'Report ID and status are required.' };
  }

  try {
    const { firestore } = initializeAdminApp();
    const collectionName = reportType === 'community' ? 'community_reports' : 'platform_reports';
    const reportRef = firestore.collection(collectionName).doc(reportId);

    const nowTs = Timestamp.now();
    const updateData: Record<string, any> = { status, updatedAt: nowTs };

    if (status === 'In Progress') {
      updateData.acknowledgedAt = nowTs;
      if (acknowledgedBy) {
        updateData.acknowledgedBy = acknowledgedBy;
      }
      const archiveFromOpened = new Date(Date.now() + OPENED_ARCHIVE_DAYS * DAY_MS);
      updateData.scheduledArchiveDate = Timestamp.fromDate(archiveFromOpened);
    }

    if (status === 'Resolved') {
      updateData.resolvedAt = nowTs;
      if (resolutionNotes) {
        updateData.resolutionNotes = resolutionNotes;
      }
      if (resolvedBy) {
        updateData.resolvedBy = resolvedBy;
      }
      const archiveFromResolved = new Date(Date.now() + OPENED_ARCHIVE_DAYS * DAY_MS);
      updateData.scheduledArchiveDate = Timestamp.fromDate(archiveFromResolved);
    }

    if (status === 'Archived') {
      updateData.archivedAt = nowTs;
      updateData.archivedBy = archivedBy || resolvedBy || acknowledgedBy || 'Community Leader';
      updateData.archiveMode = archiveMode || 'manual';
    }

    await reportRef.update(updateData);

    return { success: true };
  } catch (error: any) {
    console.error(`Error updating report ${reportId}:`, error);
    return { success: false, error: error.message || 'Failed to update report status.' };
  }
}

export async function runReportsHousekeepingAction(params?: {
  communityId?: string | null;
  includePlatform?: boolean;
}): Promise<{
  success: boolean;
  autoArchivedCount: number;
  deletedReportsCount: number;
  deletedImagesCount: number;
  warningsDispatchedCount: number;
  error?: string;
}> {
  const communityId = params?.communityId || null;
  const includePlatform = Boolean(params?.includePlatform);

  try {
    const { firestore, adminApp } = initializeAdminApp();
    const bucketName = process.env.GCLOUD_STORAGE_BUCKET || DEFAULT_STORAGE_BUCKET;
    const bucket = getStorage(adminApp).bucket(bucketName);

    const nowMs = Date.now();
    const nowTs = Timestamp.fromMillis(nowMs);

    let autoArchivedCount = 0;
    let deletedReportsCount = 0;
    let deletedImagesCount = 0;
    let warningsDispatchedCount = 0;

    const collectionsToScan: Array<'community_reports' | 'platform_reports'> = includePlatform
      ? ['community_reports', 'platform_reports']
      : ['community_reports'];

    for (const collName of collectionsToScan) {
      const snap =
        collName === 'community_reports' && communityId
          ? await firestore
              .collection('community_reports')
              .where('communityId', '==', communityId)
              .get()
          : await firestore.collection(collName).get();

      if (snap.empty) continue;

      for (const reportDoc of snap.docs) {
        const data = reportDoc.data() || {};
        const status: string = data.status || 'New';
        // Never auto-archive or purge reports handed over to Legal Investigations
        if (status === 'Escalated to Legal' || Boolean(data.escalatedCaseId)) {
          continue;
        }
        const createdAt = toDateSafe(data.createdAt) || toDateSafe(data.reportedAt);
        if (!createdAt) continue;

        const acknowledgedAt = toDateSafe(data.acknowledgedAt);
        const resolvedAt = toDateSafe(data.resolvedAt);
        const activeTouchDate = resolvedAt || acknowledgedAt || createdAt;

        const ageDays = (nowMs - createdAt.getTime()) / DAY_MS;
        const daysSinceTouch = (nowMs - activeTouchDate.getTime()) / DAY_MS;

        // 1. Permanent deletion once report reaches 1 year (365 days) from createdAt
        if (ageDays >= ONE_YEAR_DELETE_DAYS) {
          const imagesToPurge: string[] = [];
          if (Array.isArray(data.images)) {
            imagesToPurge.push(...data.images);
          }
          if (data.image && !imagesToPurge.includes(data.image)) {
            imagesToPurge.push(data.image);
          }

          for (const imgUrl of imagesToPurge) {
            const objectPath = extractStorageObjectPath(imgUrl);
            if (!objectPath) continue;
            try {
              const file = bucket.file(objectPath);
              const [exists] = await file.exists();
              if (exists) {
                await file.delete();
                deletedImagesCount += 1;
              }
            } catch (fileErr) {
              console.warn(`[Report Housekeeping] Storage file delete warning for ${objectPath}:`, fileErr);
            }
          }

          await reportDoc.ref.delete();
          deletedReportsCount += 1;
          continue;
        }

        // 2. Auto-archive rule:
        //    - Unopened ('New') older than 6 months (180 days)
        //    - Opened ('In Progress' / 'Resolved') older than 3 months (90 days) since opened/resolved
        let wasArchivedNow = false;
        if (status !== 'Archived') {
          const shouldAutoArchive =
            (status === 'New' && ageDays >= UNOPENED_ARCHIVE_DAYS) ||
            (status !== 'New' && daysSinceTouch >= OPENED_ARCHIVE_DAYS) ||
            ageDays >= ONE_YEAR_WARNING_DAYS;

          if (shouldAutoArchive) {
            await reportDoc.ref.update({
              status: 'Archived',
              archivedAt: nowTs,
              archivedBy: 'Auto-Archived',
              archiveMode: 'auto',
              updatedAt: nowTs,
            });
            autoArchivedCount += 1;
            wasArchivedNow = true;
          }
        }

        // 3. 1-Year approaching warning (final 30 days before permanent 1-year removal)
        const isArchivedOrNowArchived = status === 'Archived' || wasArchivedNow;
        if (
          isArchivedOrNowArchived &&
          ageDays >= ONE_YEAR_WARNING_DAYS &&
          !data.oneYearDeletionWarningSent
        ) {
          const daysRemaining = Math.max(1, Math.ceil(ONE_YEAR_DELETE_DAYS - ageDays));
          const targetCommId = data.communityId;

          if (collName === 'community_reports' && targetCommId) {
            const [memberSnap, homeSnap] = await Promise.all([
              firestore
                .collection('users')
                .where('memberOf', 'array-contains', targetCommId)
                .get()
                .catch(() => null),
              firestore
                .collection('users')
                .where('homeCommunityId', '==', targetCommId)
                .get()
                .catch(() => null),
            ]);

            const leaderIds = new Set<string>();
            const inspectDocs = [
              ...(memberSnap?.docs || []),
              ...(homeSnap?.docs || []),
            ];
            for (const uDoc of inspectDocs) {
              const u = uDoc.data() || {};
              const commRole = String(u.communityRoles?.[targetCommId]?.role || '').toLowerCase();
              const topRole =
                u.homeCommunityId === targetCommId || u.primaryHomeCommunityId === targetCommId
                  ? String(u.role || '').toLowerCase()
                  : '';
              if (
                ['leader', 'president', 'vice-president', 'police-liaison-officer'].includes(commRole) ||
                ['leader', 'president', 'vice-president', 'police-liaison-officer'].includes(topRole)
              ) {
                leaderIds.add(uDoc.id);
              }
            }

            for (const recipientId of leaderIds) {
              await firestore.collection('notifications').add({
                recipientId,
                communityId: targetCommId,
                type: 'Report Cleanup Warning',
                subject: `⚠️ 1-Year Deletion Alert: Archived report "${data.subject}" will be permanently deleted in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} — Export PDF to keep`,
                from: 'System Housekeeping',
                date: nowTs,
                status: 'new',
                relatedId: reportDoc.id,
                actionUrl: '/leader/reports',
                targetApp: 'main',
              });
            }
          } else if (collName === 'platform_reports') {
            const adminSnap = await firestore
              .collection('users')
              .where('role', 'in', ['admin', 'owner', 'administrator', 'superadmin'])
              .limit(5)
              .get()
              .catch(() => null);
            for (const adminDoc of adminSnap?.docs || []) {
              await firestore.collection('notifications').add({
                recipientId: adminDoc.id,
                type: 'Platform Report Cleanup',
                subject: `⚠️ 1-Year Deletion Alert: Platform report "${data.subject}" will be permanently deleted in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'}`,
                from: 'System Housekeeping',
                date: nowTs,
                status: 'new',
                relatedId: reportDoc.id,
                targetApp: 'main',
              });
            }
          }

          await reportDoc.ref.update({
            oneYearDeletionWarningSent: true,
            oneYearDeletionWarningSentAt: nowTs,
          });
          warningsDispatchedCount += 1;
        }
      }
    }

    return {
      success: true,
      autoArchivedCount,
      deletedReportsCount,
      deletedImagesCount,
      warningsDispatchedCount,
    };
  } catch (error: any) {
    console.error('Error running reports housekeeping:', error);
    return {
      success: false,
      autoArchivedCount: 0,
      deletedReportsCount: 0,
      deletedImagesCount: 0,
      warningsDispatchedCount: 0,
      error: error?.message || 'Failed to run report housekeeping.',
    };
  }
}

export async function createReportAction(params: {
  userId: string;
  communityId?: string | null;
  subject: string;
  description: string;
  category: string;
  severity?: 'Low' | 'Moderate' | 'Severe';
  reportType: 'community' | 'platform';
  userName: string;
  image?: string | null;
  images?: string[] | null;
  contactPreference?: string;
  contactDetail?: string;
}): Promise<ActionResponse> {
  const {
    userId,
    communityId,
    subject,
    description,
    category,
    severity,
    reportType,
    userName,
    image,
    images,
    contactPreference,
    contactDetail,
  } = params;

  if (!userId || !subject || !description || !category) {
    return { success: false, error: 'Missing required fields.' };
  }

  try {
    const { firestore } = initializeAdminApp();
    const batch = firestore.batch();
    const usersRef = firestore.collection('users');

    const collectionName = reportType === 'community' ? 'community_reports' : 'platform_reports';
    const newReportRef = firestore.collection(collectionName).doc();

    let incomingImages: string[] = [];
    if (Array.isArray(images) && images.length > 0) {
      incomingImages = images.filter(Boolean);
    } else if (image) {
      incomingImages = [image];
    }
    incomingImages = incomingImages.slice(0, 2);

    const uploadedImageUrls: string[] = [];
    for (let idx = 0; idx < incomingImages.length; idx++) {
      const img = incomingImages[idx];
      if (img.startsWith('data:image/')) {
        try {
          const storagePath = `reports/${communityId || 'platform'}/${newReportRef.id}/img_${idx}_${Date.now()}.jpg`;
          const uploadRes = await uploadImageAction({
            base64Data: img,
            path: storagePath,
          });
          if (uploadRes.success && uploadRes.url) {
            uploadedImageUrls.push(uploadRes.url);
          } else {
            uploadedImageUrls.push(img);
          }
        } catch (imgErr) {
          console.error('Failed to upload report image to Cloud Storage:', imgErr);
          uploadedImageUrls.push(img);
        }
      } else {
        uploadedImageUrls.push(img);
      }
    }

    const nowTimestamp = Timestamp.now();
    const scheduledArchiveDate = new Date(Date.now() + UNOPENED_ARCHIVE_DAYS * DAY_MS);
    const permanentDeleteDate = new Date(Date.now() + ONE_YEAR_DELETE_DAYS * DAY_MS);

    batch.set(newReportRef, {
      communityId: communityId || null,
      subject,
      reporterName: userName,
      createdAt: nowTimestamp,
      reportedAt: nowTimestamp,
      updatedAt: nowTimestamp,
      scheduledArchiveDate: Timestamp.fromDate(scheduledArchiveDate),
      permanentDeleteDate: Timestamp.fromDate(permanentDeleteDate),
      status: 'New',
      description,
      category: category.toLowerCase(),
      severity: severity || 'Moderate',
      reporterId: userId,
      image: uploadedImageUrls[0] || null,
      images: uploadedImageUrls,
      contactPreference,
      contactDetail,
    });

    if (reportType === 'community' && communityId) {
      const allUsersSnapshot = await usersRef.where('memberOf', 'array-contains', communityId).get();
      const recipients = new Map<string, FirebaseFirestore.DocumentData>();

      allUsersSnapshot.docs.forEach((docSnap) => {
        recipients.set(docSnap.id, docSnap.data());
      });

      if (recipients.size === 0) {
        await batch.commit();
        return { success: true };
      }

      for (const [recipientId, recipientData] of recipients.entries()) {
        let shouldNotify = false;

        const communityRoleData = recipientData.communityRoles?.[communityId];
        const effectiveRole =
          communityRoleData?.role ||
          (recipientData.homeCommunityId === communityId ? recipientData.role : null);

        if (effectiveRole === 'leader' || effectiveRole === 'president') {
          shouldNotify = true;
        } else if (effectiveRole === 'police-liaison-officer') {
          const permissions = communityRoleData?.permissions || recipientData.permissions || {};
          const viewableCategories = permissions.viewableReportCategories || [];
          const canView =
            permissions.canViewAllCommunityReports ||
            (Array.isArray(viewableCategories) &&
              viewableCategories.some(
                (c: string) => c.toLowerCase() === category.toLowerCase()
              )) ||
            category.toLowerCase() === 'report a crime';
          if (canView) {
            shouldNotify = true;
          }
        }

        if (shouldNotify) {
          const notificationRef = firestore.collection('notifications').doc();
          batch.set(notificationRef, {
            recipientId,
            communityId,
            type: 'New Report',
            subject: `New Report: ${subject}`,
            from: userName,
            date: Timestamp.now(),
            status: 'new',
            relatedId: newReportRef.id,
            targetApp: 'main',
          });
        }
      }
    }

    await batch.commit();

    return { success: true };
  } catch (error: any) {
    console.error('Error creating report:', error);
    return { success: false, error: 'Failed to submit your report.' };
  }
}

export async function createPublicContactReportAction(params: {
  userId?: string;
  userName: string;
  claimantEmail: string;
  claimantPhone?: string;
  category: string;
  subject: string;
  description: string;
  rawStatement?: string;
  severity?: 'Low' | 'Moderate' | 'Severe';
  isLeadershipClaim?: boolean;
  targetCommunityId?: string | null;
  targetCommunityName?: string;
  organisationName?: string;
  organisationRole?: string;
  organisationCredentials?: string;
  verificationReference?: string;
  images?: string[];
}): Promise<{ success: boolean; reportId?: string; error?: string }> {
  const {
    userId,
    userName,
    claimantEmail,
    claimantPhone,
    category,
    subject,
    description,
    rawStatement,
    severity,
    isLeadershipClaim,
    targetCommunityId,
    targetCommunityName,
    organisationName,
    organisationRole,
    organisationCredentials,
    verificationReference,
    images,
  } = params;

  if (!userName?.trim() || !claimantEmail?.trim() || !subject?.trim() || !description?.trim()) {
    return { success: false, error: 'Missing required contact fields.' };
  }

  try {
    const { firestore } = initializeAdminApp();
    const newReportRef = firestore.collection('platform_reports').doc();

    const incomingImages = Array.isArray(images) ? images.filter(Boolean).slice(0, 2) : [];
    const uploadedImageUrls: string[] = [];

    for (let idx = 0; idx < incomingImages.length; idx++) {
      const img = incomingImages[idx];
      if (img.startsWith('data:image/')) {
        try {
          const storagePath = `reports/platform/${newReportRef.id}/img_${idx}_${Date.now()}.jpg`;
          const uploadRes = await uploadImageAction({
            base64Data: img,
            path: storagePath,
          });
          if (uploadRes.success && uploadRes.url) {
            uploadedImageUrls.push(uploadRes.url);
          } else {
            uploadedImageUrls.push(img);
          }
        } catch {
          uploadedImageUrls.push(img);
        }
      } else {
        uploadedImageUrls.push(img);
      }
    }

    const nowTimestamp = Timestamp.now();
    const scheduledArchiveDate = new Date(Date.now() + UNOPENED_ARCHIVE_DAYS * DAY_MS);
    const permanentDeleteDate = new Date(Date.now() + ONE_YEAR_DELETE_DAYS * DAY_MS);

    const batch = firestore.batch();
    batch.set(newReportRef, {
      communityId: targetCommunityId || null,
      targetCommunityId: targetCommunityId || null,
      targetCommunityName: targetCommunityName || null,
      subject: subject.trim(),
      reporterName: userName.trim(),
      reporterId: userId || 'public_contact',
      claimantEmail: claimantEmail.trim(),
      claimantPhone: claimantPhone?.trim() || null,
      contactPreference: 'email',
      contactDetail: claimantEmail.trim(),
      category: category.toLowerCase(),
      categoryLabel: category,
      isLeadershipClaim: Boolean(isLeadershipClaim),
      organisationName: organisationName || null,
      organisationRole: organisationRole || null,
      organisationCredentials: organisationCredentials || null,
      verificationReference: verificationReference || null,
      description,
      rawStatement: rawStatement || description,
      severity: severity || (isLeadershipClaim ? 'Severe' : 'Moderate'),
      status: 'New',
      sourceChannel: 'contact_form',
      image: uploadedImageUrls[0] || null,
      images: uploadedImageUrls,
      createdAt: nowTimestamp,
      reportedAt: nowTimestamp,
      updatedAt: nowTimestamp,
      scheduledArchiveDate: Timestamp.fromDate(scheduledArchiveDate),
      permanentDeleteDate: Timestamp.fromDate(permanentDeleteDate),
    });

    const adminNotifRef = firestore.collection('notifications').doc();
    batch.set(adminNotifRef, {
      recipientId: 'platform_admin',
      type: isLeadershipClaim ? 'Leadership Claim' : 'New Report',
      subject: `${isLeadershipClaim ? '⚖️ Governance / Leadership Claim' : 'New Contact Submission'}: ${subject.trim()}`,
      from: `${userName.trim()} (${claimantEmail.trim()})`,
      date: nowTimestamp,
      status: 'new',
      relatedId: newReportRef.id,
      targetApp: 'admin',
    });

    await batch.commit();
    return { success: true, reportId: newReportRef.id.slice(0, 8).toUpperCase() };
  } catch (error: any) {
    console.error('Error creating public contact report:', error);
    return { success: false, error: error.message || 'Failed to submit contact form.' };
  }
}
