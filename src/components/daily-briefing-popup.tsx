'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Sun, CloudSun, Construction, GraduationCap, Clock, ArrowRight, Megaphone } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';

type BulletinPayload = {
  success: boolean;
  date: string;
  greeting: string;
  communityName: string;
  weatherLine: string;
  roadsLine: string;
  schoolLines: string[];
  leaderNotices?: Array<{ id: string; title: string; message: string; linkUrl?: string }>;
};

function getLondonTodayAndTime(): { todayIso: string; isAfter730: boolean } {
  const now = new Date();
  const todayIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const isAfter730 = hour > 7 || (hour === 7 && minute >= 30);
  return { todayIso, isAfter730 };
}

function DailyBriefingPopupInner() {
  const { user } = useUser();
  const db = useFirestore();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const userProfileRef = useMemoFirebase(() => (user && db ? doc(db, 'users', user.uid) : null), [user, db]);
  const { data: userProfile } = useDoc<any>(userProfileRef);

  const [open, setOpen] = React.useState(false);
  const [bulletin, setBulletin] = React.useState<BulletinPayload | null>(null);
  const fetchingRef = React.useRef(false);

  const fetchAndOpen = React.useCallback(async (forceOpen = false) => {
    if (!user?.uid) return;
    if (fetchingRef.current && !forceOpen) return;
    if (!forceOpen) {
      if (!userProfile) return;
      if (userProfile.mailingLists?.standard === false || userProfile.mailingLists?.dailyBriefing === false) {
        return;
      }
      const { todayIso, isAfter730 } = getLondonTodayAndTime();
      if (!isAfter730) return;
      const storageKey = `dailyBriefingDismissed_${todayIso}_${user.uid}`;
      if (typeof window !== 'undefined' && localStorage.getItem(storageKey) === 'true') {
        return;
      }
    }

    fetchingRef.current = true;
    try {
      const visitedId =
        typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityId') : null;
      const commQuery = visitedId ? `&communityId=${encodeURIComponent(visitedId)}` : '';
      const res = await fetch(
        `/api/cron/daily-briefing?userId=${encodeURIComponent(user.uid)}${commQuery}`,
        {
          cache: 'no-store',
        }
      );
      if (!res.ok) return;
      const data: BulletinPayload = await res.json();
      if (data.success) {
        setBulletin(data);
        setOpen(true);
      }
    } catch {
      // Ignore transient offline/abort errors
    } finally {
      fetchingRef.current = false;
    }
  }, [user?.uid, userProfile]);

  const forceBriefingParam = searchParams?.get('briefing') === '1';

  React.useEffect(() => {
    fetchAndOpen(forceBriefingParam);

    const onOpenEvent = () => fetchAndOpen(true);
    window.addEventListener('open-daily-briefing', onOpenEvent);
    return () => window.removeEventListener('open-daily-briefing', onOpenEvent);
  }, [fetchAndOpen, forceBriefingParam]);

  const handleClose = () => {
    setOpen(false);
    if (user?.uid && typeof window !== 'undefined') {
      const { todayIso } = getLondonTodayAndTime();
      localStorage.setItem(`dailyBriefingDismissed_${todayIso}_${user.uid}`, 'true');
    }
    if (forceBriefingParam && pathname) {
      router.replace(pathname, { scroll: false });
    }
  };

  if (!bulletin) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-lg p-0 overflow-hidden border-2 border-amber-300/80 dark:border-amber-700/60">
        <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-sky-600 text-white px-6 py-4">
          <DialogHeader className="text-left space-y-1">
            <DialogTitle className="flex items-center gap-2 text-white text-lg font-black">
              <Sun className="h-5 w-5 text-yellow-200 shrink-0" />
              Morning Bulletin
            </DialogTitle>
            <DialogDescription className="text-amber-50 text-sm font-medium leading-snug">
              {bulletin.greeting}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="p-5 space-y-3 text-xs">
          {bulletin.leaderNotices && bulletin.leaderNotices.length > 0 && (
            <div className="rounded-xl border border-emerald-300/80 bg-gradient-to-r from-emerald-50/90 to-teal-50/60 dark:from-emerald-950/35 dark:to-teal-950/25 p-3 flex items-start gap-2.5">
              <Megaphone className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="flex-1 space-y-1.5">
                <p className="font-bold text-foreground">Community Leader Notices</p>
                {bulletin.leaderNotices.map((notice) => (
                  <div key={notice.id} className="space-y-0.5 border-l-2 border-emerald-400 pl-2">
                    <p className="font-semibold text-foreground">{notice.title}</p>
                    <p className="text-muted-foreground">{notice.message}</p>
                    {notice.linkUrl && (
                      <Link
                        href={notice.linkUrl}
                        onClick={handleClose}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline pt-0.5"
                      >
                        Open Link <ArrowRight className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-sky-200 bg-sky-50/70 dark:bg-sky-950/30 p-3 flex items-start gap-2.5">
            <CloudSun className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-1">
              <p className="font-bold text-foreground">Weather &amp; Warnings</p>
              <p className="text-muted-foreground">{bulletin.weatherLine}</p>
              <Link
                href="/home#section-weather"
                onClick={handleClose}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:underline pt-0.5"
              >
                View Local Weather on Home <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 dark:bg-amber-950/30 p-3 flex items-start gap-2.5">
            <Construction className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-1">
              <p className="font-bold text-foreground">Local Travel &amp; 30-Mile Roadworks</p>
              <p className="text-muted-foreground">{bulletin.roadsLine}</p>
              <Link
                href="/travel"
                onClick={handleClose}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:underline pt-0.5"
              >
                View Travel &amp; Roadworks Noticeboard <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>

          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 dark:bg-indigo-950/30 p-3 flex items-start gap-2.5">
            <GraduationCap className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-1">
              <p className="font-bold text-foreground">Schools &amp; Holiday Countdowns</p>
              <div className="space-y-0.5">
                {bulletin.schoolLines.map((line, i) => (
                  <p key={i} className="text-muted-foreground">
                    {line}
                  </p>
                ))}
              </div>
              <Link
                href="/home#section-schools"
                onClick={handleClose}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:underline pt-0.5"
              >
                View School Closures &amp; Holidays on Home <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>

          <DialogFooter className="pt-2 border-t flex-row justify-between sm:justify-between items-center gap-2">
            <span className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Clock className="h-3 w-3" /> Auto-deletes from notifications after 20 hours
            </span>
            <Button type="button" onClick={handleClose} className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold">
              Got it
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function DailyBriefingPopup() {
  return (
    <React.Suspense fallback={null}>
      <DailyBriefingPopupInner />
    </React.Suspense>
  );
}
