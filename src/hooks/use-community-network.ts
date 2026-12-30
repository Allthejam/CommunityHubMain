'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  doc,
  collection,
  query,
  where,
  documentId,
  getDocs,
  onSnapshot,
  QueryConstraint,
} from 'firebase/firestore';
import { useFirestore, useDoc, useMemoFirebase, useUser } from '@/firebase';
import { ensureStrictInviteAcceptanceAction } from '@/lib/actions/communityNetworkActions';
import {
  formatCommunityLocatedLabel,
  formatCommunityShortTitle,
} from '@/lib/community-settlement';

export const COLLECTIVE_NETWORK_STORAGE_KEY = 'collectiveNetworkViewId';
export const COLLECTIVE_NETWORK_EVENT = 'community-network-view-change';

export type CompactNetworkMember = {
  id: string;
  name: string;
  region?: string;
  settlementType?: string;
  provisionalByAdmin?: boolean;
};

export function setCollectiveNetworkViewSession(networkId: string | null) {
  if (typeof window === 'undefined') return;
  try {
    if (networkId) {
      sessionStorage.setItem(COLLECTIVE_NETWORK_STORAGE_KEY, networkId);
    } else {
      sessionStorage.removeItem(COLLECTIVE_NETWORK_STORAGE_KEY);
    }
  } catch (err) {
    console.warn('Could not update collectiveNetworkViewId:', err);
  }
  window.dispatchEvent(new Event(COLLECTIVE_NETWORK_EVENT));
}

