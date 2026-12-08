'use client';

import * as React from 'react';
import { collection, query, where } from 'firebase/firestore';
import { Loader2, Building2 } from 'lucide-react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { MerchantPosConsole } from '@/components/pos/merchant-pos-console';

export default function EnterpriseEventTillPage() {
  const { user, isUserLoading } = useUser();
  const db = useFirestore();

  const groupsQuery = useMemoFirebase(
    () => (user?.uid && db ? query(collection(db, 'businesses'), where('ownerId', '==', user.uid)) : null),
    [user?.uid, db]
  );
  const { data: groups, isLoading: groupsLoading } = useCollection<any>(groupsQuery);

  const [selectedGroupId, setSelectedGroupId] = React.useState('');

  React.useEffect(() => {
    if (!selectedGroupId && groups && groups.length > 0) {
      setSelectedGroupId(groups[0].id);
    }
  }, [groups, selectedGroupId]);

  if (isUserLoading || groupsLoading || !user?.uid) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-teal-600" />
      </div>
    );
  }

  if (!groups || groups.length === 0) {
    return (
      <div className="container mx-auto max-w-2xl py-12 px-4">
        <Card className="border-dashed text-center">
          <CardContent className="py-12 space-y-2">
            <Building2 className="h-10 w-10 text-muted-foreground mx-auto" />
            <h2 className="text-lg font-bold">No Enterprise Group Found</h2>
            <p className="text-xs text-muted-foreground">
              Create an Enterprise Group first to unlock the Mobile Event Till &amp; QR Payments console.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-6xl py-6 px-4 space-y-4">
      {groups.length > 1 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-muted/30 p-3">
          <Label className="text-xs font-bold">Active Enterprise Group:</Label>
          <Select value={selectedGroupId} onValueChange={setSelectedGroupId}>
            <SelectTrigger className="w-72 h-9 text-xs">
              <SelectValue placeholder="Select a group" />
            </SelectTrigger>
            <SelectContent>
              {groups.map((g: any) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.businessName || g.name || 'Enterprise Group'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {selectedGroupId && (
        <MerchantPosConsole
          uid={user.uid}
          merchantType="enterprise"
          merchantId={selectedGroupId}
          returnPath="/enterprise/event-till"
        />
      )}
    </div>
  );
}
