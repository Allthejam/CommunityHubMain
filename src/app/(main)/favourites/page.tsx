'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { format, formatDistanceToNow } from 'date-fns';
import {
  Heart,
  Plus,
  Compass,
  Clock,
  Sun,
  Construction,
  GraduationCap,
  Megaphone,
  Calendar as CalendarIcon,
  Newspaper,
  Store,
  Briefcase,
  Trash2,
  RefreshCw,
  Loader2,
  Siren,
  AlertTriangle,
  Network,
  Home as HomeIcon,
  MapPin,
  ArrowRight,
} from 'lucide-react';
import { useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { clearVisitedCommunity } from '@/hooks/use-active-community-id';
import { formatCommunityShortTitle } from '@/lib/community-settlement';
import {
  getFavouriteCommunitiesPulseAction,
  recordCommunityVisitAction,
  type FavouriteCommunityPulseItem,
} from '@/lib/actions/favouriteCommunitiesActions';
import {
  updateUserFavouriteCommunitiesAction,
  returnToHomeCommunityAction,
} from '@/lib/actions/userActions';
import {
  CommunitySelector,
  type CommunitySelection,
} from '@/components/community-selector';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';

const MAX_FAVOURITES = 8;
const BULLETIN_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

type CachedBulletin = {
  fetchedAtMs: number;
  weatherLine: string;
  roadsLine: string;
  schoolLines: string[];
  leaderNotices: Array<{ id: string; title: string; message: string; linkUrl?: string }>;
};

function FavouriteBulletinSnippet({
  userId,
  communityId,
  refreshKey,
}: {
  userId: string;
  communityId: string;
  refreshKey: number;
}) {
  const [bulletin, setBulletin] = React.useState<CachedBulletin | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    if (!userId || !communityId) return;
    let cancelled = false;
    const todayKey = new Date().toISOString().slice(0, 10);
    const cacheKey = `mch_fav_bulletin_${todayKey}_${communityId}`;

    if (refreshKey === 0 && typeof window !== 'undefined') {
      try {
        const raw = sessionStorage.getItem(cacheKey);
        if (raw) {
          const parsed: CachedBulletin = JSON.parse(raw);
          if (Date.now() - parsed.fetchedAtMs < BULLETIN_CACHE_TTL_MS) {
            setBulletin(parsed);
            setLoading(false);
            return;
          }
        }
      } catch {
        // ignore cache error
      }
    }

    setLoading(true);
    fetch(
      `/api/cron/daily-briefing?userId=${encodeURIComponent(
        userId
      )}&communityId=${encodeURIComponent(communityId)}`,
      { cache: 'no-store' }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.success) {
          const entry: CachedBulletin = {
            fetchedAtMs: Date.now(),
            weatherLine: data.weatherLine || 'Local forecast unavailable right now.',
            roadsLine: data.roadsLine || 'No major trunk road disruptions reported nearby.',
            schoolLines: Array.isArray(data.schoolLines) ? data.schoolLines : [],
            leaderNotices: Array.isArray(data.leaderNotices) ? data.leaderNotices : [],
          };
          setBulletin(entry);
          if (typeof window !== 'undefined') {
            try {
              sessionStorage.setItem(cacheKey, JSON.stringify(entry));
            } catch {
              // ignore storage quota
            }
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId, communityId, refreshKey]);

  return (
    <div className="rounded-xl border border-amber-200/70 dark:border-amber-800/50 bg-gradient-to-br from-amber-50/70 via-background to-sky-50/40 dark:from-amber-950/20 dark:via-slate-950 dark:to-sky-950/20 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
          <Sun className="h-3.5 w-3.5 text-amber-500" />
          Today&apos;s Daily Bulletin
        </span>
        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-600" />}
      </div>

      {loading && !bulletin ? (
        <div className="space-y-1.5 text-xs text-muted-foreground">
          <div className="h-3.5 w-4/5 rounded bg-muted animate-pulse" />
          <div className="h-3.5 w-3/4 rounded bg-muted animate-pulse" />
          <div className="h-3.5 w-2/3 rounded bg-muted animate-pulse" />
        </div>
      ) : bulletin ? (
        <div className="space-y-2 text-xs leading-snug">
          <div className="flex items-start gap-2">
            <Sun className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
            <span className="text-foreground/90">{bulletin.weatherLine}</span>
          </div>
          <div className="flex items-start gap-2">
            <Construction className="h-3.5 w-3.5 text-orange-600 shrink-0 mt-0.5" />
            <span className="text-muted-foreground line-clamp-2">{bulletin.roadsLine}</span>
          </div>
          {bulletin.schoolLines[0] && (
            <div className="flex items-start gap-2">
              <GraduationCap className="h-3.5 w-3.5 text-indigo-600 shrink-0 mt-0.5" />
              <span className="text-muted-foreground line-clamp-2">{bulletin.schoolLines[0]}</span>
            </div>
          )}
          {bulletin.leaderNotices[0] && (
            <div className="flex items-start gap-2 pt-1 border-t border-amber-200/50 dark:border-amber-800/40">
              <Megaphone className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
              <span className="font-medium text-emerald-900 dark:text-emerald-300 line-clamp-2">
                {bulletin.leaderNotices[0].title}: {bulletin.leaderNotices[0].message}
              </span>
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Live morning bulletin unavailable right now — visit the hub for full local updates.
        </p>
      )}
    </div>
  );
}

export default function FavouriteCommunitiesPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const { toast } = useToast();

  const [items, setItems] = React.useState<FavouriteCommunityPulseItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshKey, setRefreshKey] = React.useState(0);
  const [removingId, setRemovingId] = React.useState<string | null>(null);
  const [visitingId, setVisitingId] = React.useState<string | null>(null);

  // Add Favourite Dialog state
  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [selection, setSelection] = React.useState<CommunitySelection | null>(null);
  const [isLocVerified, setIsLocVerified] = React.useState(false);
  const [isAdding, setIsAdding] = React.useState(false);

  const activeVisitedId =
    typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityId') : null;

  const loadFavourites = React.useCallback(async () => {
    if (!user?.uid) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const res = await getFavouriteCommunitiesPulseAction({ userId: user.uid });
    if (res.success) {
      setItems(res.items);
    } else {
      toast({
        title: 'Error loading favourites',
        description: res.error || 'Please try again.',
        variant: 'destructive',
      });
    }
    setLoading(false);
  }, [user?.uid, toast]);

  React.useEffect(() => {
    if (!isUserLoading) {
      loadFavourites();
    }
  }, [isUserLoading, loadFavourites]);

  const isAtLimit = items.length >= MAX_FAVOURITES;

  const handleAddFavourite = async () => {
    if (!user?.uid || !selection?.community || selection.community === 'other') {
      toast({
        title: 'Select a Community',
        description: 'Please choose a community to add to your favourites.',
        variant: 'destructive',
      });
      return;
    }
    if (items.some((i) => i.id === selection.community)) {
      toast({
        title: 'Already Saved',
        description: 'That community is already in your favourites list.',
      });
      setIsAddOpen(false);
      return;
    }
    if (isAtLimit) {
      toast({
        title: `Limit of ${MAX_FAVOURITES} Reached`,
        description: `Please remove one favourite community first before adding a new one.`,
        variant: 'destructive',
      });
      return;
    }

    setIsAdding(true);
    const res = await updateUserFavouriteCommunitiesAction({
      userId: user.uid,
      communityId: selection.community,
      isFavourited: false,
    });
    setIsAdding(false);

    if (res.success) {
      toast({
        title: '❤️ Added to Favourites',
        description: 'Community added to your watchlist.',
      });
      setIsAddOpen(false);
      setSelection(null);
      loadFavourites();
    } else {
      toast({
        title: 'Could Not Add Favourite',
        description: res.error || 'Failed to add community.',
        variant: 'destructive',
      });
    }
  };

  const handleRemoveFavourite = async (comm: FavouriteCommunityPulseItem) => {
    if (!user?.uid) return;
    setRemovingId(comm.id);
    const res = await updateUserFavouriteCommunitiesAction({
      userId: user.uid,
      communityId: comm.id,
      isFavourited: true,
    });
    setRemovingId(null);
    if (res.success) {
      setItems((prev) => prev.filter((i) => i.id !== comm.id));
      toast({
        title: 'Removed from Favourites',
        description: `${comm.name} removed (${Math.max(0, items.length - 1)}/${MAX_FAVOURITES} slots used).`,
      });
    } else {
      toast({
        title: 'Error',
        description: res.error || 'Could not remove favourite.',
        variant: 'destructive',
      });
    }
  };

  const handleVisitCommunity = async (comm: FavouriteCommunityPulseItem) => {
    if (!user?.uid) return;
    setVisitingId(comm.id);

    if (comm.isHomeCommunity) {
      clearVisitedCommunity();
      await returnToHomeCommunityAction({ userId: user.uid }).catch(() => {});
      recordCommunityVisitAction({ userId: user.uid, communityId: comm.id }).catch(() => {});
      router.push('/home');
      return;
    }

    if (typeof window !== 'undefined') {
      sessionStorage.setItem('visitedCommunityId', comm.id);
      sessionStorage.setItem('visitedCommunityName', comm.name);
      window.dispatchEvent(new Event('community-change'));
    }
    recordCommunityVisitAction({ userId: user.uid, communityId: comm.id }).catch(() => {});
    window.location.href = `/home?community=${encodeURIComponent(comm.id)}`;
  };

  const formatLastVisited = (comm: FavouriteCommunityPulseItem) => {
    if (activeVisitedId && activeVisitedId === comm.id) {
      return { label: 'Currently Visiting', highlight: 'visiting' as const };
    }
    if (comm.isHomeCommunity && !activeVisitedId) {
      return { label: 'Active Home Hub', highlight: 'home' as const };
    }
    if (!comm.lastVisitedIso) {
      return { label: 'Not visited recently', highlight: 'none' as const };
    }
    try {
      const dt = new Date(comm.lastVisitedIso);
      if (isNaN(dt.getTime())) return { label: 'Not visited recently', highlight: 'none' as const };
      return {
        label: `Visited ${formatDistanceToNow(dt, { addSuffix: true })}`,
        highlight: 'recent' as const,
      };
    } catch {
      return { label: 'Not visited recently', highlight: 'none' as const };
    }
  };

  if (isUserLoading || loading) {
    return (
      <div className="flex flex-col items-center justify-center h-96 gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-rose-500" />
        <p className="text-sm text-muted-foreground">Loading your Favourite Communities watchlist...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <Heart className="h-12 w-12 text-rose-500 mx-auto" />
        <h1 className="text-2xl font-bold">Sign In to View Favourite Communities</h1>
        <p className="text-sm text-muted-foreground">
          Save up to {MAX_FAVOURITES} towns or villages to monitor their daily morning bulletins,
          roadworks, school holidays, and local events in one place.
        </p>
        <Button asChild>
          <Link href="/">Sign In</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8 container max-w-6xl mx-auto px-4 py-6">
      {/* Hero Watchlist Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-rose-500/15 via-amber-500/10 to-teal-500/15 border border-rose-500/25 p-6 md:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-background/85 border border-rose-500/30 text-xs font-bold text-rose-600 dark:text-rose-400">
                <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
                <span>Multi-Community Watchlist</span>
              </div>

              <Badge
                variant="outline"
                className={
                  isAtLimit
                    ? 'border-amber-400 bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200 font-bold text-xs'
                    : 'border-teal-400/60 bg-teal-50 text-teal-800 dark:bg-teal-950/50 dark:text-teal-200 font-bold text-xs'
                }
              >
                {items.length} / {MAX_FAVOURITES} Favourites Saved
              </Badge>
            </div>

            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight font-headline">
              Favourite Communities
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Keep an eye on up to {MAX_FAVOURITES} communities you care about — where you commute,
              where family live, or neighbouring hubs — with live Daily Morning Bulletins,
              emergency alerts, upcoming events, and your visit history at a glance.
            </p>
            {isAtLimit && (
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                You have reached the maximum of {MAX_FAVOURITES} favourite communities. Remove one
                below whenever you want to swap in a different community.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {items.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setRefreshKey((k) => k + 1);
                  loadFavourites();
                }}
                className="bg-background/85 font-semibold"
              >
                <RefreshCw className="h-4 w-4 mr-1.5" />
                Refresh Live Info
              </Button>
            )}

            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
              <DialogTrigger asChild>
                <Button
                  type="button"
                  disabled={isAtLimit}
                  className="bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-700 hover:to-amber-700 text-white font-bold shadow-sm"
                >
                  <Plus className="h-4 w-4 mr-1.5" />
                  {isAtLimit ? `Limit Reached (${MAX_FAVOURITES}/${MAX_FAVOURITES})` : 'Add Favourite Community'}
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-lg grid grid-rows-[auto,minmax(0,1fr),auto] p-0 max-h-[90vh] overflow-hidden">
                <DialogHeader className="bg-gradient-to-r from-slate-900 via-rose-900 to-amber-800 text-white p-6 text-left">
                  <DialogTitle className="text-xl font-black text-white flex items-center gap-2">
                    <Heart className="h-5 w-5 fill-rose-400 text-rose-400" />
                    Add a Favourite Community ({items.length}/{MAX_FAVOURITES})
                  </DialogTitle>
                  <DialogDescription className="text-rose-100/90 text-xs pt-1">
                    Choose a community to add to your live watchlist. You can save up to{' '}
                    {MAX_FAVOURITES} communities at any time.
                  </DialogDescription>
                </DialogHeader>
                <ScrollArea className="h-auto">
                  <div className="p-6">
                    <CommunitySelector
                      selection={selection}
                      onSelectionChange={setSelection}
                      isLocationVerified={isLocVerified}
                      onVerificationChange={setIsLocVerified}
                      allowCreation={false}
                    />
                  </div>
                </ScrollArea>
                <DialogFooter className="px-6 py-4 border-t bg-muted/30">
                  <DialogClose asChild>
                    <Button variant="outline">Cancel</Button>
                  </DialogClose>
                  <Button
                    type="button"
                    onClick={handleAddFavourite}
                    disabled={
                      isAdding || !selection?.community || selection.community === 'other'
                    }
                    className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
                  >
                    {isAdding && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    Save to Favourites
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {items.length === 0 ? (
        <Card className="border-dashed py-12">
          <CardContent className="flex flex-col items-center text-center space-y-4 max-w-md mx-auto">
            <div className="h-14 w-14 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
              <Heart className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold">No Favourite Communities Saved Yet</h2>
              <p className="text-sm text-muted-foreground">
                Add up to {MAX_FAVOURITES} towns or villages to see their daily weather, roadworks,
                school holiday status, and local events side-by-side.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Button
                type="button"
                onClick={() => setIsAddOpen(true)}
                className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Add Your First Favourite
              </Button>
              <Button asChild variant="outline">
                <Link href="/communities">
                  <MapPin className="h-4 w-4 mr-1.5" />
                  Explore Community Map
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        /* 2-Column Responsive Watchlist Grid (up to 8 cards = 4 clean rows on desktop) */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {items.map((comm) => {
            const visitInfo = formatLastVisited(comm);
            const displayTitle = formatCommunityShortTitle(comm.name, comm.settlementType);
            const topAlert = comm.activeAlerts[0];

            return (
              <Card
                key={comm.id}
                className="flex flex-col justify-between overflow-hidden border shadow-xs hover:shadow-md transition-shadow"
              >
                <div>
                  {/* Optional Active Emergency / Urgent Banner */}
                  {topAlert && (
                    <div
                      className={
                        topAlert.type === 'Emergency'
                          ? 'bg-red-600 text-white px-4 py-2 text-xs font-bold flex items-center gap-2'
                          : 'bg-amber-500 text-slate-950 px-4 py-2 text-xs font-bold flex items-center gap-2'
                      }
                    >
                      {topAlert.type === 'Emergency' ? (
                        <Siren className="h-4 w-4 shrink-0 animate-pulse" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                      )}
                      <span className="truncate">
                        {topAlert.type.toUpperCase()}: {topAlert.title}
                      </span>
                    </div>
                  )}

                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <CardTitle className="text-xl font-extrabold tracking-tight">
                            {displayTitle}
                          </CardTitle>
                          {comm.isHomeCommunity && (
                            <Badge className="bg-indigo-600 text-white text-[10px] py-0">
                              <HomeIcon className="h-2.5 w-2.5 mr-1" />
                              Home
                            </Badge>
                          )}
                          {comm.communityNetworkName && (
                            <Badge
                              variant="outline"
                              className="text-[10px] border-teal-400/60 text-teal-700 dark:text-teal-300 bg-teal-50/60 dark:bg-teal-950/30 gap-1"
                            >
                              <Network className="h-2.5 w-2.5" />
                              {comm.communityNetworkName}
                            </Badge>
                          )}
                        </div>
                        <CardDescription className="text-xs flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                          <span className="truncate">
                            {[comm.region, comm.state].filter(Boolean).join(', ') ||
                              'Registered Community Hub'}
                          </span>
                        </CardDescription>
                      </div>

                      {/* Last Visited Pill */}
                      <Badge
                        variant="secondary"
                        className={
                          visitInfo.highlight === 'visiting'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 text-[11px] shrink-0'
                            : visitInfo.highlight === 'home'
                            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 text-[11px] shrink-0'
                            : 'text-[11px] shrink-0 font-medium'
                        }
                      >
                        <Clock className="h-3 w-3 mr-1" />
                        {visitInfo.label}
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3.5 pb-4">
                    {/* Parallel Streaming Daily Morning Bulletin */}
                    <FavouriteBulletinSnippet
                      userId={user.uid}
                      communityId={comm.id}
                      refreshKey={refreshKey}
                    />

                    {/* Community Activity Snippets */}
                    <div className="rounded-xl border bg-muted/25 p-3.5 space-y-2 text-xs">
                      <div className="flex items-start gap-2">
                        <CalendarIcon className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="font-semibold text-foreground">Next Event: </span>
                          {comm.nextEvent ? (
                            <span className="text-muted-foreground">
                              {comm.nextEvent.title} (
                              {format(new Date(comm.nextEvent.dateIso), 'EEE d MMM')})
                            </span>
                          ) : (
                            <span className="text-muted-foreground">
                              No upcoming events scheduled
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-start gap-2">
                        <Newspaper className="h-3.5 w-3.5 text-teal-600 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="font-semibold text-foreground">Latest News: </span>
                          {comm.latestNews ? (
                            <span className="text-muted-foreground line-clamp-1">
                              {comm.latestNews.title}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">No recent news articles</span>
                          )}
                        </div>
                      </div>

                      {/* Quick Counts Strip */}
                      <div className="flex flex-wrap items-center gap-3 pt-2 border-t text-[11px] font-semibold text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Store className="h-3 w-3 text-emerald-600" />
                          {comm.counts.businesses} Businesses
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <CalendarIcon className="h-3 w-3 text-indigo-600" />
                          {comm.counts.events} Upcoming Events
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Briefcase className="h-3 w-3 text-amber-600" />
                          {comm.counts.jobs} Active Jobs
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </div>

                <CardFooter className="pt-3 border-t bg-muted/15 flex items-center justify-between gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={visitingId === comm.id}
                    onClick={() => handleVisitCommunity(comm)}
                    className="bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-700 hover:to-sky-700 text-white font-bold flex-1"
                  >
                    {visitingId === comm.id ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Compass className="h-4 w-4 mr-2" />
                    )}
                    {comm.isHomeCommunity ? 'Open Home Hub' : `Visit ${comm.name}`}
                    <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={removingId === comm.id}
                    onClick={() => handleRemoveFavourite(comm)}
                    className="text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
                    title="Remove from Favourite Communities"
                  >
                    {removingId === comm.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
