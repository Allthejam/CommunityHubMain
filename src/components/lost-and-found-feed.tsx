
'use client';
import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from './ui/card';
import { lostItems as mockLostItems, foundItems as mockFoundItems } from '@/lib/mock-data';
import { Button } from './ui/button';
import Link from 'next/link';
import { Search, Package, Loader2 } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where } from 'firebase/firestore';
import type { Item as LostFoundItem } from '@/app/leader/lost-and-found/page';
import { useCommunityNetwork } from '@/hooks/use-community-network';
import { NetworkOriginBadge } from './community-network-banner';

export function LostAndFoundFeed({ communityId }: { communityId: string | null }) {
  const db = useFirestore();
  const { isCollectiveView, effectiveCommunityIds, getCommunityName } = useCommunityNetwork(communityId);

  const itemsQuery = useMemoFirebase(() => {
    if (!communityId || !db || effectiveCommunityIds.length === 0) return null;
    if (isCollectiveView && effectiveCommunityIds.length > 1) {
      return query(
        collection(db, "lostAndFound"),
        where("communityId", "in", effectiveCommunityIds)
      );
    }
    return query(
        collection(db, "lostAndFound"),
        where("communityId", "==", communityId),
        where("status", "==", "active")
    );
  }, [db, communityId, isCollectiveView, effectiveCommunityIds]);
  
  const { data: rawLiveItems, isLoading: itemsLoading } = useCollection<LostFoundItem>(itemsQuery);
  const liveItems = React.useMemo(
    () => (rawLiveItems || []).filter((i: any) => !i.status || i.status === "active"),
    [rawLiveItems]
  );

  const twentyEightDaysAgo = new Date();
  twentyEightDaysAgo.setDate(twentyEightDaysAgo.getDate() - 28);

  const hasLiveData = liveItems && liveItems.length > 0;

  const lostItems = hasLiveData
    ? liveItems.filter(item => {
        if (item.type !== 'lost') return false;
        try {
          const rawDate = item.date || (item as any).createdAt;
          if (!rawDate) return false;
          const itemDate = rawDate?.toDate ? rawDate.toDate() : new Date(rawDate);
          if (isNaN(itemDate.getTime())) return false;
          return itemDate >= twentyEightDaysAgo;
        } catch {
          return false;
        }
      })
    : mockLostItems.map(item => ({...item, name: item.description}));

  const foundItems = hasLiveData
    ? liveItems.filter(item => {
        if (item.type !== 'found') return false;
        try {
          const rawDate = item.date || (item as any).createdAt;
          if (!rawDate) return false;
          const itemDate = rawDate?.toDate ? rawDate.toDate() : new Date(rawDate);
          if (isNaN(itemDate.getTime())) return false;
          return itemDate >= twentyEightDaysAgo;
        } catch {
          return false;
        }
      })
    : mockFoundItems.map(item => ({...item, name: item.description}));
    
  if (itemsLoading) {
    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Search className="h-6 w-6" />
                    Lost & Found
                </CardTitle>
                <CardDescription>Help reconnect lost items with their owners.</CardDescription>
            </CardHeader>
            <CardContent className="h-48 flex justify-center items-center">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </CardContent>
        </Card>
    );
  }

  if (lostItems.length === 0 && foundItems.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
            <Search className="h-6 w-6" />
            Lost & Found
        </CardTitle>
        <CardDescription>Help reconnect lost items with their owners.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid md:grid-cols-2 gap-8">
            <div>
                <h3 className="font-semibold mb-4 flex items-center gap-2 text-destructive">
                    <Search className="h-5 w-5" />
                    Recently Lost
                </h3>
                <div className="space-y-4">
                    {lostItems.slice(0, 3).map(item => (
                        <div key={item.id} className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="font-medium">{(item as any).name || item.description}</p>
                                  <NetworkOriginBadge communityName={getCommunityName((item as any).communityId)} show={isCollectiveView} />
                                </div>
                                <p className="text-sm text-muted-foreground">{(item as any).location}</p>
                            </div>
                            <Button asChild variant="secondary" size="sm" className="shrink-0">
                                <Link href={`/lost-and-found`}>Details</Link>
                            </Button>
                        </div>
                    ))}
                     {lostItems.length === 0 && <p className="text-sm text-muted-foreground">No lost items reported.</p>}
                </div>
            </div>
            <div>
                <h3 className="font-semibold mb-4 flex items-center gap-2 text-green-600">
                    <Package className="h-5 w-5" />
                    Recently Found
                </h3>
                 <div className="space-y-4">
                    {foundItems.slice(0, 3).map(item => (
                        <div key={item.id} className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="font-medium">{(item as any).name || item.description}</p>
                                  <NetworkOriginBadge communityName={getCommunityName((item as any).communityId)} show={isCollectiveView} />
                                </div>
                                <p className="text-sm text-muted-foreground">{(item as any).location}</p>
                            </div>
                             <Button asChild variant="secondary" size="sm" className="shrink-0">
                                <Link href={`/lost-and-found`}>Details</Link>
                            </Button>
                        </div>
                    ))}
                    {foundItems.length === 0 && <p className="text-sm text-muted-foreground">No found items reported.</p>}
                </div>
            </div>
        </div>
      </CardContent>
    </Card>
  );
}
