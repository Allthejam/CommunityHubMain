
'use client';

import * as React from 'react';
import PostCard from '@/components/post-card'
import { Plus, Info } from 'lucide-react'
import type { Post } from '@/components/post-card';
import MainAppLayout from '../(main)/layout'
import { cn } from '@/lib/utils';
import { ReportItemForm } from '@/components/report-item-form'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useCollection, useFirestore, useUser, useMemoFirebase, useDoc } from '@/firebase';
import { collection, query, where, Timestamp, doc } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { type Item as LeaderItem } from '../leader/lost-and-found/page';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

import { getLostAndFoundAction, getLostAndFoundForCommunitiesAction } from '@/lib/actions/lostAndFoundActions';
import { useCommunityNetwork } from '@/hooks/use-community-network';
import { CommunityNetworkScopeBar, CollectiveCommunityFilterBar } from '@/components/community-network-banner';

type Item = Omit<LeaderItem, 'date'> & {
    date: any;
    reporterName: string;
    communityId: string;
};

function itemToPost(item: Item, originCommunityName?: string | null): Post {
    let dateStr = 'Recently';
    try {
        const raw = item.date;
        if (raw?.toDate) {
            dateStr = raw.toDate().toLocaleDateString();
        } else if (raw) {
            dateStr = new Date(raw).toLocaleDateString();
        }
    } catch (e) {}

    const isAnon = (item as any).isAnonymous === true;
    const authorDisplayName = isAnon ? 'Community Neighbor' : (item.reporterName || 'Community Member');

    return {
        id: item.id,
        author: authorDisplayName,
        authorId: (item as any).ownerId,
        authorAvatar: '',
        timestamp: dateStr,
        content: `${item.description}. Last seen near ${item.location}.`,
        image: item.image || null,
        likes: 0,
        comments: 0,
        status: item.status,
        communityId: item.communityId,
        originCommunityName: originCommunityName || null,
        isAnonymous: isAnon,
        itemDetails: {
            id: item.id,
            type: item.type,
            description: item.description,
            location: item.location,
            date: dateStr,
            ownerId: (item as any).ownerId,
            reporterName: item.reporterName,
            isAnonymous: isAnon,
        }
    } as any;
}

