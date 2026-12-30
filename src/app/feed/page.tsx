'use client'
import * as React from 'react';
import CreatePostForm from '@/components/create-post-form'
import PostCard from '@/components/post-card'
import { type Post } from '@/components/post-card';
import { useUser, useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, query, where, orderBy, doc, onSnapshot, getDoc } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import EmergencyAlert from '@/components/emergency-alert';
import { type Announcement } from '@/lib/announcement-data';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import NationalAdvertisers from '@/components/national-advertisers';
import { ValuedPartners } from '@/components/valued-partners';
import { UpcomingEventsFeed } from '@/components/upcoming-events-feed';
import { CommunityNoticeboardCarousel } from '@/components/community-noticeboard-carousel';
import { RoadworksNoticeboard } from '@/components/roadworks-noticeboard';
import { useCommunityNetwork } from '@/hooks/use-community-network';
import { CommunityNetworkScopeBar, CollectiveCommunityFilterBar } from '@/components/community-network-banner';

export default function FeedPage() {
  const { user, isUserLoading } = useUser();
  const db = useFirestore();
  const userProfileRef = useMemoFirebase(() => (user ? doc(db, 'users', user.uid) : null), [user, db]);
  const { data: userProfile, isLoading: profileLoading } = useDoc(userProfileRef);

  const [posts, setPosts] = React.useState<Post[]>([]);
  const [localDemoPosts, setLocalDemoPosts] = React.useState<Post[]>([]);
  const [postsLoading, setPostsLoading] = React.useState(true);
  
  const isDemo = typeof window !== 'undefined' && (sessionStorage.getItem('isDemoMode') === 'true' || window.location.pathname.startsWith('/demo'));
  const visitedId = typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityId') : null;
  const communityId = isDemo ? '9ayHMyZf4SRw2gof1AM9' : (visitedId || userProfile?.primaryHomeCommunityId || userProfile?.homeCommunityId || userProfile?.communityId || 'N3SarfGXPLxBI7XcsinX');
  const communityDocRef = useMemoFirebase(() => (communityId && db ? doc(db, 'communities', communityId) : null), [communityId, db]);
  const { data: communityData } = useDoc(communityDocRef);
  const { isCollectiveView, effectiveCommunityIds, memberCommunities, getCommunityLocatedLabel, networkName } = useCommunityNetwork(communityId, communityData);
  const [selectedCommunityIds, setSelectedCommunityIds] = React.useState<string[]>([]);

  React.useEffect(() => {
    setSelectedCommunityIds([]);
  }, [networkName, isCollectiveView]);

  // Listen to local browser posts in demo mode
  React.useEffect(() => {
    const loadLocalPosts = () => {
      if (typeof window === 'undefined') return;
      try {
        const storageKeys = [
          `demo_posts_${communityId}`,
          'demo_posts_9ayHMyZf4SRw2gof1AM9',
          'demo_posts_c_showhome',
          'demo_posts_N3SarfGXPLxBI7XcsinX'
        ];
        const allSaved: Post[] = [];
        const seenIds = new Set<string>();

        for (const k of storageKeys) {
          const raw = sessionStorage.getItem(k) || localStorage.getItem(k);
          if (raw) {
            try {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) {
                for (const p of parsed) {
                  const id = String(p.id);
                  if (!seenIds.has(id)) {
                    seenIds.add(id);
                    allSaved.push(p);
                  }
                }
              }
            } catch (e) {
              // ignore json parse err
            }
          }
        }
        setLocalDemoPosts(allSaved);
      } catch (err) {
        console.warn("Could not load local demo posts:", err);
      }
    };

    loadLocalPosts();
    window.addEventListener('demo-posts-updated', loadLocalPosts);
    return () => window.removeEventListener('demo-posts-updated', loadLocalPosts);
  }, [communityId]);

  const scopeIdsKey = React.useMemo(
    () => (effectiveCommunityIds.length > 0 ? [...effectiveCommunityIds].sort().join(',') : (communityId || '')),
    [effectiveCommunityIds, communityId]
  );

  React.useEffect(() => {
    if (isUserLoading) {
      return;
    }
    const scopeIds = scopeIdsKey ? scopeIdsKey.split(',').filter(Boolean) : [];
    if (scopeIds.length === 0 || !db) {
      setPostsLoading(false);
      return;
    }

    setPostsLoading(true);
    const perCommPosts = new Map<string, (Post & { _sortMs?: number })[]>();
    const userPrivacyCache = new Map<string, boolean>();
    let pendingInitial = scopeIds.length;

    const getRawSortMs = (rawCreatedAt: any): number => {
      if (!rawCreatedAt) return 0;
      if (typeof rawCreatedAt.toDate === 'function') return rawCreatedAt.toDate().getTime();
      if (typeof rawCreatedAt._seconds === 'number') return rawCreatedAt._seconds * 1000;
      if (typeof rawCreatedAt.seconds === 'number') return rawCreatedAt.seconds * 1000;
      const d = new Date(rawCreatedAt);
      return isNaN(d.getTime()) ? 0 : d.getTime();
    };

    const recomputeMerged = () => {
      const combined: (Post & { _sortMs?: number })[] = [];
      perCommPosts.forEach((list) => combined.push(...list));
      combined.sort((a, b) => (b._sortMs || 0) - (a._sortMs || 0));
      setPosts(combined);
    };

    const unsubs = scopeIds.map((cid: string) => {
      const postsQuery = query(
        collection(db, `communities/${cid}/posts`),
        orderBy('createdAt', 'desc')
      );

      return onSnapshot(
        postsQuery,
        async (snapshot) => {
          const postsData: (Post & { _sortMs?: number })[] = await Promise.all(
            snapshot.docs.map(async (postDoc) => {
              try {
                const post = postDoc.data();
                let authorIsPrivate = false;

                if (post.authorId) {
                  try {
                    if (userPrivacyCache.has(post.authorId)) {
                      authorIsPrivate = userPrivacyCache.get(post.authorId)!;
                    } else {
                      const userRef = doc(db, 'users', post.authorId);
                      const userSnap = await getDoc(userRef);
                      if (userSnap && userSnap.exists()) {
                        authorIsPrivate = userSnap.data().settings?.publicProfile === false;
                      }
                      userPrivacyCache.set(post.authorId, authorIsPrivate);
                    }
                  } catch (err) {
                    userPrivacyCache.set(post.authorId, false);
                  }
                }

                let displayTimestamp = 'just now';
                if (post.createdAt) {
                  try {
                    if (typeof post.createdAt?.toDate === 'function') {
                      displayTimestamp = formatDistanceToNow(post.createdAt.toDate(), { addSuffix: true });
                    } else if (post.createdAt?._seconds) {
                      displayTimestamp = formatDistanceToNow(new Date(post.createdAt._seconds * 1000), { addSuffix: true });
                    } else if (typeof post.createdAt === 'string') {
                      displayTimestamp = formatDistanceToNow(new Date(post.createdAt), { addSuffix: true });
                    } else if (post.createdAt instanceof Date) {
                      displayTimestamp = formatDistanceToNow(post.createdAt, { addSuffix: true });
                    }
                  } catch (dateErr) {
                    displayTimestamp = post.timestamp || 'recently';
                  }
                } else if (post.timestamp) {
                  displayTimestamp = post.timestamp;
                }

                const resolvedCommId = post.communityId || cid;
                return {
                  id: postDoc.id,
                  ...post,
                  author: authorIsPrivate ? 'Anonymous Member' : (post.authorName || post.author || 'Community Member'),
                  authorAvatar: authorIsPrivate ? '' : (post.authorAvatar || ''),
                  timestamp: displayTimestamp,
                  image: post.image || null,
                  videoUrl: post.videoUrl || null,
                  likedBy: post.likedBy || [],
                  communityId: resolvedCommId,
                  originCommunityName: null,
                  commentCount: post.commentCount || 0,
                  likes: post.likes || (post.likedBy?.length || 0),
                  _sortMs: getRawSortMs(post.createdAt),
                } as Post & { _sortMs?: number };
              } catch (postErr) {
                console.warn('Error parsing post doc:', postDoc.id, postErr);
                const raw = postDoc.data();
                const resolvedCommId = raw.communityId || cid;
                return {
                  id: postDoc.id,
                  author: raw.authorName || raw.author || 'Community Member',
                  authorId: raw.authorId || '',
                  authorAvatar: raw.authorAvatar || '',
                  content: raw.content || '',
                  timestamp: 'just now',
                  communityId: resolvedCommId,
                  originCommunityName: null,
                  likes: 0,
                  comments: 0,
                  likedBy: [],
                  _sortMs: getRawSortMs(raw.createdAt),
                } as Post & { _sortMs?: number };
              }
            })
          );

          perCommPosts.set(cid, postsData);
          recomputeMerged();
          if (pendingInitial > 0) {
            pendingInitial -= 1;
            if (pendingInitial === 0) setPostsLoading(false);
          }
        },
        (error) => {
          console.warn('Could not subscribe to Firestore posts (using local/fallback):', error);
          perCommPosts.set(cid, []);
          recomputeMerged();
          if (pendingInitial > 0) {
            pendingInitial -= 1;
            if (pendingInitial === 0) setPostsLoading(false);
          }
        }
      );
    });

    return () => {
      unsubs.forEach((u: () => void) => u());
    };
  }, [scopeIdsKey, db, isUserLoading, user?.uid]);

  const allPosts = React.useMemo(() => {
    const merged = [...localDemoPosts, ...posts];
    const seen = new Set<string>();
    const unique: Post[] = [];
    for (const p of merged) {
      const id = String(p.id);
      if (seen.has(id)) continue;
      seen.add(id);
      unique.push({
        ...p,
        originCommunityName: isCollectiveView ? getCommunityLocatedLabel((p as any).communityId) : null,
      } as Post);
    }
    return unique;
  }, [localDemoPosts, posts, isCollectiveView, getCommunityLocatedLabel]);

  const communityItemCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of allPosts) {
      const cid = (p as any).communityId;
      if (cid) {
        counts[cid] = (counts[cid] || 0) + 1;
      }
    }
    return counts;
  }, [allPosts]);

  const visiblePosts = React.useMemo(() => {
    if (!isCollectiveView || selectedCommunityIds.length === 0) return allPosts;
    return allPosts.filter((p) => {
      const cid = (p as any).communityId;
      return cid && selectedCommunityIds.includes(cid);
    });
  }, [allPosts, isCollectiveView, selectedCommunityIds]);
  
  const platformAnnouncementsQuery = useMemoFirebase(() => {
      if (!db) return null;
      return query(
          collection(db, "announcements"), 
          where("scope", "==", "platform"),
          where("status", "==", "Live")
      );
  }, [db]);
  const { data: platformAnnouncementsData, isLoading: platformLoading } = useCollection<Announcement>(platformAnnouncementsQuery);

  const communityAnnouncementsQuery = useMemoFirebase(() => {
      if (!db || !communityId) return null;
      return query(
          collection(db, "announcements"), 
          where("scope", "==", "community"),
          where("communityId", "==", communityId),
          where("status", "==", "Live")
      );
  }, [db, communityId]);
  const { data: communityAnnouncementsData, isLoading: communityLoading } = useCollection<Announcement>(communityAnnouncementsQuery);

  const allAnnouncements = [...(platformAnnouncementsData || []), ...(communityAnnouncementsData || [])];
  
  const mailingLists = (userProfile as any)?.mailingLists || {};
  const showEmergency = mailingLists.emergency !== false;

  const emergencyBroadcasts = showEmergency 
    ? allAnnouncements.filter(a => a.type === "Emergency") 
    : [];
    
  const loading = (isUserLoading && !isDemo) || (postsLoading && posts.length === 0 && localDemoPosts.length === 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
        {/* Left Sidebar - Independent Scroll with Clean Scrollbar */}
        <aside className="hidden lg:block lg:col-span-1 lg:sticky lg:top-20 space-y-6 max-h-[calc(100vh-5.5rem)] overflow-y-auto pr-2 custom-scrollbar overscroll-contain">
          <NationalAdvertisers layout="feed" />
          <ValuedPartners />
        </aside>

        {/* Main Feed */}
        <div className="lg:col-span-2 space-y-6">
          <div className="lg:hidden space-y-4 px-4 md:px-0">
            <EmergencyAlert allBroadcasts={emergencyBroadcasts} />
            <RoadworksNoticeboard
              communityId={communityId}
              communityName={communityData?.name || userProfile?.communityName || 'Local Community'}
              boundary={communityData?.boundary}
              compact={true}
            />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl px-4 md:px-0">
            Community Feed
          </h1>
          <div className="px-4 md:px-0 space-y-3">
            <CommunityNetworkScopeBar communityId={communityId} />
            <CollectiveCommunityFilterBar
              isCollectiveView={isCollectiveView}
              networkName={networkName}
              memberCommunities={memberCommunities}
              selectedCommunityIds={selectedCommunityIds}
              onChangeSelectedCommunityIds={setSelectedCommunityIds}
              itemCountsByCommunityId={communityItemCounts}
            />
          </div>
          <div className="px-4 md:px-0">
            <CreatePostForm communityId={communityId} />
          </div>
          <div className="space-y-4 px-4 md:px-0">
            {loading ? (
              <div className="flex justify-center items-center h-48">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : visiblePosts && visiblePosts.length > 0 ? (
              visiblePosts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))
            ) : (
              <div className="text-center py-12">
                <h3 className="text-lg font-semibold">No posts found</h3>
                <p className="text-muted-foreground">
                  {selectedCommunityIds.length > 0
                    ? 'No posts match the selected community filter yet.'
                    : 'Be the first to share something with your community!'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar - Independent Scroll with Clean Scrollbar */}
        <aside className="hidden lg:block lg:col-span-1 lg:sticky lg:top-20 space-y-6 max-h-[calc(100vh-5.5rem)] overflow-y-auto pl-2 custom-scrollbar overscroll-contain">
           <EmergencyAlert allBroadcasts={emergencyBroadcasts} />
           <RoadworksNoticeboard
             communityId={communityId}
             communityName={communityData?.name || userProfile?.communityName || 'Local Community'}
             boundary={communityData?.boundary}
             compact={true}
           />
           <UpcomingEventsFeed />
           <CommunityNoticeboardCarousel />
        </aside>
      </div>
    </div>
  )
}
