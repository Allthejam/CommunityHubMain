'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { useUser } from '@/firebase';
import { MerchantPosConsole } from '@/components/pos/merchant-pos-console';

export default function CourierEventTillPage() {
  const { user, isUserLoading } = useUser();

  if (isUserLoading || !user?.uid) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-teal-600" />
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-6xl py-6 px-4">
      <MerchantPosConsole
        uid={user.uid}
        merchantType="courier"
        merchantId={user.uid}
        returnPath="/courier/event-till"
      />
    </div>
  );
}