export function useCommunityNetwork(communityId?: string | null, preloadedCommunityDoc?: any) {
  const db = useFirestore();

  const shouldFetchDoc = Boolean(communityId && db && !preloadedCommunityDoc);
  const commRef = useMemoFirebase(
    () => (shouldFetchDoc && communityId && db ? doc(db, 'communities', communityId) : null),
    [shouldFetchDoc, communityId, db]
  );
  const { data: fetchedDoc, isLoading: docLoading } = useDoc<any>(commRef);

  const communityData = preloadedCommunityDoc || fetchedDoc;

  const [activeCollectiveNetworkId, setActiveCollectiveNetworkId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return sessionStorage.getItem(COLLECTIVE_NETWORK_STORAGE_KEY);
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncState = () => {
      setActiveCollectiveNetworkId(sessionStorage.getItem(COLLECTIVE_NETWORK_STORAGE_KEY));
    };
    syncState();
    window.addEventListener(COLLECTIVE_NETWORK_EVENT, syncState);
    window.addEventListener('community-change', syncState);
    window.addEventListener('storage', syncState);
    return () => {
      window.removeEventListener(COLLECTIVE_NETWORK_EVENT, syncState);
      window.removeEventListener('community-change', syncState);
      window.removeEventListener('storage', syncState);
    };
  }, []);

  const networkId: string | null = communityData?.communityNetworkId || null;
  const networkName: string | null = communityData?.communityNetworkName || null;
  const networkDescription: string | null = communityData?.communityNetworkDescription || null;

  // Self-heal check: ensure no unaccepted invited communities remain prematurely attached to networkId
  const checkedNetworkRef = useRef<string | null>(null);
  useEffect(() => {
    if (networkId && checkedNetworkRef.current !== networkId) {
      checkedNetworkRef.current = networkId;
      ensureStrictInviteAcceptanceAction(networkId).catch(() => {});
    }
  }, [networkId]);

  const rawMemberCommunities: CompactNetworkMember[] = useMemo(() => {
    const rawMembers = communityData?.communityNetworkMembers;
    if (Array.isArray(rawMembers) && rawMembers.length > 0) {
      return rawMembers.filter((m: any) => m && m.id);
    }
    const rawIds = communityData?.communityNetworkMemberIds;
    if (Array.isArray(rawIds) && rawIds.length > 0) {
      return rawIds.map((id: string) => ({
        id,
        name: id === communityId ? communityData?.name || 'Local Hub' : 'Linked Community',
      }));
    }
    return [];
  }, [communityData, communityId]);

  const memberCommunityIds: string[] = useMemo(() => {
    const ids = rawMemberCommunities.map((m) => m.id).filter(Boolean);
    if (communityId && networkId && !ids.includes(communityId)) {
      ids.unshift(communityId);
    }
    return ids.slice(0, 15);
  }, [rawMemberCommunities, communityId, networkId]);

  // Fetch live settlementType & name ONLY for the accepted member communities in this network (max 15)
  const [liveMemberMeta, setLiveMemberMeta] = useState<
    Record<string, { name?: string; settlementType?: string }>
  >({});

  const memberIdsKey = useMemo(() => [...memberCommunityIds].sort().join(','), [memberCommunityIds]);

  useEffect(() => {
    const ids = memberIdsKey ? memberIdsKey.split(',').filter(Boolean) : [];
    if (!db || ids.length < 2) return;
    let cancelled = false;

    const loadMeta = async () => {
      try {
        const chunks: string[][] = [];
        for (let i = 0; i < ids.length; i += 10) {
          chunks.push(ids.slice(i, i + 10));
        }
        const snaps = await Promise.all(
          chunks.map((chunk) =>
            getDocs(query(collection(db, 'communities'), where(documentId(), 'in', chunk)))
          )
        );
        if (cancelled) return;
        const nextMeta: Record<string, { name?: string; settlementType?: string }> = {};
        snaps.forEach((snap) => {
          snap.docs.forEach((d) => {
            const cData = d.data() || {};
            nextMeta[d.id] = {
              name: cData.name || undefined,
              settlementType: cData.settlementType || '',
            };
          });
        });
        setLiveMemberMeta(nextMeta);
      } catch {
        // Ignore transient offline errors; embedded communityNetworkMembers acts as fallback
      }
    };

    loadMeta();
    return () => {
      cancelled = true;
    };
  }, [db, memberIdsKey]);

  const memberCommunities: CompactNetworkMember[] = useMemo(() => {
    return rawMemberCommunities.map((m) => {
      const live = liveMemberMeta[m.id];
      const isSelf = m.id === communityId;
      return {
        ...m,
        name: live?.name || (isSelf && communityData?.name ? communityData.name : m.name),
        settlementType:
          live?.settlementType !== undefined
            ? live.settlementType
            : isSelf && communityData?.settlementType
              ? communityData.settlementType
              : m.settlementType || '',
      };
    });
  }, [rawMemberCommunities, liveMemberMeta, communityId, communityData?.name, communityData?.settlementType]);

  // A collective group view makes sense whenever the community is linked with at least 1 other community (>= 2 total)
  const isInNetwork = Boolean(networkId && networkName && memberCommunityIds.length >= 2);

  // Collective view is ONLY active when the user toggled THIS community's networkId
  const isCollectiveView = Boolean(
    isInNetwork && networkId && activeCollectiveNetworkId === networkId
  );

  const effectiveCommunityIds: string[] = useMemo(() => {
    if (isCollectiveView && memberCommunityIds.length > 0) {
      return memberCommunityIds;
    }
    return communityId ? [communityId] : [];
  }, [isCollectiveView, memberCommunityIds, communityId]);

  const memberLookupMap = useMemo(() => {
    const map = new Map<string, { name: string; settlementType: string }>();
    memberCommunities.forEach((m) => {
      if (m.id && m.name) {
        map.set(m.id, { name: m.name, settlementType: m.settlementType || '' });
      }
    });
    if (communityId && communityData?.name) {
      map.set(communityId, {
        name: communityData.name,
        settlementType:
          liveMemberMeta[communityId]?.settlementType ?? communityData.settlementType ?? '',
      });
    }
    return map;
  }, [memberCommunities, communityId, communityData?.name, communityData?.settlementType, liveMemberMeta]);

  /**
   * Raw community name, e.g. "Grantown On Spey"
   */
  const getCommunityName = useCallback(
    (targetId?: string | null): string | null => {
      if (!targetId) return null;
      return memberLookupMap.get(targetId)?.name || null;
    },
    [memberLookupMap]
  );

  /**
   * Short titled name, e.g. "Town of Grantown On Spey" (or "Grantown On Spey" if unset)
   */
  const getCommunityShortTitle = useCallback(
    (targetId?: string | null): string | null => {
      if (!targetId) return null;
      const entry = memberLookupMap.get(targetId);
      if (!entry) return null;
      return formatCommunityShortTitle(entry.name, entry.settlementType);
    },
    [memberLookupMap]
  );

  /**
   * Full personal card label, e.g. "Located in the Town of Grantown On Spey"
   * (or "Located in Grantown On Spey" if settlementType is unset)
   */
  const getCommunityLocatedLabel = useCallback(
    (targetId?: string | null): string | null => {
      if (!targetId) return null;
      const entry = memberLookupMap.get(targetId);
      if (!entry) return null;
      return formatCommunityLocatedLabel(entry.name, entry.settlementType);
    },
    [memberLookupMap]
  );

  const otherCommunities = useMemo(
    () => memberCommunities.filter((m) => m.id !== communityId),
    [memberCommunities, communityId]
  );

  const enableCollectiveView = useCallback(() => {
    if (!networkId) return;
    setCollectiveNetworkViewSession(networkId);
  }, [networkId]);

  const disableCollectiveView = useCallback(() => {
    setCollectiveNetworkViewSession(null);
  }, []);

  const toggleCollectiveView = useCallback(() => {
    if (isCollectiveView) {
      setCollectiveNetworkViewSession(null);
    } else if (networkId) {
      setCollectiveNetworkViewSession(networkId);
    }
  }, [isCollectiveView, networkId]);

  return {
    activeCommunityName: (communityData?.name as string) || '',
    activeSettlementType: (communityData?.settlementType as string) || '',
    isInNetwork,
    networkId,
    networkName,
    networkDescription,
    memberCommunities,
    memberCommunityIds,
    otherCommunities,
    isCollectiveView,
    effectiveCommunityIds,
    getCommunityName,
    getCommunityShortTitle,
    getCommunityLocatedLabel,
    enableCollectiveView,
    disableCollectiveView,
    toggleCollectiveView,
    isNetworkLoading: shouldFetchDoc ? docLoading : false,
  };
}

