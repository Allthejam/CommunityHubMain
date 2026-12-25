'use client';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from "@/components/ui/card";
import {
  LayoutDashboard,
  PlusCircle,
  Loader2,
  Megaphone,
  Calendar,
  CreditCard,
  Eye,
  Pencil,
  Building,
  Store,
  ShoppingBag,
  GalleryHorizontal,
  Percent,
  Info,
  Share2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import Image from "next/image";
import React, { useEffect, useState, Suspense } from "react";
import { collection, query, where, doc } from "firebase/firestore";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { useRouter, useSearchParams } from "next/navigation";
import { useUser, useFirestore, useCollection, useMemoFirebase, useDoc } from "@/firebase";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { getPricingPlans, type Plan, type StorefrontPlan } from '@/lib/actions/pricingActions';
import { DEFAULT_BUSINESS_PLAN, DEFAULT_STOREFRONT_PLAN } from '@/lib/types/pricing';
import { createCheckoutSession, createCustomerPortalLink } from "@/lib/actions/stripeActions";
import { differenceInDays } from "date-fns";
import { BusinessStatusBadge } from "@/components/business-status-badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CreateEventForm } from "@/components/create-event-form";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PartnerBulletinBox } from "@/components/partner-bulletin-box";


type BusinessListing = {
  id: string;
  businessName: string;
  name?: string; // For backwards compatibility
  shortDescription: string;
  logoImage?: string;
  accountType?: string;
  status: "Pending Approval" | "Approved" | "Requires Amendment" | "Declined" | "Subscribed" | "Draft" | "Hidden";
  storefrontSubscription?: boolean;
  createdAt?: { toDate: () => Date };
  listingSubscriptionStatus?: 'pending_cancellation';
  listingSubscriptionExpiresAt?: { toDate: () => Date };
  primaryCommunityId: string;
};

type Advert = {
    id: string;
    title: string;
    image?: string;
    type: 'featured' | 'partner';
};

type CommunityEvent = {
    id: string;
    title: string;
    image?: string;
}

const BusinessCard = ({ business, onSubscribe, onManageBilling }: { business: BusinessListing, onSubscribe: (businessId: string, communityId: string, isStorefront: boolean) => void, onManageBilling: () => void }) => {
    const [isRedirecting, setIsRedirecting] = React.useState<boolean>(false);
    const { toast } = useToast();
    
    const handleSubscribeClick = async (isStorefront: boolean) => {
        setIsRedirecting(true);
        await onSubscribe(business.id, business.primaryCommunityId, isStorefront);
    }

    const handleCopyPublicLink = () => {
        const origin = typeof window !== 'undefined' ? window.location.origin : 'https://my-community-hub.co.uk';
        const url = `${origin}/businesses/${business.id}`;
        navigator.clipboard?.writeText(url).then(() => {
            toast({
                title: 'Public Website Link Copied!',
                description: 'Share this Google-searchable High Street link on Facebook, flyers, or business cards.',
            });
        }).catch(() => {});
    };
    
    return (
        <Card className="col-span-1 overflow-hidden">
            <div className="relative">
                <Image
                    src={business.logoImage || "https://picsum.photos/400/200"}
                    alt={business.businessName || business.name || 'Business Logo'}
                    width={400}
                    height={200}
                    className="w-full h-32 object-contain bg-muted p-2"
                />
            </div>
            <CardHeader>
                <div className="flex justify-between items-start">
                     <CardTitle className="text-lg">{business.businessName || business.name}</CardTitle>
                     <BusinessStatusBadge 
                        status={business.status} 
                        createdAt={business.createdAt}
                        listingSubscriptionStatus={business.listingSubscriptionStatus}
                        listingSubscriptionExpiresAt={business.listingSubscriptionExpiresAt}
                     />
                </div>
                <CardDescription className="line-clamp-2 text-xs">{business.shortDescription || "No description."}</CardDescription>
            </CardHeader>
            <CardFooter className="flex flex-col gap-2">
                <div className="flex w-full gap-2">
                    <Button asChild variant="secondary" size="sm" className="flex-1">
                        <Link href={`/businesses/${business.id}`}>
                            <Eye className="mr-2 h-4 w-4" /> View
                        </Link>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="flex-1">
                        <Link href={`/business/businesses/edit/${business.id}`}>
                            <Pencil className="mr-2 h-4 w-4" /> Edit
                        </Link>
                    </Button>
                </div>
                <Button type="button" variant="outline" size="sm" className="w-full text-xs border-teal-300 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40" onClick={handleCopyPublicLink}>
                    <Share2 className="mr-2 h-3.5 w-3.5" /> Copy Public Google Link
                </Button>
                {business.status === 'Approved' && (
                    <Button size="sm" className="w-full" onClick={() => handleSubscribeClick(false)} disabled={isRedirecting}>
                        {isRedirecting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <CreditCard className="mr-2 h-4 w-4"/>}
                        Subscribe
                    </Button>
                )}
                 {business.status === 'Subscribed' && !business.storefrontSubscription && (
                    <Button size="sm" className="w-full" onClick={() => handleSubscribeClick(true)} disabled={isRedirecting}>
                        {isRedirecting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Store className="mr-2 h-4 w-4"/>}
                        Upgrade to Storefront
                    </Button>
                )}
                 {business.status === 'Subscribed' && (
                    <Button size="sm" variant="outline" className="w-full" onClick={onManageBilling}>
                        Manage Billing
                    </Button>
                )}
            </CardFooter>
        </Card>
    )
};

const ContentCard = ({ item, type }: { item: Advert | CommunityEvent, type: 'advert' | 'event' }) => (
    <Card className="overflow-hidden">
        <Image src={item.image || 'https://picsum.photos/400/200'} alt={item.title} width={400} height={200} className="w-full h-32 object-cover bg-muted" />
        <CardHeader>
            <CardTitle className="text-base truncate">{item.title}</CardTitle>
        </CardHeader>
        <CardFooter>
            <Button variant="secondary" size="sm" asChild>
                <Link href={`/business/${type}s/edit/${item.id}`}>Manage</Link>
            </Button>
        </CardFooter>
    </Card>
);

const ContentSection = ({ title, description, items, type, loading, onCreateClick }: { title: string, description: string, items: (Advert[] | CommunityEvent[]), type: 'advert' | 'event', loading: boolean, onCreateClick: () => void }) => {
    const itemsToDisplay = Array.isArray(items) ? items.slice(0, 4) : [];

    return (
    <Card className="col-span-1 md:col-span-3">
        <CardHeader className="flex-row justify-between items-center">
            <div>
                <CardTitle>{title}</CardTitle>
                <CardDescription>{description}</CardDescription>
            </div>
             <Button onClick={onCreateClick}>
                <PlusCircle className="mr-2 h-4 w-4" />
                Create New
            </Button>
        </CardHeader>
        <CardContent>
            {loading ? (
                 <div className="flex justify-center items-center h-48">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
            ) : itemsToDisplay.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {itemsToDisplay.map(item => <ContentCard key={item.id} item={item as Advert & CommunityEvent} type={type} />)}
                </div>
            ) : (
                <div className="text-center text-muted-foreground py-8">
                    <p>No active {title.toLowerCase()} found.</p>
                </div>
            )}
        </CardContent>
    </Card>
    );
};


