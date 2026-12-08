'use client';

import * as React from 'react';
import { collection, query, where } from 'firebase/firestore';
import { Loader2, Building2 } from 'lucide-react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { MerchantPosConsole } from '@/components/pos/merchant-pos-console';

export default function BusinessEventTillPage() {
  const { user, isUserLoading } = useUser();
  const db = useFirestore();

  const businessesQuery = useMemoFirebase(
    () => (user?.uid && db ? query(collection(db, 'businesses'), where('ownerId', '==', user.uid)) : null),
    [user?.uid, db]
  );
  const { data: businesses, isLoading: bizLoading } = useCollection<any>(businessesQuery);

  const [selectedBusinessId, setSelectedBusinessId] = React.useState('');

  React.useEffect(() => {
    if (!selectedBusinessId && businesses && businesses.length > 0) {
      setSelectedBusinessId(businesses[0].id);
    }
  }, [businesses, selectedBusinessId]);

  if (isUserLoading || bizLoading || !user?.uid) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-teal-600" />
      </div>
    );
  }

  if (!businesses || businesses.length === 0) {
    return (
      <div className="container mx-auto max-w-2xl py-12 px-4">
        <Card className="border-dashed text-center">
          <CardContent className="py-12 space-y-2">
            <Building2 className="h-10 w-10 text-muted-foreground mx-auto" />
            <h2 className="text-lg font-bold">No Business Profile Found</h2>
            <p className="text-xs text-muted-foreground">
              Create your Business Listing first to unlock the Mobile Event Till &amp; QR Payments console.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-6xl py-6 px-4 space-y-4">
      {businesses.length > 1 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-muted/30 p-3">
          <Label className="text-xs font-bold">Active Business:</Label>
          <Select value={selectedBusinessId} onValueChange={setSelectedBusinessId}>
            <SelectTrigger className="w-72 h-9 text-xs">
              <SelectValue placeholder="Select a business" />
            </SelectTrigger>
            <SelectContent>
              {businesses.map((b: any) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.businessName || b.name || 'Business'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {selectedBusinessId && (
        <MerchantPosConsole
          uid={user.uid}
          merchantType="business"
          merchantId={selectedBusinessId}
          returnPath="/business/event-till"
        />
      )}
    </div>
  );
}
