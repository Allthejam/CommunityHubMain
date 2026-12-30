'use client';

import * as React from 'react';
import { Network, MapPin, ArrowLeftRight, Sparkles, FilterX, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  useCommunityNetwork,
  type CompactNetworkMember,
} from '@/hooks/use-community-network';
import {
  formatCommunityLocatedLabel,
  formatCommunityShortTitle,
} from '@/lib/community-settlement';
import { cn } from '@/lib/utils';

export function NetworkOriginBadge({
  communityName,
  settlementType,
  mode = 'located',
  show = true,
  className,
}: {
  communityName?: string | null;
  settlementType?: string | null;
  mode?: 'located' | 'short';
  show?: boolean;
  className?: string;
}) {
  if (!show || !communityName) return null;
  const displayLabel =
    mode === 'located'
      ? formatCommunityLocatedLabel(communityName, settlementType)
      : formatCommunityShortTitle(communityName, settlementType);
  if (!displayLabel) return null;

  return (
    <span
      title={displayLabel}
      className={cn(
        'inline-flex items-center rounded-full border text-[10px] font-bold px-2.5 py-0.5 gap-1 bg-teal-50/95 text-teal-800 border-teal-300 dark:bg-teal-950/75 dark:text-teal-200 dark:border-teal-700 shrink-0 shadow-2xs',
        className
      )}
    >
      <MapPin className="h-2.5 w-2.5 text-teal-600 dark:text-teal-400 shrink-0" />
      <span className="truncate max-w-[260px]">{displayLabel}</span>
    </span>
  );
}

/**
 * Renders a collective-only Community Filter bar listing ONLY the accepted member
 * communities inside the active Collective Group (never the 1,000+ platform database).
 */
export function CollectiveCommunityFilterBar({
  isCollectiveView,
  networkName,
  memberCommunities,
  selectedCommunityIds,
  onChangeSelectedCommunityIds,
  itemCountsByCommunityId,
  className,
}: {
  isCollectiveView: boolean;
  networkName?: string | null;
  memberCommunities: CompactNetworkMember[];
  selectedCommunityIds: string[];
  onChangeSelectedCommunityIds: (ids: string[]) => void;
  itemCountsByCommunityId?: Record<string, number>;
  className?: string;
}) {
  if (!isCollectiveView || !memberCommunities || memberCommunities.length < 2) {
    return null;
  }

  const isAllSelected = selectedCommunityIds.length === 0;
  const totalCount = itemCountsByCommunityId
    ? memberCommunities.reduce(
        (sum, m) => sum + (itemCountsByCommunityId[m.id] || 0),
        0
      )
    : null;

  const toggleCommunity = (id: string) => {
    if (selectedCommunityIds.includes(id)) {
      onChangeSelectedCommunityIds(selectedCommunityIds.filter((x) => x !== id));
    } else {
      onChangeSelectedCommunityIds([...selectedCommunityIds, id]);
    }
  };

  return (
    <div
      className={cn(
        'rounded-xl border border-teal-500/35 bg-gradient-to-r from-teal-50/70 via-background to-emerald-50/40 dark:from-teal-950/30 dark:via-background dark:to-emerald-950/20 p-3 space-y-2',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[11px] font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
          Filter by {networkName || 'Collective'} Community ({memberCommunities.length})
        </span>
        {!isAllSelected && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChangeSelectedCommunityIds([])}
            className="h-6 px-2 text-[11px] text-teal-700 dark:text-teal-300 hover:bg-teal-500/10 gap-1"
          >
            <FilterX className="h-3 w-3" />
            Show All {networkName || 'Group'}
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          variant={isAllSelected ? 'default' : 'outline'}
          onClick={() => onChangeSelectedCommunityIds([])}
          className={cn(
            'h-7 rounded-full text-xs font-semibold px-3',
            isAllSelected
              ? 'bg-teal-600 hover:bg-teal-700 text-white shadow-xs'
              : 'border-teal-300/70 text-foreground hover:bg-teal-50 dark:border-teal-800 dark:hover:bg-teal-950/40'
          )}
        >
          All {networkName || 'Communities'}
          {totalCount !== null ? ` (${totalCount})` : ''}
        </Button>

        {memberCommunities.map((member) => {
          const isSelected = selectedCommunityIds.includes(member.id);
          const count =
            itemCountsByCommunityId && member.id in itemCountsByCommunityId
              ? itemCountsByCommunityId[member.id]
              : itemCountsByCommunityId
                ? 0
                : null;
          const label =
            formatCommunityShortTitle(member.name, member.settlementType) || member.name;

          return (
            <Button
              key={member.id}
              type="button"
              size="sm"
              variant={isSelected ? 'default' : 'outline'}
              onClick={() => toggleCommunity(member.id)}
              className={cn(
                'h-7 rounded-full text-xs font-medium px-3 gap-1',
                isSelected
                  ? 'bg-teal-600 hover:bg-teal-700 text-white shadow-xs'
                  : 'border-teal-200 dark:border-teal-800/80 bg-background/90 hover:bg-teal-50 dark:hover:bg-teal-950/40'
              )}
            >
              {isSelected && <Check className="h-3 w-3 shrink-0" />}
              <span>{label}</span>
              {count !== null && (
                <span
                  className={cn(
                    'text-[10px] font-bold',
                    isSelected ? 'text-teal-100' : 'text-muted-foreground'
                  )}
                >
                  ({count})
                </span>
              )}
            </Button>
          );
        })}
      </div>
    </div>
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
            Showing shared <strong>{networkName}</strong> group ({memberCommunities.length}{' '}
            communities) &bull; Posting to <strong>{localName}</strong>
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
