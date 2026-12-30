
'use client';
import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from './ui/card';
import { Button } from './ui/button';
import Link from 'next/link';
import { ShoppingCart, Loader2 } from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import { useCommunityNetwork, useMultiCommunitySubcollection } from '@/hooks/use-community-network';
import { NetworkOriginBadge } from './community-network-banner';
import { getMarketplaceListingsForCommunitiesAction } from '@/lib/actions/marketplaceActions';

type MarketplaceItem = {
    id: string;
    title: string;
    price?: number;
    listingType: 'For Sale' | 'To Swap' | 'Free' | 'Looking For';
    expiresAt: Timestamp | string | null;
    createdAt?: any;
    status?: string;
    communityId?: string;
}

export function BuySwapSellFeed({ communityId }: { communityId: string | null }) {
  const { isCollectiveView, effectiveCommunityIds, getCommunityLocatedLabel } = useCommunityNetwork(communityId);
  const { data: items, isLoading: itemsLoading } = useMultiCommunitySubcollection<MarketplaceItem>(
    effectiveCommunityIds,
    'marketplace',
    undefined,
    Boolean(communityId)
  );
  const [serverItems, setServerItems] = React.useState<MarketplaceItem[]>([]);
  const [serverLoaded, setServerLoaded] = React.useState(false);

  const idsKey = React.useMemo(
    () => [...effectiveCommunityIds].filter(Boolean).sort().join(','),
    [effectiveCommunityIds]
  );

  React.useEffect(() => {
    const cleanIds = idsKey ? idsKey.split(',').filter(Boolean) : [];
    if (cleanIds.length === 0) {
      setServerItems([]);
      setServerLoaded(true);
      return;
    }
    let cancelled = false;
    setServerLoaded(false);
    getMarketplaceListingsForCommunitiesAction(cleanIds)
      .then((res) => {
        if (!cancelled && res.success && Array.isArray(res.data)) {
          setServerItems(res.data as MarketplaceItem[]);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setServerLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [idsKey]);

  const activeItems = React.useMemo(() => {
    const byKey = new Map<string, MarketplaceItem>();
    for (const item of serverItems || []) {
      const k = `${item.communityId || communityId}_${item.id}`;
      byKey.set(k, item);
    }
    for (const item of items || []) {
      const k = `${item.communityId || communityId}_${item.id}`;
      byKey.set(k, item);
    }
    const now = new Date();
    return Array.from(byKey.values()).filter((item) => {
      if (item.status && item.status !== 'active') return false;
      const exp = (item.expiresAt as any)?.toDate
        ? (item.expiresAt as any).toDate()
        : item.expiresAt
          ? new Date(item.expiresAt as any)
          : null;
      return exp && !isNaN(exp.getTime()) ? exp > now : true;
    });
  }, [items, serverItems, communityId]);

  if (itemsLoading && !serverLoaded && activeItems.length === 0) {
    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <ShoppingCart className="h-6 w-6" />
                    Local Buy, Swap & Sell
                </CardTitle>
            </CardHeader>
            <CardContent className="h-36 flex justify-center items-center">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </CardContent>
        </Card>
    );
  }
  
  if (!activeItems || activeItems.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
            <ShoppingCart className="h-6 w-6" />
            Local Buy, Swap & Sell
        </CardTitle>
        <CardDescription>Items for sale or trade from your neighbors.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
            {activeItems.slice(0,3).map(item => (
                <div key={`${item.communityId}-${item.id}`} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-medium">{item.title}</p>
                          <NetworkOriginBadge communityName={getCommunityLocatedLabel(item.communityId)} show={isCollectiveView} />
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {item.listingType === 'For Sale' && item.price ? `£${item.price.toFixed(2)}` : item.listingType}
                        </p>
                    </div>
                    <Button asChild variant="secondary" size="sm" className="shrink-0">
                        <Link href={`/marketplace`}>View</Link>
                    </Button>
                </div>
            ))}
        </div>
      </CardContent>
    </Card>
  );
}
