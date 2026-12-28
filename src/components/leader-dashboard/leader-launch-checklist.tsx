'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  collection,
  doc,
  query,
  where,
} from 'firebase/firestore';
import {
  CheckCircle2,
  Circle,
  MapPin,
  Landmark,
  FileText,
  QrCode,
  Store,
  Clock,
  TrendingUp,
  ChevronRight,
  X,
  Sparkles,
} from 'lucide-react';
import { useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { DEFAULT_BUSINESS_PLAN, DEFAULT_STOREFRONT_PLAN } from '@/lib/types/pricing';
import { getCommunityProfileAction, type CommunityProfile } from '@/lib/actions/communityProfileActions';
import { getCommunityStripeStatusAction } from '@/lib/actions/stripeActions';

const STANDARD_LEADER_SHARE = 0.7;
const STOREFRONT_LEADER_SHARE = 0.1;

function stripHtmlText(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .trim();
}

function isAboutProfilePopulated(profile: CommunityProfile | Record<string, any> | null | undefined): boolean {
  if (!profile) return false;
  const hasRichText =
    stripHtmlText(profile.mainContent).length > 0 ||
    stripHtmlText(profile.introduction).length > 0 ||
    stripHtmlText((profile as any).description).length > 0 ||
    stripHtmlText((profile as any).about).length > 0 ||
    stripHtmlText((profile as any).overview).length > 0 ||
    stripHtmlText((profile as any).history).length > 0;

  const hasPhotos = Boolean(
    profile.bannerImage ||
      profile.imageOne ||
      profile.imageTwo ||
      (profile as any).heroImage
  );

  const hasTownFacts = Boolean(
    stripHtmlText(profile.headline).length > 0 &&
      (profile.population ||
        profile.area ||
        profile.yearEstablished ||
        (Array.isArray(profile.usefulInformation) && profile.usefulInformation.length > 0) ||
        (Array.isArray(profile.defibrillators) && profile.defibrillators.length > 0) ||
        (Array.isArray(profile.evChargers) && profile.evChargers.length > 0))
  );

  return hasRichText || hasPhotos || hasTownFacts;
}

export function LeaderLaunchChecklist({
  communityId,
  communityName,
  communityData,
  userProfile,
  demoPrefix = '',
}: {
  communityId: string;
  communityName: string;
  communityData: any;
  userProfile: any;
  demoPrefix?: string;
}) {
  const db = useFirestore();

  const targetProfileDocId = communityData?.profileId || communityId;

  const profileRef = useMemoFirebase(
    () => (db && targetProfileDocId ? doc(db, 'community_profiles', targetProfileDocId) : null),
    [db, targetProfileDocId]
  );
  const { data: liveCommunityProfile } = useDoc<any>(profileRef);

  const fallbackProfileRef = useMemoFirebase(
    () =>
      db && communityId && targetProfileDocId !== communityId
        ? doc(db, 'community_profiles', communityId)
        : null,
    [db, communityId, targetProfileDocId]
  );
  const { data: directCommunityProfile } = useDoc<any>(fallbackProfileRef);

  const [serverAboutProfile, setServerAboutProfile] = React.useState<CommunityProfile | null>(null);

  React.useEffect(() => {
    if (!communityId) {
      setServerAboutProfile(null);
      return;
    }
    let cancelled = false;
    getCommunityProfileAction(communityId)
      .then((res) => {
        if (!cancelled && res.success && res.data) {
          setServerAboutProfile(res.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [communityId, communityData?.profileId]);

  const [stripeConnectedLive, setStripeConnectedLive] = React.useState<boolean | null>(null);

  React.useEffect(() => {
    if (!communityId || !communityData?.stripeAccountId) {
      setStripeConnectedLive(null);
      return;
    }
    let cancelled = false;
    getCommunityStripeStatusAction(communityId)
      .then((res) => {
        if (!cancelled) {
          setStripeConnectedLive(Boolean(res.connected || res.detailsSubmitted || res.payoutsEnabled));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [communityId, communityData?.stripeAccountId]);

  const businessesQuery = useMemoFirebase(
    () =>
      db && communityId
        ? query(collection(db, 'businesses'), where('primaryCommunityId', '==', communityId))
        : null,
    [db, communityId]
  );
  const { data: communityBusinesses } = useCollection<any>(businessesQuery);

  const bizPlanRef = useMemoFirebase(
    () => (db ? doc(db, 'pricing_plans', 'business') : null),
    [db]
  );
  const { data: liveBizPlan } = useDoc<any>(bizPlanRef);

  const storePlanRef = useMemoFirebase(
    () => (db ? doc(db, 'pricing_plans', 'storefront') : null),
    [db]
  );
  const { data: liveStorePlan } = useDoc<any>(storePlanRef);

  const [visitedQrStudio, setVisitedQrStudio] = React.useState(false);
  const [dismissedComplete, setDismissedComplete] = React.useState(false);

  const qrKey = `leader_qr_studio_visited_${communityId}`;
  const dismissKey = `leader_launch_checklist_hidden_${communityId}`;

  React.useEffect(() => {
    if (typeof window === 'undefined' || !communityId) return;
    setVisitedQrStudio(localStorage.getItem(qrKey) === 'true');
    setDismissedComplete(localStorage.getItem(dismissKey) === 'true');
  }, [communityId, qrKey, dismissKey]);

  const activeBizCount = React.useMemo(() => {
    if (!Array.isArray(communityBusinesses)) return 0;
    return communityBusinesses.filter(
      (b) => !b?.isUnclaimed && ['Approved', 'Subscribed'].includes(String(b?.status || ''))
    ).length;
  }, [communityBusinesses]);

  const userHomeCommId =
    userProfile?.primaryHomeCommunityId || userProfile?.homeCommunityId || userProfile?.communityId;
  const isUsersOwnHomeCommunity = Boolean(communityId && userHomeCommId === communityId);

  // Step 1: Community boundary polygon saved on communities/{communityId}
  const stepBoundaryDone = Boolean(communityData?.boundary);

  // Step 2: Stripe Connect verified on this community (or completed via leader onboarding for this community)
  const stepStripeDone = Boolean(
    (communityData?.stripeAccountId &&
      (stripeConnectedLive === true ||
        Boolean(communityData?.verifiedAt) ||
        (stripeConnectedLive === null && isUsersOwnHomeCommunity && userProfile?.onboardingCompleted === true))) ||
      (isUsersOwnHomeCommunity && userProfile?.onboardingCompleted === true && Boolean(communityData?.stripeAccountId))
  );

  // Step 3: Town "About" Showcase populated in community_profiles (checking real saved fields)
  const stepAboutDone =
    isAboutProfilePopulated(liveCommunityProfile) ||
    isAboutProfilePopulated(directCommunityProfile) ||
    isAboutProfilePopulated(serverAboutProfile);

  // Step 4: QR Poster Studio opened/used for this community (Firestore flag, localStorage, or active business signed up)
  const stepQrDone = Boolean(communityData?.qrPostersReady) || visitedQrStudio || activeBizCount > 0;

  // Step 5: At least 1 claimed & approved/subscribed local business in this community
  const stepFirstBizDone = activeBizCount > 0;

  const isTrialWindowActive =
    isUsersOwnHomeCommunity &&
    userProfile?.onboardingCompleted !== true &&
    Boolean(userProfile?.leaderTrialExpiresAt);

  const trialDaysLeft = React.useMemo(() => {
    if (!isTrialWindowActive) return null;
    const raw = userProfile.leaderTrialExpiresAt;
    const ms =
      typeof raw?.toDate === 'function'
        ? raw.toDate().getTime()
        : typeof raw?.seconds === 'number'
        ? raw.seconds * 1000
        : new Date(raw).getTime();
    if (Number.isNaN(ms)) return null;
    return Math.max(0, Math.ceil((ms - Date.now()) / (1000 * 60 * 60 * 24)));
  }, [isTrialWindowActive, userProfile?.leaderTrialExpiresAt]);

  const steps = [
    {
      id: 'boundary',
      title: '1. Boundary Map & High Street Pin',
      desc: 'Lock in your community geofence & town centre pin for live weather, 30-mile roadworks & GPS alerts.',
      href: isTrialWindowActive ? `${demoPrefix}/leader/onboarding` : `${demoPrefix}/leader/settings`,
      cta: stepBoundaryDone ? 'Edit Boundary' : 'Set Boundary',
      done: stepBoundaryDone,
      icon: MapPin,
    },
    {
      id: 'stripe',
      title: '2. Financials & Stripe Payouts (70% Share)',
      desc: 'Verify your Stripe Connect payout account so your standard 70% revenue share pays out automatically.',
      href: isTrialWindowActive ? `${demoPrefix}/leader/onboarding` : `${demoPrefix}/leader/financials`,
      cta: stepStripeDone ? 'View Financials' : 'Connect Stripe',
      done: stepStripeDone,
      icon: Landmark,
    },
    {
      id: 'about',
      title: '3. Complete Your Town "About" Showcase',
      desc: 'Add local photos, town story & highlights so residents and shopkeepers see an active hub right away.',
      href: `${demoPrefix}/leader/about`,
      cta: stepAboutDone ? 'Update About' : 'Fill In About Page',
      done: stepAboutDone,
      icon: FileText,
    },
    {
      id: 'qr',
      title: '4. Print Town QR Subscribe Posters',
      desc: `Generate Business & Resident QR posters pre-linked to ${communityName || 'your community'} for shops & noticeboards.`,
      href: `${demoPrefix}/leader/qr-posters`,
      cta: 'Open QR Poster Studio',
      done: stepQrDone,
      icon: QrCode,
      onClick: () => {
        if (typeof window !== 'undefined') {
          localStorage.setItem(qrKey, 'true');
          setVisitedQrStudio(true);
        }
      },
    },
    {
      id: 'business',
      title: '5. Sign Up Local Businesses (Uncapped 70%)',
      desc:
        activeBizCount > 0
          ? `${activeBizCount} active local business${activeBizCount === 1 ? '' : 'es'} in ${communityName} — zero cap on growth!`
          : 'Bring local High Street shops & trades aboard to power recurring community income.',
      href: `${demoPrefix}/leader/businesses`,
      cta: activeBizCount > 0 ? 'Manage Businesses' : 'View Business Directory',
      done: stepFirstBizDone,
      icon: Store,
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const allComplete = completedCount === steps.length && !isTrialWindowActive;
  const progressPct = Math.round((completedCount / steps.length) * 100);

  if (allComplete && dismissedComplete) {
    return null;
  }

  const bizPrice =
    typeof liveBizPlan?.monthlyPrice === 'number'
      ? liveBizPlan.monthlyPrice
      : DEFAULT_BUSINESS_PLAN.monthlyPrice;
  const storePrice =
    typeof liveStorePlan?.monthlyPrice === 'number'
      ? liveStorePlan.monthlyPrice
      : DEFAULT_STOREFRONT_PLAN.monthlyPrice;

  const earn20 = Math.round(20 * bizPrice * STANDARD_LEADER_SHARE);
  const earn20Store = Math.round(
    20 * bizPrice * STANDARD_LEADER_SHARE + 20 * storePrice * STOREFRONT_LEADER_SHARE
  );
  const earn40 = Math.round(40 * bizPrice * STANDARD_LEADER_SHARE);
  const earn40Store20 = Math.round(
    40 * bizPrice * STANDARD_LEADER_SHARE + 20 * storePrice * STOREFRONT_LEADER_SHARE
  );

  return (
    <Card className="border-2 border-indigo-500/30 bg-gradient-to-br from-indigo-500/5 via-card to-emerald-500/5 shadow-md overflow-hidden">
      <CardHeader className="pb-3 border-b bg-muted/20">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge className="bg-indigo-600 hover:bg-indigo-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                <Sparkles className="h-3 w-3 mr-1" />
                Leader Launch &amp; 70% Revenue Roadmap
              </Badge>
              <Badge variant="outline" className="text-xs font-bold">
                {completedCount} / {steps.length} Complete
              </Badge>
              {isTrialWindowActive && trialDaysLeft !== null && (
                <Badge className="bg-amber-500 text-slate-950 hover:bg-amber-500 text-[11px] font-black gap-1">
                  <Clock className="h-3 w-3" />
                  {trialDaysLeft} Day{trialDaysLeft === 1 ? '' : 's'} Left in 14-Day Setup Window
                </Badge>
              )}
            </div>
            <CardTitle className="text-lg sm:text-xl font-black">
              Launch {communityName || 'Your Community Hub'} &amp; Unlock Uncapped 70% Revenue Share
            </CardTitle>
            <CardDescription className="text-xs">
              {isTrialWindowActive
                ? 'Complete Steps 1 & 2 within your 14-day registration window so your account stays an active Leader account instead of reverting to a Personal account.'
                : 'Follow these 5 steps to make your hub look vibrant and grow recurring monthly income from local business subscriptions.'}
            </CardDescription>
          </div>

          {allComplete && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-xs self-start md:self-center gap-1"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  localStorage.setItem(dismissKey, 'true');
                }
                setDismissedComplete(true);
              }}
            >
              <X className="h-3.5 w-3.5" />
              Hide Completed Checklist
            </Button>
          )}
        </div>

        <div className="pt-2">
          <Progress value={progressPct} className="h-2" />
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.id}
                className={cn(
                  'rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-all',
                  step.done
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : 'border-border bg-card hover:border-primary/40'
                )}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={cn(
                        'p-1.5 rounded-lg',
                        step.done
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-primary/10 text-primary'
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    {step.done ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="h-4 w-4 text-muted-foreground/50 shrink-0" />
                    )}
                  </div>
                  <h4 className="font-bold text-xs leading-snug">{step.title}</h4>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">{step.desc}</p>
                </div>

                <Button
                  asChild
                  size="sm"
                  variant={step.done ? 'outline' : 'default'}
                  className="w-full h-7 text-[11px] font-bold justify-between px-2.5"
                  onClick={step.onClick}
                >
                  <Link href={step.href}>
                    <span>{step.cta}</span>
                    <ChevronRight className="h-3 w-3" />
                  </Link>
                </Button>
              </div>
            );
          })}
        </div>

        {/* Standard 70% Uncapped Earnings Strip */}
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 font-bold text-emerald-900 dark:text-emerald-200">
            <TrendingUp className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>Your Leader Share (70% Listings + 10% Storefronts • No Subscription Limit):</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="bg-background/90 text-[11px] font-semibold">
              20 Shops: <strong className="ml-1 text-emerald-600">£{earn20}/mo</strong> (£{(earn20 * 12).toLocaleString()}/yr)
            </Badge>
            <Badge variant="outline" className="bg-background/90 text-[11px] font-semibold">
              20 Shops + Storefronts: <strong className="ml-1 text-emerald-600">£{earn20Store}/mo</strong> (£{(earn20Store * 12).toLocaleString()}/yr)
            </Badge>
            <Badge variant="outline" className="bg-background/90 text-[11px] font-semibold">
              40 Shops: <strong className="ml-1 text-emerald-600">£{earn40}/mo</strong>
            </Badge>
            <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-[11px] font-extrabold">
              40 Shops + 20 Storefronts: £{earn40Store20}/mo (£{(earn40Store20 * 12).toLocaleString()}/yr) • Uncapped!
            </Badge>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
