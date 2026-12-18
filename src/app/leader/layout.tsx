
'use client';

import * as React from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import LeaderHeader from '@/components/layout/leader-header';
import Footer from '@/components/layout/footer';
import { Loader2, Compass, ArrowLeft, Crown, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { BackToTopButton } from '@/components/ui/back-to-top-button';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { revertExpiredOrCancelledLeaderAction } from '@/lib/actions/leaderActions';
import { returnToHomeCommunityAction } from '@/lib/actions/userActions';
import { useToast } from '@/hooks/use-toast';

export default function LeaderLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isUserLoading } = useUser();
  const db = useFirestore();
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const revertingRef = React.useRef(false);

  const userProfileRef = useMemoFirebase(() => (user ? doc(db, 'users', user.uid) : null), [user, db]);
  const { data: userProfile, isLoading: profileLoading } = useDoc(userProfileRef);

  const [visitedCommunityId, setVisitedCommunityId] = React.useState<string | null>(null);
  React.useEffect(() => {
    const syncVisited = () => {
      if (typeof window !== 'undefined') {
        setVisitedCommunityId(sessionStorage.getItem('visitedCommunityId'));
      }
    };
    syncVisited();
    window.addEventListener('community-change', syncVisited);
    window.addEventListener('storage', syncVisited);
    return () => {
      window.removeEventListener('community-change', syncVisited);
      window.removeEventListener('storage', syncVisited);
    };
  }, [pathname]);

  const homeCommunityId =
    (userProfile as any)?.primaryHomeCommunityId ||
    (userProfile as any)?.homeCommunityId ||
    userProfile?.communityId ||
    null;
  const isVisitingAnotherCommunity = Boolean(
    visitedCommunityId && homeCommunityId && visitedCommunityId !== homeCommunityId
  );

  const activeLeaderCommunityId = isVisitingAnotherCommunity
    ? visitedCommunityId
    : ((userProfile as any)?.impersonating?.communityId || homeCommunityId);

  const activeCommunityRef = useMemoFirebase(
    () => (activeLeaderCommunityId && db ? doc(db, 'communities', activeLeaderCommunityId) : null),
    [activeLeaderCommunityId, db]
  );
  const { data: activeCommunityDoc } = useDoc(activeCommunityRef);

  const activeCommunityDisplayName = isVisitingAnotherCommunity
    ? ((activeCommunityDoc as any)?.name ||
        (typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityName') : null) ||
        'Visited Community')
    : ((activeCommunityDoc as any)?.name ||
        (userProfile as any)?.impersonating?.communityName ||
        (userProfile as any)?.primaryHomeCommunityName ||
        (userProfile as any)?.homeCommunityName ||
        userProfile?.communityName ||
        'Home Community');

  // Self-heal if userProfile.communityId in Firestore remained stuck on a previously visited hub after sessionStorage was cleared
  const healedStuckRef = React.useRef(false);
  React.useEffect(() => {
    if (
      !healedStuckRef.current &&
      user?.uid &&
      userProfile &&
      !visitedCommunityId &&
      !(userProfile as any)?.impersonating?.communityId &&
      homeCommunityId &&
      userProfile.communityId &&
      userProfile.communityId !== homeCommunityId
    ) {
      healedStuckRef.current = true;
      returnToHomeCommunityAction({ userId: user.uid }).catch(console.error);
    }
  }, [user?.uid, userProfile, visitedCommunityId, homeCommunityId]);

  const handleReturnToHomeHub = async () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('visitedCommunityId');
      sessionStorage.removeItem('visitedCommunityName');
      window.dispatchEvent(new Event('community-change'));
    }
    setVisitedCommunityId(null);
    if (user?.uid) {
      await returnToHomeCommunityAction({ userId: user.uid }).catch(console.error);
    }
    router.refresh();
    window.location.reload();
  };

  const hasAccess = (permissions: any, activeRole: string, permissionKey: string) => {
    if (
      ['president', 'owner', 'admin', 'administrator'].includes(activeRole) ||
      ['owner', 'admin', 'administrator'].includes(userProfile?.accountType)
    ) {
        return true;
    }
    return !!permissions[permissionKey];
  };

  React.useEffect(() => {
    if (typeof window !== 'undefined' && !pathname?.startsWith('/demo')) {
      sessionStorage.removeItem('isDemoMode');
    }

    if (isUserLoading || profileLoading) {
      return;
    }

    if (!user) {
      window.location.href = '/';
      return;
    }

    if (userProfile) {
      const impersonating = (userProfile as any)?.impersonating;
      const communityId = impersonating?.communityId || userProfile.communityId;
      const communityRoleData = communityId ? userProfile.communityRoles?.[communityId] : null;
      
      const permissions = communityRoleData?.permissions || userProfile.permissions || {};
      const activeRole = communityRoleData?.role || userProfile.role;

      // Define all roles that should have access to the leader back office.
      const leaderRoles = [
        'president', 
        'owner', 
        'admin', 
        'administrator', 
        'vice-president', 
        'moderator',
        'editor',
        'reporter',
        'broadcaster'
      ];
      // Check if user has ANY leader-like role, primary or secondary, OR is platform owner/admin.
      let hasAnyLeaderRole = leaderRoles.includes(userProfile.role) || ['owner', 'admin', 'administrator'].includes(userProfile.accountType);
      if (!hasAnyLeaderRole && userProfile.communityRoles) {
        hasAnyLeaderRole = Object.values(userProfile.communityRoles).some((roleData: any) => leaderRoles.includes(roleData.role));
      }
      
      // Check for the back-office permission flag in primary or any secondary role.
      const hasPrimaryPermissionFlag = userProfile.permissions?.hasBackOfficeAccess === true;
      const hasSecondaryPermissionFlag = userProfile.communityRoles 
        ? Object.values(userProfile.communityRoles).some((roleData: any) => roleData.permissions?.hasBackOfficeAccess === true) 
        : false;

      // If user has no qualifying role OR permission flag, deny access.
      if (!hasAnyLeaderRole && !hasPrimaryPermissionFlag && !hasSecondaryPermissionFlag) {
        router.replace('/home');
        return;
      }

      // Enforce Onboarding & 14-day trial window ONLY for new trial leaders (leaves existing/legacy accounts untouched)
      const isPrimaryLeader = userProfile.role === 'president' || userProfile.role === 'leader';
      if (isPrimaryLeader && userProfile.onboardingCompleted !== true && userProfile.leaderTrialExpiresAt) {
          const rawExpiry = userProfile.leaderTrialExpiresAt;
          const expiresAtMs = typeof rawExpiry?.toDate === 'function'
            ? rawExpiry.toDate().getTime()
            : typeof rawExpiry?.seconds === 'number'
              ? rawExpiry.seconds * 1000
              : new Date(rawExpiry).getTime();

          if (!Number.isNaN(expiresAtMs) && Date.now() > expiresAtMs) {
              if (!revertingRef.current) {
                  revertingRef.current = true;
                  revertExpiredOrCancelledLeaderAction({ userId: user.uid, reason: 'expired' }).then(() => {
                      toast({
                          title: 'Leader Trial Expired',
                          description: 'Your 14-day leader registration window ended. Your account has been reverted to a Personal account.',
                          variant: 'destructive',
                      });
                      router.replace('/home');
                  });
              }
              return;
          }

          const hasSkipped = typeof window !== 'undefined' && sessionStorage.getItem('hasSkippedOnboarding') === 'true';
          if (!hasSkipped && pathname !== '/leader/onboarding') {
              router.replace('/leader/onboarding');
              return;
          }
      }
      
      if (pathname === '/leader/dashboard' && !hasAccess(permissions, activeRole, 'viewDashboard')) {
          const fallbackRoutes = [
              { path: '/leader/event-till', permission: 'operateEventTill' },
              { path: '/leader/pos-audit', permission: 'overseePosTracking' },
              { path: '/leader/reports', permission: 'viewReports' },
              { path: '/leader/members', permission: 'viewUsers' },
              { path: '/leader/news', permission: 'viewNewsManagement' },
          ];

          for (const route of fallbackRoutes) {
              if (hasAccess(permissions, activeRole, route.permission)) {
                  router.replace(route.path);
                  return;
              }
          }
           router.replace('/home');
      }
    }
  }, [user, userProfile, isUserLoading, profileLoading, router, pathname]);

  const isLoading = isUserLoading || profileLoading;

  if (isLoading) {
    return (
      <div className="flex h-screen w-full flex-col">
        <LeaderHeader />
        <main className="flex-1 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin" />
        </main>
        <Footer />
      </div>
    );
  }
  
  if (!userProfile) {
      return (
         <div className="flex h-screen w-full flex-col">
          <LeaderHeader />
          <main className="flex-1 flex items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
          </main>
          <Footer />
        </div>
      );
  }

  return (
    <div className="flex min-h-screen w-full flex-col">
      <LeaderHeader />
      {isVisitingAnotherCommunity ? (
        <div className="w-full bg-gradient-to-r from-amber-500 via-amber-500 to-orange-500 text-slate-950 border-b border-amber-600/40 px-4 py-2 shadow-xs">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <div className="flex items-center gap-2 font-semibold">
              <Compass className="h-4 w-4 shrink-0" />
              <Badge className="bg-slate-950 text-amber-300 hover:bg-slate-950 text-[10px] font-bold uppercase tracking-wider">
                Visiting Back Office
              </Badge>
              <span>
                You are visiting <strong>{activeCommunityDisplayName}</strong> — all back office tools on this page apply to this community.
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={handleReturnToHomeHub}
              className="h-7 text-xs font-bold bg-slate-950 text-white hover:bg-slate-800 gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Return to Home Hub
            </Button>
          </div>
        </div>
      ) : (
        <div className="w-full bg-gradient-to-r from-slate-900 via-teal-900 to-sky-900 text-white border-b border-teal-700/40 px-4 py-2 shadow-xs">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <div className="flex items-center gap-2 font-medium">
              <Crown className="h-4 w-4 text-amber-400 shrink-0" />
              <Badge className="bg-teal-500/25 hover:bg-teal-500/25 text-teal-100 border-teal-400/40 text-[10px] font-bold uppercase tracking-wider">
                Active Back Office
              </Badge>
              <span>
                Managing <strong className="font-black text-white">{activeCommunityDisplayName}</strong>
              </span>
            </div>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="h-7 text-xs font-semibold bg-white/10 border-white/25 text-white hover:bg-white/20 gap-1.5"
            >
              <Link href="/home">
                Public Hub <ExternalLink className="h-3 w-3" />
              </Link>
            </Button>
          </div>
        </div>
      )}
      <main className="flex-1 bg-background p-4 sm:p-6 lg:p-8">{children}</main>
      <BackToTopButton />
    </div>
  );
}