/**
 * Subscribes in real-time to a subcollection (`communities/{cid}/{subcollectionName}`)
 * across 1 or multiple linked communities (up to 15), automatically tagging each doc with `communityId`.
 */
export function useMultiCommunitySubcollection<T = any>(
  communityIds: string[],
  subcollectionName: string,
  buildConstraints?: () => QueryConstraint[],
  enabled: boolean = true,
  refreshNonce: number = 0
) {
  const db = useFirestore();
  const { isUserLoading } = useUser();
  const [data, setData] = useState<(T & { id: string; communityId: string })[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hasPermissionError, setHasPermissionError] = useState<boolean>(false);

  const idsKey = useMemo(() => [...communityIds].filter(Boolean).sort().join(','), [communityIds]);

  useEffect(() => {
    if (isUserLoading) {
      setIsLoading(true);
      return;
    }

    const validIds = idsKey ? idsKey.split(',').filter(Boolean) : [];
    if (!enabled || !db || validIds.length === 0) {
      setData([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setHasPermissionError(false);
    const perCommDocs = new Map<string, (T & { id: string; communityId: string })[]>();
    let pendingInitial = validIds.length;

    const recomputeMerged = () => {
      const merged: (T & { id: string; communityId: string })[] = [];
      perCommDocs.forEach((items) => merged.push(...items));
      setData(merged);
    };

    const unsubs = validIds.map((cid) => {
      const colRef = collection(db, `communities/${cid}/${subcollectionName}`);
      const constraints = buildConstraints ? buildConstraints() : [];
      const q = constraints.length > 0 ? query(colRef, ...constraints) : query(colRef);

      return onSnapshot(
        q,
        (snap) => {
          const items = snap.docs.map((d) => ({
            ...(d.data() as T),
            id: d.id,
            communityId: (d.data() as any)?.communityId || cid,
          }));
          perCommDocs.set(cid, items);
          recomputeMerged();
          if (pendingInitial > 0) {
            pendingInitial -= 1;
            if (pendingInitial === 0) setIsLoading(false);
          }
        },
        (err) => {
          console.warn(`Subcollection ${subcollectionName} listener warning for ${cid}:`, err);
          setHasPermissionError(true);
          perCommDocs.set(cid, []);
          recomputeMerged();
          if (pendingInitial > 0) {
            pendingInitial -= 1;
            if (pendingInitial === 0) setIsLoading(false);
          }
        }
      );
    });

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [db, idsKey, subcollectionName, enabled, isUserLoading, refreshNonce]);

  return { data, isLoading, hasPermissionError };
}
