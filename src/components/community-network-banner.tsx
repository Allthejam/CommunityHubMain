'use client';

import * as React from 'react';
import { Network, MapPin, ArrowLeftRight, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useCommunityNetwork } from '@/hooks/use-community-network';
import { cn } from '@/lib/utils';

export function NetworkOriginBadge({
  communityName,
  show = true,
  className,
}: {
  communityName?: string | null;
  show?: boolean;
  className?: string;
}) {
  if (!show || !communityName) return null;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border text-[10px] font-bold px-2 py-0.5 gap-1 bg-teal-50/90 text-teal-800 border-teal-300 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-700 shrink-0',
        className
      )}
    >
      <MapPin className="h-2.5 w-2.5 text-teal-600 dark:text-teal-400 shrink-0" />
      <span className="truncate max-w-[140px]">{communityName}</span>
    </span>
  );
}

export function CommunityNetworkScopeBar({
  communityId,
  className,
}: {
  communityId?: string | null;
  className?: string;
}) {
  const {
    activeCommunityName,
    isInNetwork,
    networkName,
    memberCommunities,
    otherCommunities,
    isCollectiveView,
    enableCollectiveView,
    disableCollectiveView,
  } = useCommunityNetwork(communityId);

  if (!isInNetwork || !networkName) return null;

  const localName = activeCommunityName || 'this community';
  const partnerPreview = otherCommunities
    .slice(0, 3)
    .map((m) => m.name)
    .join(', ');
  const extraCount = Math.max(0, otherCommunities.length - 3);

  return (
    <div
      className={cn(
        'rounded-xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs bg-muted/35 border-border/80',
        isCollectiveView && 'border-teal-500/40 bg-teal-50/50 dark:bg-teal-950/25',
        className
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Network className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
        {isCollectiveView ? (
          <span className="text-foreground/90 truncate">
            Showing shared <strong>{networkName}</strong> group ({memberCommunities.length} communities) &bull; Posting to{' '}
            <strong>{localName}</strong>
          </span>
        ) : (
          <span className="text-muted-foreground truncate">
            Part of <strong className="text-foreground">{networkName}</strong> ({partnerPreview}
            {extraCount > 0 ? ` + ${extraCount} more` : ''})
          </span>
        )}
      </div>

      {isCollectiveView ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={disableCollectiveView}
          className="h-7 px-2.5 text-xs font-semibold shrink-0 gap-1.5"
        >
          <ArrowLeftRight className="h-3 w-3" />
          <span>{localName} Only</span>
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={enableCollectiveView}
          className="h-7 px-2.5 text-xs font-semibold shrink-0 gap-1.5 border-teal-500/40 text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950/40"
        >
          <Sparkles className="h-3 w-3 text-teal-600 dark:text-teal-400" />
          <span>View {networkName} Group</span>
        </Button>
      )}
    </div>
  );
}
