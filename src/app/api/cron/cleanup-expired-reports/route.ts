export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { runReportsHousekeepingAction } from '@/lib/actions/reportActions';

export async function GET() {
  try {
    console.log('Running scheduled job: cleanup-expired-reports...');
    const res = await runReportsHousekeepingAction({ includePlatform: true });

    if (!res.success) {
      return NextResponse.json({ success: false, error: res.error }, { status: 500 });
    }

    const message = `Report housekeeping completed: ${res.autoArchivedCount} auto-archived, ${res.deletedReportsCount} 1-year-expired reports permanently deleted, ${res.deletedImagesCount} storage files purged, ${res.warningsDispatchedCount} 1-year warning notifications dispatched.`;
    console.log(message);

    return NextResponse.json({
      success: true,
      message,
      autoArchivedCount: res.autoArchivedCount,
      deletedReportsCount: res.deletedReportsCount,
      deletedImagesCount: res.deletedImagesCount,
      warningsDispatchedCount: res.warningsDispatchedCount,
    });
  } catch (error: any) {
    console.error('Error running cleanup-expired-reports:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
