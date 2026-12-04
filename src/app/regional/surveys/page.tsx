'use client';

import * as React from 'react';
import { collection, doc, query } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { SurveysBackofficeManager } from '@/components/surveys/surveys-backoffice-manager';

export default function RegionalSurveysPage() {
  const { user, isUserLoading } = useUser();
  const db = useFirestore();

  const userProfileRef = useMemoFirebase(
    () => (user && db ? doc(db, 'users', user.uid) : null),
    [user, db]
  );
  const { data: userProfile, isLoading: profileLoading } = useDoc<any>(userProfileRef);

  const communitiesQuery = useMemoFirebase(
    () => (db ? query(collection(db, 'communities')) : null),
    [db]
  );
  const { data: allCommunities } = useCollection<any>(communitiesQuery);

  const regionalNetworkId = userProfile?.regionalNetworkId || user?.uid || '';
  const regionalNetworkName =
    userProfile?.organizationName || userProfile?.businessName || 'Regional Network';

  const targetCommunityIds = React.useMemo(() => {
    if (Array.isArray(userProfile?.encompassedCommunityIds) && userProfile.encompassedCommunityIds.length > 0) {
      return userProfile.encompassedCommunityIds as string[];
    }
    return (allCommunities || []).map((c: any) => c.id).filter(Boolean);
  }, [userProfile, allCommunities]);

  if (isUserLoading || profileLoading || !user?.uid) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-teal-600" />
      </div>
    );
  }

  return (
    <SurveysBackofficeManager
      scope="regional"
      uid={user.uid}
      regionalNetworkId={regionalNetworkId}
      regionalNetworkName={regionalNetworkName}
      targetCommunityIds={targetCommunityIds}
    />
  );
}