function BusinessDashboardPageContent() {
  const { user, isUserLoading: authLoading } = useUser();
  const db = useFirestore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  
  const [businessPlan, setBusinessPlan] = React.useState<Plan | null>(null);
  const [storefrontPlan, setStorefrontPlan] = React.useState<StorefrontPlan | null>(null);
  const [isRedirecting, setIsRedirecting] = React.useState<string | null>(null);
  const [loadingPlans, setLoadingPlans] = React.useState(true);

  const [isCreateEventDialogOpen, setIsCreateEventDialogOpen] = React.useState(false);

  const userProfileRef = useMemoFirebase(() => (user ? doc(db, 'users', user.uid) : null), [user, db]);
  const { data: userProfile } = useDoc(userProfileRef);

  const liveBusinessPlanRef = useMemoFirebase(() => (db ? doc(db, 'pricing_plans', 'business') : null), [db]);
  const { data: liveBusinessPlan } = useDoc<Plan>(liveBusinessPlanRef);
  const liveStorefrontPlanRef = useMemoFirebase(() => (db ? doc(db, 'pricing_plans', 'storefront') : null), [db]);
  const { data: liveStorefrontPlan } = useDoc<StorefrontPlan>(liveStorefrontPlanRef);

  const effectiveBusinessPlan = React.useMemo<Plan>(() => ({
    ...DEFAULT_BUSINESS_PLAN,
    ...(businessPlan || {}),
    ...(liveBusinessPlan || {}),
  }), [businessPlan, liveBusinessPlan]);

  const effectiveStorefrontPlan = React.useMemo<StorefrontPlan>(() => ({
    ...DEFAULT_STOREFRONT_PLAN,
    ...(storefrontPlan || {}),
    ...(liveStorefrontPlan || {}),
  }), [storefrontPlan, liveStorefrontPlan]);
  
  const ownedBusinessesQuery = useMemoFirebase(() => (user ? query(collection(db, 'businesses'), where('ownerId', '==', user.uid)) : null), [user, db]);
  const teamBusinessesQuery = useMemoFirebase(() => (user ? query(collection(db, 'businesses'), where('teamMemberIds', 'array-contains', user.uid)) : null), [user, db]);

  const { data: ownedBusinesses, isLoading: loadingOwned } = useCollection<BusinessListing>(ownedBusinessesQuery);
  const { data: teamBusinesses, isLoading: loadingTeam } = useCollection<BusinessListing>(teamBusinessesQuery);
  
  const businesses = React.useMemo(() => {
    const all = new Map<string, BusinessListing>();
    const owned = (ownedBusinesses || []).filter(b => b.accountType !== 'courier');
    const team = (teamBusinesses || []).filter(b => b.accountType !== 'courier');

    owned.forEach(b => all.set(b.id, { ...b, businessName: b.businessName || b.name || 'Untitled Business' }));
    team.forEach(b => all.set(b.id, { ...b, businessName: b.businessName || b.name || 'Untitled Business' }));
    return Array.from(all.values());
  }, [ownedBusinesses, teamBusinesses]);

  const businessIds = React.useMemo(() => businesses.map(b => b.id), [businesses]);

  const advertQuery = useMemoFirebase(() => {
    if (!businessIds || businessIds.length === 0) return null;
    // Firestore forbids combining two `in` filters in one query; filter status client-side
    return query(collection(db, 'adverts'), where('businessId', 'in', businessIds.slice(0, 30)));
  }, [businessIds, db]);
  const eventQuery = useMemoFirebase(() => {
    if (!businessIds || businessIds.length === 0) return null;
    return query(collection(db, 'events'), where('businessId', 'in', businessIds.slice(0, 30)));
  }, [businessIds, db]);
  
  const { data: rawAdverts, isLoading: advertsLoading } = useCollection<Advert & { status?: string }>(advertQuery);
  const { data: rawEvents, isLoading: eventsLoading } = useCollection<CommunityEvent & { status?: string }>(eventQuery);

  const adverts = React.useMemo(
    () => (rawAdverts || []).filter((a) => !a.status || ['Active', 'Approved'].includes(a.status)),
    [rawAdverts]
  );
  const events = React.useMemo(
    () => (rawEvents || []).filter((e) => !e.status || ['Live', 'Upcoming'].includes(e.status)),
    [rawEvents]
  );

  const loadingBusinesses = authLoading || loadingOwned || loadingTeam;

  // Monitor for real-time status change after payment
  React.useEffect(() => {
      const paidBusinessId = searchParams.get('bid');
      const paymentStatus = searchParams.get('payment');
      
      if (paymentStatus === 'success' && paidBusinessId) {
          const paidBusiness = businesses.find(b => b.id === paidBusinessId);
          
          if (paidBusiness && paidBusiness.status === 'Subscribed') {
            toast({ 
                title: 'Subscription Active!', 
                description: `"${paidBusiness.businessName}" has been successfully updated in our database.` 
            });
            router.replace('/business/dashboard');
          }
      }
  }, [searchParams, toast, businesses, router]);

  React.useEffect(() => {
      const fetchPlans = async () => {
          setLoadingPlans(true);
          try {
              const plans = await getPricingPlans();
              setBusinessPlan(plans.business);
              setStorefrontPlan(plans.storefront);
          } catch (err) {
              console.error('Failed to load pricing plans:', err);
          } finally {
              setLoadingPlans(false);
          }
      };
      fetchPlans();
  }, []);

  const handleSubscribe = async (businessId: string, communityId: string, isStorefront: boolean) => {
    if (!user || !userProfile) return;
    setIsRedirecting(businessId);

    const sessionResult = await createCheckoutSession({
        uid: user.uid,
        email: user.email!,
        name: userProfile.name,
        purchaseType: isStorefront ? 'storefront_subscription' : 'listing_subscription',
        mode: 'subscription',
        successUrlPath: `/business/dashboard?payment=success`,
        cancelUrlPath: `/business/dashboard`,
        businessId: businessId,
        communityId: communityId,
        subscriptionType: isStorefront ? 'storefront' : 'listing',
    });

    if (sessionResult.url) {
        router.push(sessionResult.url);
    } else {
        toast({ title: "Error", description: sessionResult.error, variant: "destructive" });
        setIsRedirecting(null);
    }
  };

  const handleManageBilling = async () => {
    if (!user) return;
    setIsRedirecting('manage');
    const result = await createCustomerPortalLink({userId: user.uid, returnPath: '/business/dashboard'});
    if ('url' in result && result.url) {
        window.location.href = result.url;
    } else {
        toast({ title: "Error", description: 'url' in result ? "Could not create billing portal link." : result.error, variant: "destructive" });
        setIsRedirecting(null);
    }
  };


  return (
    <>
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight font-headline flex items-center gap-2">
            <LayoutDashboard className="h-8 w-8" />
            Business Dashboard
        </h1>
        <p className="text-muted-foreground">
            Welcome to your business dashboard. Manage your listings, adverts, events, and finances.
        </p>
      </div>

      {/* Private HQ Partner Bulletin Box (Hidden from General Residents) */}
      <PartnerBulletinBox dashboardGroup="businesses" />
      
       {searchParams.get('payment') === 'success' && (
           <Alert className="bg-blue-50 border-blue-200">
               <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
               <AlertTitle>Verifying with Stripe...</AlertTitle>
               <AlertDescription>Waiting for server confirmation. This takes a few seconds.</AlertDescription>
           </Alert>
       )}

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
             <Card>
                <CardHeader>
                    <CardTitle className="text-primary">Business Listing</CardTitle>
                </CardHeader>
                <CardContent>
                    {loadingPlans && !liveBusinessPlan ? <Skeleton className="h-9 w-24" /> : <p className="text-3xl font-bold">£{effectiveBusinessPlan.monthlyPrice}<span className="text-sm font-normal text-muted-foreground">/month</span></p>}
                </CardContent>
             </Card>
              <Card>
                <CardHeader>
                    <CardTitle className="text-primary">Storefront Add-on</CardTitle>
                </CardHeader>
                <CardContent>
                     {loadingPlans && !liveStorefrontPlan ? <Skeleton className="h-9 w-24" /> : <p className="text-3xl font-bold">£{effectiveStorefrontPlan.monthlyPrice}<span className="text-sm font-normal text-muted-foreground">/month</span></p>}
                </CardContent>
             </Card>
             <Card className="col-span-1 md:col-span-2">
                <CardHeader>
                    <CardTitle>Included Features</CardTitle>
                </CardHeader>
                 <CardContent className="grid grid-cols-2 gap-4 text-sm">
                    {loadingPlans && !liveBusinessPlan ? (
                      <>
                        <Skeleton className="h-5 w-32" />
                        <Skeleton className="h-5 w-32" />
                        <Skeleton className="h-5 w-32" />
                      </>
                    ) : (
                      <>
                        <p className="flex items-center gap-2"><ShoppingBag className="h-4 w-4 text-primary"/> Up to {effectiveBusinessPlan.adverts ?? DEFAULT_BUSINESS_PLAN.adverts} free adverts</p>
                        <p className="flex items-center gap-2"><Calendar className="h-4 w-4 text-primary"/> Up to {effectiveBusinessPlan.events ?? DEFAULT_BUSINESS_PLAN.events} free events/year</p>
                        <p className="flex items-center gap-2"><GalleryHorizontal className="h-4 w-4 text-primary"/> {effectiveBusinessPlan.galleryImages ?? DEFAULT_BUSINESS_PLAN.galleryImages} gallery images</p>
                      </>
                    )}
                </CardContent>
             </Card>
      </div>

       <div className="grid gap-6">
             <Card className="col-span-1 md:col-span-3">
                <CardHeader className="flex-row justify-between items-center">
                    <div>
                        <CardTitle>Your Business Listings</CardTitle>
                        <CardDescription>Manage all your businesses from one place.</CardDescription>
                    </div>
                     <Button asChild>
                        <Link href="/business/businesses/create">
                            <PlusCircle className="mr-2 h-4 w-4" />
                            Create New Business
                        </Link>
                    </Button>
                </CardHeader>
                <CardContent>
                    {loadingBusinesses ? (
                        <div className="flex justify-center items-center h-40">
                             <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                        </div>
                    ) : businesses && businesses.length > 0 ? (
                        <>
                        <Alert variant="default" className="mb-4">
                            <Info className="h-4 w-4" />
                            <AlertDescription>
                                Please note: Any edits or amendments made to an existing business listing will require the listing to be re-submitted for approval by the community leader.
                            </AlertDescription>
                        </Alert>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {businesses.slice(0,3).map(biz => <BusinessCard key={biz.id} business={biz} onSubscribe={handleSubscribe} onManageBilling={handleManageBilling} />)}
                        </div>
                        </>
                    ) : (
                         <div className="text-center text-muted-foreground py-8 border-2 border-dashed rounded-lg">
                            <p>You haven't created any business listings yet.</p>
                             <Button asChild variant="link">
                                <Link href="/business/businesses/create">Create your first business listing now</Link>
                            </Button>
                        </div>
                    )}
                </CardContent>
                 {businesses && businesses.length > 3 && (
                    <CardFooter>
                        <Button asChild variant="outline">
                            <Link href="/business/listings">Manage All Listings</Link>
                        </Button>
                    </CardFooter>
                )}
            </Card>
            <ContentSection title="Active Adverts" description="Your currently active campaigns." items={adverts} type="advert" loading={loadingBusinesses || advertsLoading} onCreateClick={() => router.push('/business/adverts/create')} />
            <ContentSection title="Active & Upcoming Events" description="Your currently active and upcoming events." items={events} type="event" loading={loadingBusinesses || eventsLoading} onCreateClick={() => setIsCreateEventDialogOpen(true)} />
      </div>
    </div>
     <Dialog open={isCreateEventDialogOpen} onOpenChange={setIsCreateEventDialogOpen}>
        <DialogContent className="sm:max-w-3xl grid grid-rows-[auto,minmax(0,1fr),auto] p-0 max-h-[90vh]">
            <DialogHeader className="p-6 pb-2">
                <DialogTitle>Create New Community Event</DialogTitle>
            </DialogHeader>
            <ScrollArea className="h-auto">
                <div className="px-6 pb-6">
                <CreateEventForm onSaveSuccess={() => setIsCreateEventDialogOpen(false)} />
                </div>
            </ScrollArea>
        </DialogContent>
    </Dialog>
    </>
  );
}

export default function BusinessDashboardPage() {
    return (
        <Suspense>
            <BusinessDashboardPageContent />
        </Suspense>
    )
}
