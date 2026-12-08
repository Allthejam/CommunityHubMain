'use client';

import * as React from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  CheckCircle2,
  XCircle,
  Loader2,
  CreditCard,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import {
  getPublicMerchantQrPotAction,
  createPublicMerchantQrPotCheckoutAction,
  getMerchantPosPaymentStatusAction,
  type MerchantPosType,
  type MerchantQrPot,
} from '@/lib/actions/merchantPosActions';

function PayMerchantInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const merchantKey = decodeURIComponent(String(params?.merchantKey || ''));
  const potId = decodeURIComponent(String(params?.potId || ''));
  const statusParam = searchParams?.get('status');
  const reqParam = searchParams?.get('req');

  // Receipt mode (after Stripe redirect)
  const [receiptLoading, setReceiptLoading] = React.useState(potId === 'receipt');
  const [receiptData, setReceiptData] = React.useState<{
    status: 'pending' | 'paid' | 'expired' | 'cancelled';
    receiptNumber?: string;
    totalPence?: number;
    merchantName?: string;
  } | null>(null);

  // Quick-Pay QR pot mode
  const [potLoading, setPotLoading] = React.useState(potId !== 'receipt');
  const [merchantName, setMerchantName] = React.useState('');
  const [merchantType, setMerchantType] = React.useState<MerchantPosType>('business');
  const [pot, setPot] = React.useState<MerchantQrPot | null>(null);
  const [potError, setPotError] = React.useState('');
  const [amountPounds, setAmountPounds] = React.useState('');
  const [customerNote, setCustomerNote] = React.useState('');
  const [paying, setPaying] = React.useState(false);

  React.useEffect(() => {
    if (potId === 'receipt') {
      if (statusParam === 'cancelled') {
        setReceiptData({ status: 'cancelled' });
        setReceiptLoading(false);
        return;
      }
      if (!reqParam || !merchantKey) {
        setReceiptLoading(false);
        return;
      }
      getMerchantPosPaymentStatusAction({ merchantKey, requestId: reqParam })
        .then((res) => {
          if (res.success) {
            setReceiptData({
              status: res.status || 'pending',
              receiptNumber: res.receiptNumber,
              totalPence: res.totalPence,
              merchantName: res.merchantName,
            });
          }
          setReceiptLoading(false);
        })
        .catch(() => setReceiptLoading(false));
      return;
    }

    getPublicMerchantQrPotAction({ merchantKey, potId })
      .then((res) => {
        if (res.success && res.pot) {
          setMerchantName(res.merchantName || 'Local Merchant');
          setMerchantType(res.merchantType || 'business');
          setPot(res.pot);
          if (res.pot.presetAmounts && res.pot.presetAmounts.length > 0) {
            setAmountPounds(String(res.pot.presetAmounts[0]));
          }
        } else {
          setPotError(res.error || 'Quick-Pay link unavailable.');
        }
        setPotLoading(false);
      })
      .catch(() => {
        setPotError('Could not load Quick-Pay page.');
        setPotLoading(false);
      });
  }, [merchantKey, potId, statusParam, reqParam]);

  const handlePayNow = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amountPounds);
    if (!Number.isFinite(num) || num < 0.5) {
      toast({ variant: 'destructive', title: 'Minimum £0.50', description: 'Please enter at least £0.50.' });
      return;
    }
    setPaying(true);
    const res = await createPublicMerchantQrPotCheckoutAction({
      merchantKey,
      potId,
      amountPounds: num,
      customerNote,
    });
    setPaying(false);
    if (res.success && res.checkoutUrl) {
      window.location.href = res.checkoutUrl;
    } else {
      toast({ variant: 'destructive', title: 'Checkout Error', description: res.error || 'Could not start payment.' });
    }
  };

  if (potId === 'receipt') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <Card className="w-full max-w-md text-center shadow-lg border-t-4 border-t-teal-600">
          <CardContent className="py-10 space-y-4">
            {receiptLoading ? (
              <Loader2 className="h-10 w-10 animate-spin text-teal-600 mx-auto" />
            ) : receiptData?.status === 'paid' ? (
              <>
                <CheckCircle2 className="h-14 w-14 text-emerald-600 mx-auto" />
                <h1 className="text-2xl font-black">Payment Complete!</h1>
                {receiptData.merchantName && (
                  <p className="text-sm text-muted-foreground">Paid to <strong>{receiptData.merchantName}</strong></p>
                )}
                {typeof receiptData.totalPence === 'number' && (
                  <p className="text-3xl font-black text-emerald-700">
                    £{(receiptData.totalPence / 100).toFixed(2)}
                  </p>
                )}
                {receiptData.receiptNumber && (
                  <Badge variant="secondary" className="font-mono text-xs">
                    Receipt: {receiptData.receiptNumber}
                  </Badge>
                )}
                <p className="text-xs text-muted-foreground pt-2">
                  Show this confirmation screen to the stallholder or courier if requested.
                </p>
              </>
            ) : (
              <>
                <XCircle className="h-12 w-12 text-amber-500 mx-auto" />
                <h1 className="text-xl font-bold">Payment Not Completed</h1>
                <p className="text-xs text-muted-foreground">
                  No charge was taken. You can scan the QR code again to retry.
                </p>
              </>
            )}
          </CardContent>
          <CardFooter className="justify-center border-t pt-4">
            <Button asChild variant="outline" size="sm">
              <Link href="/">Visit Community Hub</Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
      <Card className="w-full max-w-md shadow-lg overflow-hidden border-t-4 border-t-teal-600">
        {potLoading ? (
          <CardContent className="py-16 flex justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
          </CardContent>
        ) : potError || !pot ? (
          <CardContent className="py-12 text-center space-y-2">
            <XCircle className="h-10 w-10 text-rose-500 mx-auto" />
            <h1 className="text-lg font-bold">Unavailable</h1>
            <p className="text-xs text-muted-foreground">{potError}</p>
          </CardContent>
        ) : (
          <>
            <CardHeader className="bg-gradient-to-r from-teal-600 to-sky-600 text-white text-center space-y-2">
              <div className="mx-auto w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center">
                {merchantType === 'courier' ? <Truck className="h-6 w-6" /> : <Store className="h-6 w-6" />}
              </div>
              <Badge className="mx-auto bg-white/20 text-white border-white/30 text-[10px]">
                {merchantName}
              </Badge>
              <CardTitle className="text-xl font-black">{pot.title}</CardTitle>
              {pot.description && (
                <CardDescription className="text-sky-50 text-xs">{pot.description}</CardDescription>
              )}
            </CardHeader>

            <CardContent className="pt-5">
              <form onSubmit={handlePayNow} className="space-y-4">
                {pot.presetAmounts && pot.presetAmounts.length > 0 && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold">Select Amount</Label>
                    <div className="grid grid-cols-4 gap-2">
                      {pot.presetAmounts.map((amt) => (
                        <Button
                          key={amt}
                          type="button"
                          variant={amountPounds === String(amt) ? 'default' : 'outline'}
                          onClick={() => setAmountPounds(String(amt))}
                          className={
                            amountPounds === String(amt)
                              ? 'bg-teal-600 hover:bg-teal-700 text-white font-bold'
                              : 'font-bold'
                          }
                        >
                          £{amt}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                {pot.allowCustomAmount !== false && (
                  <div className="space-y-1">
                    <Label htmlFor="custom-pay" className="text-xs font-bold">Amount (£ GBP)</Label>
                    <Input
                      id="custom-pay"
                      type="number"
                      step="0.01"
                      min="0.50"
                      required
                      value={amountPounds}
                      onChange={(e) => setAmountPounds(e.target.value)}
                      className="text-lg font-black h-11"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <Label htmlFor="pay-note" className="text-xs font-semibold">Note / Reference (Optional)</Label>
                  <Input
                    id="pay-note"
                    placeholder="e.g. Order # or Thank you!"
                    value={customerNote}
                    onChange={(e) => setCustomerNote(e.target.value)}
                    className="text-xs"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={paying}
                  className="w-full h-12 bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-700 hover:to-sky-700 text-white font-black text-sm gap-2"
                >
                  {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
                  Pay £{Number(amountPounds || 0).toFixed(2)} Now
                </Button>

                <p className="text-[11px] text-center text-muted-foreground flex items-center justify-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Secure payment via Stripe (Apple Pay, Google Pay &amp; Card)
                </p>
              </form>
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
}

export default function PayMerchantPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-teal-600" />
        </div>
      }
    >
      <PayMerchantInner />
    </React.Suspense>
  );
}