export function LostAndFoundContent() {
  const { user, isUserLoading } = useUser();
  const db = useFirestore();

  const isDemo = typeof window !== 'undefined' && (sessionStorage.getItem('isDemoMode') === 'true' || window.location.pathname.startsWith('/demo'));
  const userProfileRef = useMemoFirebase(() => (user ? doc(db, 'users', user.uid) : null), [user, db]);
  const { data: userProfile, isLoading: profileLoading } = useDoc(userProfileRef);
  const communityId = isDemo ? '9ayHMyZf4SRw2gof1AM9' : ((typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityId') : null) || userProfile?.primaryHomeCommunityId || userProfile?.homeCommunityId || userProfile?.communityId || 'N3SarfGXPLxBI7XcsinX');
  const { isCollectiveView, effectiveCommunityIds, memberCommunities, getCommunityLocatedLabel, networkName } = useCommunityNetwork(communityId);
  const [selectedCommunityIds, setSelectedCommunityIds] = React.useState<string[]>([]);

  React.useEffect(() => {
    setSelectedCommunityIds([]);
  }, [networkName, isCollectiveView]);
  
  const [demoItems, setDemoItems] = React.useState<Item[]>([]);
  const [demoLoading, setDemoLoading] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<'lost' | 'found'>('lost');
  const [refreshNonce, setRefreshNonce] = React.useState(0);
  const [serverFetchedItems, setServerFetchedItems] = React.useState<Item[]>([]);
  const [serverLoading, setServerLoading] = React.useState(false);

  // Single-field communityId query so Firestore never requires a composite index
  const communityItemsQuery = useMemoFirebase(() => {
    if (!communityId || !db || isDemo || effectiveCommunityIds.length === 0) return null;
    if (isCollectiveView && effectiveCommunityIds.length > 1) {
      return query(
        collection(db, 'lostAndFound'),
        where('communityId', 'in', effectiveCommunityIds)
      );
    }
    return query(
      collection(db, 'lostAndFound'),
      where('communityId', '==', communityId)
    );
  }, [communityId, db, isDemo, isCollectiveView, effectiveCommunityIds]);

  const { data: rawCommunityItems, isLoading: activeLoading } = useCollection<Item>(communityItemsQuery);

  const effectiveIdsKey = React.useMemo(
    () => [...effectiveCommunityIds].filter(Boolean).sort().join(','),
    [effectiveCommunityIds]
  );

  React.useEffect(() => {
    if (isDemo) return;
    const cleanIds = effectiveIdsKey ? effectiveIdsKey.split(',').filter(Boolean) : [];
    if (cleanIds.length === 0) {
      setServerFetchedItems([]);
      return;
    }

    let cancelled = false;
    setServerLoading(true);
    getLostAndFoundForCommunitiesAction(cleanIds)
      .then((res) => {
        if (!cancelled && res.success && Array.isArray(res.data)) {
          setServerFetchedItems(res.data as Item[]);
        }
      })
      .catch((err) => {
        console.warn('Could not load server lost & found items:', err);
      })
      .finally(() => {
        if (!cancelled) setServerLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isDemo, effectiveIdsKey, refreshNonce]);

  const loadDemoItems = React.useCallback(async () => {
    if (!isDemo || !communityId) return;
    setDemoLoading(true);

    let localItems: Item[] = [];
    if (typeof window !== 'undefined') {
      try {
        const cached = sessionStorage.getItem(`demo_lost_found_${communityId}`) || localStorage.getItem(`demo_lost_found_${communityId}`);
        if (cached) localItems = JSON.parse(cached);
      } catch (e) {}
    }

    const res = await getLostAndFoundAction(communityId);
    let serverItems: Item[] = [];
    if (res.success && res.data) {
      serverItems = res.data.map(item => ({
        id: item.id,
        type: item.type,
        description: item.description,
        location: item.location,
        date: item.date,
        image: item.image,
        ownerId: item.ownerId,
        communityId: item.communityId,
        reporterName: item.reporterName || 'Resident',
        status: item.status || 'active',
      }));
    }

    const combined = [...localItems];
    for (const s of serverItems) {
      if (!combined.some(c => c.id === s.id)) {
        combined.push(s);
      }
    }
    setDemoItems(combined);
    setDemoLoading(false);
  }, [communityId, isDemo]);

  React.useEffect(() => {
    if (isDemo) {
      loadDemoItems();
    }
  }, [isDemo, loadDemoItems]);

  React.useEffect(() => {
    const handleUpdate = () => {
      if (isDemo) loadDemoItems();
    };
    window.addEventListener('demo_lost_found_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('demo_lost_found_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [isDemo, loadDemoItems]);

  const allItems = React.useMemo(() => {
    if (isDemo) return demoItems;

    const byId = new Map<string, Item>();
    for (const item of serverFetchedItems || []) {
      byId.set(item.id, item);
    }
    for (const item of rawCommunityItems || []) {
      byId.set(item.id, item);
    }

    const twentyEightDaysAgo = new Date();
    twentyEightDaysAgo.setDate(twentyEightDaysAgo.getDate() - 28);

    return Array.from(byId.values()).filter((item) => {
      const st = String(item.status || 'active');
      const isVisible =
        st === 'active' ||
        ((st === 'pending_approval' || st === 'new') && user?.uid && (item as any).ownerId === user.uid);
      if (!isVisible) return false;

      try {
        const rawDate = item.date || (item as any).createdAt;
        if (!rawDate) return true;
        const itemDate = rawDate?.toDate
          ? rawDate.toDate()
          : typeof rawDate?._seconds === 'number'
            ? new Date(rawDate._seconds * 1000)
            : new Date(rawDate);
        if (isNaN(itemDate.getTime())) return true;
        return itemDate >= twentyEightDaysAgo;
      } catch {
        return true;
      }
    });
  }, [isDemo, demoItems, serverFetchedItems, rawCommunityItems, user?.uid]);

  const communityItemCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of allItems || []) {
      if (item.communityId) {
        counts[item.communityId] = (counts[item.communityId] || 0) + 1;
      }
    }
    return counts;
  }, [allItems]);

  const filteredItems = React.useMemo(() => {
    if (!isCollectiveView || selectedCommunityIds.length === 0) return allItems;
    return (allItems || []).filter((item) => item.communityId && selectedCommunityIds.includes(item.communityId));
  }, [allItems, isCollectiveView, selectedCommunityIds]);

  const loading = isDemo
    ? demoLoading
    : (isUserLoading || profileLoading || activeLoading || serverLoading) && allItems.length === 0;

  const lostPosts = filteredItems?.filter(item => item.type === 'lost').map(item => itemToPost(item, isCollectiveView ? getCommunityLocatedLabel(item.communityId) : null)) || [];
  const foundPosts = filteredItems?.filter(item => item.type === 'found').map(item => itemToPost(item, isCollectiveView ? getCommunityLocatedLabel(item.communityId) : null)) || [];

  return (
    <div className="space-y-8">
      {/* Amber & Indigo Shimmering Hero Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-amber-500/15 via-rose-500/15 to-indigo-500/15 border border-amber-500/20 p-6 md:p-10 shadow-lg backdrop-blur-sm">
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-amber-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-background/80 backdrop-blur-md border border-amber-500/30 text-xs font-semibold text-amber-600 dark:text-amber-400 shadow-xs">
              <Info className="h-3.5 w-3.5" />
              <span>Community Helper & Recovery</span>
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight font-headline">
              <span className="bg-gradient-to-r from-amber-600 via-rose-600 to-indigo-600 dark:from-amber-400 dark:via-rose-400 dark:to-indigo-400 bg-clip-text text-transparent">
                Lost & Found
              </span>
            </h1>

            <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
              {isCollectiveView && networkName
                ? `Report lost pets, keys, or belongings, and browse items found across all communities in ${networkName}.`
                : 'Report lost pets, keys, or belongings, and browse items found by helpful neighbors across your community.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <div className="p-4 rounded-2xl bg-background/80 backdrop-blur-md border border-border/80 shadow-xs flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400">
                <Info className="h-6 w-6" />
              </div>
              <div>
                <div className="text-xl font-bold">{lostPosts.length}</div>
                <div className="text-xs text-muted-foreground">Lost Items</div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-background/80 backdrop-blur-md border border-border/80 shadow-xs flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <Plus className="h-6 w-6" />
              </div>
              <div>
                <div className="text-xl font-bold">{foundPosts.length}</div>
                <div className="text-xs text-muted-foreground">Found Items</div>
              </div>
            </div>

            <ReportItemForm
              activeCommunityId={communityId}
              onReported={(createdItem, reportedType) => {
                if (reportedType) {
                  setActiveTab(reportedType);
                }
                if (createdItem && !isDemo) {
                  setServerFetchedItems((prev) => [
                    createdItem as Item,
                    ...prev.filter((i) => i.id !== createdItem.id),
                  ]);
                }
                setRefreshNonce((n) => n + 1);
              }}
            />
          </div>
        </div>
      </div>

      <CommunityNetworkScopeBar communityId={communityId} />

      <CollectiveCommunityFilterBar
        isCollectiveView={isCollectiveView}
        networkName={networkName}
        memberCommunities={memberCommunities}
        selectedCommunityIds={selectedCommunityIds}
        onChangeSelectedCommunityIds={setSelectedCommunityIds}
        itemCountsByCommunityId={communityItemCounts}
      />

      <Alert className="bg-amber-50/50 border-amber-200/60 dark:bg-amber-950/20 dark:border-amber-900/50">
        <Info className="h-4 w-4 text-amber-600 dark:text-amber-400" />
        <AlertTitle className="text-amber-800 dark:text-amber-300 font-semibold">Post Auto-Removal Notice</AlertTitle>
        <AlertDescription className="text-amber-700/90 dark:text-amber-400/90 text-sm">
          To keep the board clean, all reports are automatically removed 28 days (4 weeks) after the reported date unless resolved sooner.
        </AlertDescription>
      </Alert>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'lost' | 'found')} className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger
            value="lost"
            className="data-[state=active]:bg-red-100 data-[state=active]:text-red-700 data-[state=active]:font-bold data-[state=active]:shadow-inner dark:data-[state=active]:bg-red-900/50 dark:data-[state=active]:text-red-200"
          >
            Lost Items
          </TabsTrigger>
          <TabsTrigger
            value="found"
            className="data-[state=active]:bg-blue-100 data-[state=active]:text-blue-700 data-[state=active]:font-bold data-[state=active]:shadow-inner dark:data-[state=active]:bg-blue-900/50 dark:data-[state=active]:text-blue-200"
          >
            Found Items
          </TabsTrigger>
        </TabsList>
        <TabsContent value="lost" className="mt-6">
            {loading ? (
              <div className="flex justify-center items-center h-48"><Loader2 className="animate-spin h-8 w-8" /></div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {lostPosts.length > 0 ? lostPosts.map(post => <PostCard key={`lost-${post.id}`} post={post} />) : <p className="col-span-full text-center text-muted-foreground">No lost items reported.</p>}
              </div>
            )}
        </TabsContent>
        <TabsContent value="found" className="mt-6">
             {loading ? (
              <div className="flex justify-center items-center h-48"><Loader2 className="animate-spin h-8 w-8" /></div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {foundPosts.length > 0 ? foundPosts.map(post => <PostCard key={`found-${post.id}`} post={post} />) : <p className="col-span-full text-center text-muted-foreground">No found items reported.</p>}
              </div>
            )}
        </TabsContent>
      </Tabs>
    </div>
  )
}


export default function LostAndFoundPage() {
    const [isDemo, setIsDemo] = React.useState(false);

    React.useEffect(() => {
        if (typeof window !== 'undefined' && window.location.pathname.startsWith('/demo')) {
            setIsDemo(true);
        }
    }, []);

    const content = <LostAndFoundContent />;

    if (isDemo) {
        return content;
    }

    return (
        <MainAppLayout>
            {content}
        </MainAppLayout>
    );
}
