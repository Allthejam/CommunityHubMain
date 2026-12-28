import { NextResponse } from 'next/server';
import { processScheduledAndExpiredAnnouncementsAction } from '@/lib/actions/announcementActions';

export const dynamic = 'force-dynamic';

export async function GET() {
  const result = await processScheduledAndExpiredAnnouncementsAction();
  return NextResponse.json(result, { status: result.success ? 200 : 500 });
}
