'use client';

import * as React from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useFirestore } from '@/firebase';

function toTimestampMs(val: any): number | null {
  if (!val) return null;
  if (typeof val?.toDate === 'function') return val.toDate().getTime();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  if (typeof val?._seconds === 'number') return val._seconds * 1000;
  const parsed = new Date(val).getTime();
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Watches `status == "Scheduled"` announcements while any visitor or resident has the Main App open
 * and triggers `/api/cron/process-scheduled-announcements` at the exact millisecond `startDate` arrives.
 * Works alongside the unattended 5-minute GitHub Actions cloud cron (`scheduled-announcements.yml`)
 * with server-side Firestore transaction locking so notifications/emails can never double-send.
 */
export function ScheduledAnnouncementWatcher() {
  const db = useFirestore();
  const lastTriggerAtRef = React.useRef<number>(0);

  const triggerReleaseEndpoint = React.useCallback(() => {
    const now = Date.now();
    // Throttle per client tab to at most once every 15 seconds
    if (now - lastTriggerAtRef.current < 15_000) return;
    lastTriggerAtRef.current = now;
    fetch('/api/cron/process-scheduled-announcements', {
      method: 'GET',
      cache: 'no-store',
    }).catch(() => {});
  }, []);

  React.useEffect(() => {
    if (!db) return;

    let timerId: ReturnType<typeof setTimeout> | null = null;
    const q = query(collection(db, 'announcements'), where('status', '==', 'Scheduled'));

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        if (timerId) {
          clearTimeout(timerId);
          timerId = null;
        }
        if (snapshot.empty) return;

        const nowMs = Date.now();
        let nearestFutureMs: number | null = null;
        let hasDueNow = false;

        snapshot.forEach((docSnap) => {
          const startMs = toTimestampMs(docSnap.data()?.startDate);
          if (startMs === null) return;
          if (startMs <= nowMs) {
            hasDueNow = true;
          } else if (nearestFutureMs === null || startMs < nearestFutureMs) {
            nearestFutureMs = startMs;
          }
        });

        if (hasDueNow) {
          triggerReleaseEndpoint();
        } else if (nearestFutureMs !== null) {
          // Cap single setTimeout at 6 hours to stay well below 32-bit timer limit
          const delayMs = Math.min(nearestFutureMs - nowMs + 500, 6 * 60 * 60 * 1000);
          timerId = setTimeout(() => {
            triggerReleaseEndpoint();
          }, Math.max(250, delayMs));
        }
      },
      () => {
        // Ignore transient offline listener errors
      }
    );

    return () => {
      if (timerId) clearTimeout(timerId);
      unsub();
    };
  }, [db, triggerReleaseEndpoint]);

  return null;
}
