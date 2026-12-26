import { initializeAdminApp } from '@/firebase/admin-app';
import { Timestamp } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { revertExpiredOrCancelledLeaderAction } from '@/lib/actions/leaderActions';
import {
  sendLeaderHalfwayReminderEmailAction,
  sendLeaderExpiredRevertedEmailAction,
} from '@/lib/actions/leaderWelcomeEmailActions';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function parseTimestampMs(raw: any): number | null {
  if (!raw) return null;
  if (typeof raw?.toDate === 'function') return raw.toDate().getTime();
  if (typeof raw?.seconds === 'number') return raw.seconds * 1000;
  if (typeof raw?._seconds === 'number') return raw._seconds * 1000;
  const parsed = new Date(raw).getTime();
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Daily Scheduled Task:
 * 1. Reverts any uncompleted 14-day trial Community Leader accounts back to `personal`
 *    once `leaderTrialExpiresAt` has passed, releasing the community and emailing notice.
 * 2. Sends the mandatory 7-Day Halfway Reminder email + in-app notification when a
 *    trial leader has <= 7 days left and has not yet completed onboarding/Stripe setup.
 */
export async function GET() {
  try {
    const { firestore } = initializeAdminApp();
    console.log('[Cron] Running check-leader-onboarding...');

    const usersSnap = await firestore
      .collection('users')
      .where('onboardingCompleted', '==', false)
      .get();

    const nowMs = Date.now();
    let halfwayRemindersSent = 0;
    let expiredLeadersReverted = 0;

    // Cache community names to avoid redundant reads
    const commNameCache = new Map<string, string>();
    const resolveCommName = async (commId?: string, fallback?: string): Promise<string> => {
      if (!commId) return fallback || 'your community';
      if (commNameCache.has(commId)) return commNameCache.get(commId)!;
      try {
        const snap = await firestore.collection('communities').doc(commId).get();
        const name = snap.exists ? snap.data()?.name : null;
        const finalName = name || fallback || 'your community';
        commNameCache.set(commId, finalName);
        return finalName;
      } catch {
        return fallback || 'your community';
      }
    };

    for (const userDoc of usersSnap.docs) {
      const u = userDoc.data();
      const uid = userDoc.id;

      // Only process active leader trial accounts that have a 14-day trial expiry timestamp
      if (!u.leaderTrialExpiresAt) continue;
      const role = String(u.role || '').toLowerCase();
      const accType = String(u.accountType || '').toLowerCase();
      if (!['president', 'leader'].includes(role) && !['president', 'leader'].includes(accType)) {
        continue;
      }

      const expiresAtMs = parseTimestampMs(u.leaderTrialExpiresAt);
      if (expiresAtMs === null) continue;

      const commId = u.primaryHomeCommunityId || u.homeCommunityId || u.communityId || '';
      const communityName = await resolveCommName(
        commId,
        u.primaryHomeCommunityName || u.homeCommunityName || u.communityName
      );
      const leaderName = u.name || u.displayName || 'Community Leader';
      const email = typeof u.email === 'string' ? u.email.trim() : '';

      // Case 1: 14-Day window has expired -> Automatically revert to Personal account
      if (nowMs >= expiresAtMs) {
        const revRes = await revertExpiredOrCancelledLeaderAction({
          userId: uid,
          reason: 'expired',
        });
        if (revRes.success && !revRes.error) {
          expiredLeadersReverted++;
        }
        continue;
      }

      // Case 2: 7-Day Halfway Reminder (<= 7 days remaining, not sent yet)
      const msLeft = expiresAtMs - nowMs;
      const daysRemaining = Math.max(1, Math.ceil(msLeft / MS_PER_DAY));

      if (daysRemaining <= 7 && !u.leaderHalfwayReminderSentAt) {
        if (
          email &&
          email.includes('@') &&
          !email.toLowerCase().endsWith('@example.com') &&
          !email.toLowerCase().endsWith('@communityhub.demo')
        ) {
          const emailRes = await sendLeaderHalfwayReminderEmailAction({
            userId: uid,
            email,
            leaderName,
            communityName,
            daysRemaining,
          });
          if (emailRes.success) {
            halfwayRemindersSent++;
          }
        }

        // Also send an in-app notification bell alert
        try {
          await firestore.collection('notifications').add({
            recipientId: uid,
            type: 'Account Update',
            subject: `⏳ ${daysRemaining} Days Left to Complete Your ${communityName} Leader Setup`,
            from: 'Community Hub Governance',
            body: `You have ${daysRemaining} days left in your 14-day setup window before your account automatically reverts to a Personal account. Complete your Boundary & Stripe Payout steps now to lock in your 70% uncapped revenue share.`,
            date: Timestamp.now(),
            status: 'new',
            actionUrl: '/leader/onboarding',
          });
          await userDoc.ref.set(
            { leaderHalfwayReminderSentAt: Timestamp.now() },
            { merge: true }
          );
        } catch (notifErr) {
          console.warn('[Cron] Could not record halfway notification:', notifErr);
        }
      }
    }

    return NextResponse.json({
      success: true,
      halfwayRemindersSent,
      expiredLeadersReverted,
    });
  } catch (error: any) {
    console.error('[Cron] check-leader-onboarding failed:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Cron execution failed.' },
      { status: 500 }
    );
  }
}
