'use client';

import * as React from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { QRPosterStudio } from '@/components/marketing/qr-poster-studio';
import { getLeaderMarketingHubDataAction } from '@/lib/actions/marketingActions';

export default function LeaderQRPostersPage() {
  const [mounted, setMounted] = React.useState(false);
  const [galleryImages, setGalleryImages] = React.useState<
    { id: string; url: string; description?: string; path?: string }[]
  >([]);

  React.useEffect(() => {
    setMounted(true);
    getLeaderMarketingHubDataAction()
      .then((res) => {
        if (res.success && res.gallery) {
          setGalleryImages(res.gallery);
        }
      })
      .catch(() => {});
  }, []);

  const { user, isUserLoading } = useUser();
  const db = useFirestore();

  const userProfileRef = useMemoFirebase(
    () => (user && db ? doc(db, 'users', user.uid) : null),
    [user, db]
  );
  const { data: userProfile, isLoading: profileLoading } = useDoc<any>(userProfileRef);

  const impersonating = userProfile?.impersonating;
  const isDemo =
    typeof window !== 'undefined' &&
    (sessionStorage.getItem('isDemoMode') === 'true' ||
      window.location.pathname.startsWith('/demo'));

  const visitedCommunityId =
    typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityId') : null;
  const visitedCommunityName =
    typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityName') : null;

  const communityId = isDemo
    ? '9ayHMyZf4SRw2gof1AM9'
    : impersonating?.communityId ||
      visitedCommunityId ||
      userProfile?.primaryHomeCommunityId ||
      userProfile?.homeCommunityId ||
      userProfile?.communityId ||
      'N3SarfGXPLxBI7XcsinX';

  const communityRef = useMemoFirebase(
    () => (communityId && db ? doc(db, 'communities', communityId) : null),
    [communityId, db]
  );
  const { data: communityData } = useDoc<any>(communityRef);

  React.useEffect(() => {
    if (!communityId || typeof window === 'undefined') return;
    localStorage.setItem(`leader_qr_studio_visited_${communityId}`, 'true');
    if (db && !isDemo && communityData && !communityData.qrPostersReady) {
      updateDoc(doc(db, 'communities', communityId), { qrPostersReady: true }).catch(() => {});
    }
  }, [communityId, db, isDemo, communityData]);

  const communityName =
    impersonating?.communityName ||
    communityData?.name ||
    (visitedCommunityId ? visitedCommunityName : null) ||
    userProfile?.primaryHomeCommunityName ||
    userProfile?.homeCommunityName ||
    userProfile?.communityName ||
    'Your Community';

  if (!mounted || ((isUserLoading || profileLoading) && !isDemo)) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="h-9 w-9 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <QRPosterStudio
      mode="leader"
      lockedCommunity={{
        id: communityId,
        name: communityName,
        region: communityData?.region,
        state: communityData?.state,
      }}
      initialGalleryImages={galleryImages}
    />
  );
}
