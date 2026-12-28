import { NextResponse } from 'next/server';
import { processScheduledAndExpiredAnnouncementsAction } from '@/lib/actions/announcementActions';

export const dynamic = 'force-dynamic';

/**
 * Runs every 5 minutes via Firebase App Hosting scheduledTasks (`Europe/London`)
 * so timed broadcasts (e.g. Midnight 00:00 New Year's announcements) automatically switch
 * from `Scheduled` -> `Live`, appear on feeds & the public login page, and dispatch
 * in-app notifications, push alerts, and private BCC Brevo emails unattended.
 */
export async function GET() {
  const result = await processScheduledAndExpiredAnnouncementsAction();
  return NextResponse.json(result, { status: result.success ? 200 : 500 });
}
