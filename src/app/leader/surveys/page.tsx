'use client';

import * as React from 'react';
import { doc } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { SurveysBackofficeManager } from '@/components/surveys/surveys-backoffice-manager';

export default function LeaderSurveysPage() {
  const { user, isUserLoading } = useUser();
  const db = useFirestore();

  const userProfileRef = useMemoFirebase(
    () => (user && db ? doc(db, 'users', user.uid) : null),
    [user, db]
  );
  const { data: userProfile, isLoading: profileLoading } = useDoc<any>(userProfileRef);

  const communityId = React.useMemo(() => {
    if (!userProfile) return '';
    const impersonating = userProfile?.impersonating;
    const visitedId =
      typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityId') : null;
    return (
      impersonating?.communityId ||
      visitedId ||
      userProfile.communityId ||
      userProfile.homeCommunityId ||
      userProfile.primaryHomeCommunityId ||
      ''
    );
  }, [userProfile]);

  const communityRef = useMemoFirebase(
    () => (communityId && db ? doc(db, 'communities', communityId) : null),
    [communityId, db]
  );
  const { data: communityDoc } = useDoc<any>(communityRef);

  if (isUserLoading || profileLoading || !user?.uid) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-teal-600" />
      </div>
    );
  }

  return (
    <SurveysBackofficeManager
      scope="community"
      uid={user.uid}
      communityId={communityId}
      communityName={communityDoc?.name}
    />
  );
}
