
'use client';
import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from './ui/card';
import { mockPartners } from '@/lib/mock-data';
import Image from 'next/image';
import { FittedCardImage } from '@/components/ui/fitted-card-image';
import { Button } from './ui/button';
import Link from 'next/link';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from './ui/dialog';
import { ExternalLink, Loader2, ArrowRight } from 'lucide-react';
import { Carousel, CarouselContent, CarouselItem } from './ui/carousel';
import Autoplay from "embla-carousel-autoplay"
import { useFirestore, useCollection, useMemoFirebase, useUser, useDoc } from '@/firebase';
import { collection, query, where, doc, getDoc } from 'firebase/firestore';
import { ScrollArea } from './ui/scroll-area';

type PartnerAd = {
  id: string;
  headline: string;
  image?: string;
  link?: string;
  websiteLink?: string;
  websiteUrl?: string;
  url?: string;
  primaryLinkType?: 'website' | 'email' | 'profile';
  emailAddress?: string;
  fullDescription?: string;
  description?: string; // for mock data
  logo?: { imageUrl: string; imageHint: string; }; // for mock data
  name?: string; // for mock data
  targetCountries?: string[];
  targetAgeRanges?: string[];
  targetGender?: 'all' | 'male' | 'female';
  type: 'featured' | 'partner';
  targetCategories?: string[];
  status: 'Active' | 'Scheduled';
  startDate?: { toDate: () => Date };
  endDate?: { toDate: () => Date };
};

function getPartnerUrl(partner: PartnerAd | any): string | null {
  if (partner.primaryLinkType === 'email' && partner.emailAddress) {
    return `mailto:${partner.emailAddress}`;
  }
  const raw = partner.websiteLink || partner.link || partner.websiteUrl || partner.url || '';
  if (!raw || typeof raw !== 'string' || raw.trim() === '' || raw.trim() === '#') return null;
  const trimmed = raw.trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function ValuedPartners({ layout = 'fade' }: { layout?: 'fade' | 'carousel' }) {
    const { user, isUserLoading } = useUser();
    const db = useFirestore();
    const userProfileRef = useMemoFirebase(() => (user ? doc(db, 'users', user.uid) : null), [user, db]);
    const { data: userProfile, isLoading: profileLoading } = useDoc(userProfileRef);

    const partnersQuery = useMemoFirebase(() => {
        if (!db) return null;
        return query(
            collection(db, 'adverts'),
            where('status', 'in', ['Active', 'Scheduled']), // Fetch both
            where('type', '==', 'partner') // Only partner ads
        );
    }, [db]);
    
    const { data: activeAdverts, isLoading: partnersLoading } = useCollection<PartnerAd>(partnersQuery);
    
    const [randomPartners, setRandomPartners] = React.useState<any[]>([]);
    const [currentIndex, setCurrentIndex] = React.useState(0);
    const plugin = React.useRef(
      Autoplay({ delay: 3000, stopOnInteraction: true })
    )

    React.useEffect(() => {
        if (partnersLoading || profileLoading) return;

        const sourceAds = (activeAdverts && activeAdverts.length > 0) ? activeAdverts : mockPartners.map(p => ({
            id: p.id,
            headline: p.name,
            image: p.logo?.imageUrl,
            link: '#',
            fullDescription: p.description,
            status: 'Active'
        } as PartnerAd));
        
        const now = new Date();
        const validDateAds = sourceAds.filter(ad => {
            const startDate = (ad as any).startDate?.toDate ? (ad as any).startDate.toDate() : null;
            const endDate = (ad as any).endDate?.toDate ? (ad as any).endDate.toDate() : null;

            if (ad.status === 'Active') {
                if (endDate && now > endDate) return false;
                return true;
            }
            
            if (ad.status === 'Scheduled') {
                if (startDate && now >= startDate) {
                    if (endDate && now > endDate) return false;
                    return true;
                }
                return false;
            }
            
            return false;
        });

        let eligibleAds: PartnerAd[] = [];
        
        if (user && userProfile && userProfile.settings?.adPersonalization) {
            const userCategories = userProfile.settings.selectedCategories || [];
            
            if (userCategories.length === 0) {
                 eligibleAds = validDateAds;
            } else {
                 eligibleAds = validDateAds.filter(ad => {
                    const categoryMatch = !ad.targetCategories || ad.targetCategories.length === 0 || ad.targetCategories.some(cat => userCategories.includes(cat));
                    return categoryMatch;
                });
            }
        } else {
             eligibleAds = validDateAds;
        }
        
        if (eligibleAds.length === 0 && validDateAds.length > 0) {
            eligibleAds = validDateAds;
        }

        const shuffled = [...eligibleAds].sort(() => 0.5 - Math.random());
        setRandomPartners(shuffled);

    }, [activeAdverts, user, userProfile, partnersLoading, profileLoading]);
    
     React.useEffect(() => {
        if (layout === 'fade' && randomPartners.length > 1) {
            const timer = setInterval(() => {
                setCurrentIndex(prevIndex => (prevIndex + 1) % randomPartners.length);
            }, 3000); // Change image every 3 seconds

            return () => clearInterval(timer);
        }
    }, [randomPartners.length, layout]);

    const isLoading = isUserLoading || profileLoading || partnersLoading;

    if (isLoading) {
        return (
             <Card>
                <CardHeader>
                    <CardTitle>Our Valued Partners</CardTitle>
                    <CardDescription>Organizations we work with to improve our communities.</CardDescription>
                </CardHeader>
                <CardContent className="h-24 flex justify-center items-center">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </CardContent>
            </Card>
        );
    }
    
    if (randomPartners.length === 0) return null;

    if (layout === 'carousel') {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Our Valued Partners</CardTitle>
                    <CardDescription>Organizations we work with to improve our communities.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Carousel
                        opts={{
                            align: "start",
                            loop: randomPartners.length > 2,
                        }}
                        plugins={[plugin.current]}
                        onMouseEnter={plugin.current.stop}
                        onMouseLeave={plugin.current.reset}
                        className="w-full"
                    >
                        <CarouselContent className="-ml-4">
                            {randomPartners.map((partner, index) => (
                                <CarouselItem key={`${partner.id}-${index}`} className="pl-4 basis-1/2 md:basis-1/3 lg:basis-1/4">
                                     <Dialog>
                                        <DialogTrigger asChild>
                                            <div className="block group w-full flex-shrink-0 cursor-pointer p-4 border rounded-lg hover:shadow-md h-full">
                                                <div className="flex flex-col items-center text-center gap-2 h-full justify-between">
                                                    {partner.image && (
                                                        <FittedCardImage
                                                            src={partner.image}
                                                            alt={partner.headline}
                                                            className="h-16 w-32 rounded"
                                                        />
                                                    )}
                                                    <p className="text-xs font-medium text-muted-foreground group-hover:text-primary transition-colors truncate w-full">{partner.headline}</p>
                                                </div>
                                            </div>
                                        </DialogTrigger>
                                        <DialogContent className="sm:max-w-xl">
                                            <DialogHeader>
                                                <DialogTitle>{partner.headline}</DialogTitle>
                                            </DialogHeader>
                                            <ScrollArea className="max-h-[60vh] pr-6">
                                                <div className="py-4 space-y-4">
                                                    {partner.image && (
                                                        <FittedCardImage
                                                            src={partner.image}
                                                            alt={partner.headline}
                                                            className="w-full aspect-video rounded-md"
                                                            imgClassName="p-2"
                                                        />
                                                    )}
                                                    <div className="prose dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: partner.fullDescription || partner.description }} />
                                                </div>
                                            </ScrollArea>
                                            <DialogFooter>
                                                {(() => {
                                                    const partnerUrl = getPartnerUrl(partner);
                                                    const isEmail = partner.primaryLinkType === 'email';
                                                    if (!partnerUrl) {
                                                        return (
                                                            <Button variant="outline" disabled className="opacity-50">
                                                                <ExternalLink className="mr-2 h-4 w-4" />
                                                                Visit Site
                                                            </Button>
                                                        );
                                                    }
                                                    return (
                                                        <Button asChild variant="outline">
                                                            <a href={partnerUrl} target="_blank" rel="noopener noreferrer">
                                                                <ExternalLink className="mr-2 h-4 w-4" />
                                                                {isEmail ? 'Contact Us' : 'Visit Site'}
                                                            </a>
                                                        </Button>
                                                    );
                                                })()}
                                            </DialogFooter>
                                        </DialogContent>
                                    </Dialog>
                                </CarouselItem>
                            ))}
                        </CarouselContent>
                    </Carousel>
                </CardContent>
                <CardFooter>
                    <Button variant="outline" asChild>
                        <Link href="/national-advertisers">
                            See All Partners <ArrowRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                </CardFooter>
            </Card>
        );
    }

    return (
        <Card className="overflow-hidden">
        <CardHeader>
            <CardTitle>Our Valued Partners</CardTitle>
            <CardDescription>Organizations we work with to improve our communities.</CardDescription>
        </CardHeader>
        <CardContent>
             <div className="relative h-24 w-full">
                {randomPartners.map((partner, index) => (
                    <Dialog key={`${partner.id}-${index}`}>
                        <DialogTrigger asChild>
                            <div
                                className="absolute inset-0 flex items-center justify-center transition-opacity duration-1000"
                                style={{ opacity: index === currentIndex ? 1 : 0, pointerEvents: index === currentIndex ? 'auto' : 'none' }}
                            >
                                <div className="block group w-full flex-shrink-0 cursor-pointer p-4">
                                    <div className="flex flex-col items-center text-center gap-2">
                                        {partner.image && (
                                            <FittedCardImage
                                                src={partner.image}
                                                alt={partner.headline}
                                                className="h-16 w-32 rounded"
                                            />
                                        )}
                                        <p className="text-xs font-medium text-muted-foreground group-hover:text-primary transition-colors truncate w-full">{partner.headline}</p>
                                    </div>
                                </div>
                            </div>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-xl">
                            <DialogHeader>
                                <DialogTitle>{partner.headline}</DialogTitle>
                            </DialogHeader>
                            <ScrollArea className="max-h-[60vh] pr-6">
                                <div className="py-4 space-y-4">
                                    {partner.image && (
                                        <FittedCardImage
                                            src={partner.image}
                                            alt={partner.headline}
                                            className="w-full aspect-video rounded-md"
                                            imgClassName="p-2"
                                        />
                                    )}
                                    <div className="prose dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: partner.fullDescription || partner.description }} />
                                </div>
                            </ScrollArea>
                            <DialogFooter>
                                {(() => {
                                    const partnerUrl = getPartnerUrl(partner);
                                    const isEmail = partner.primaryLinkType === 'email';
                                    if (!partnerUrl) {
                                        return (
                                            <Button variant="outline" disabled className="opacity-50">
                                                <ExternalLink className="mr-2 h-4 w-4" />
                                                Visit Site
                                            </Button>
                                        );
                                    }
                                    return (
                                        <Button asChild variant="outline">
                                            <a href={partnerUrl} target="_blank" rel="noopener noreferrer">
                                                <ExternalLink className="mr-2 h-4 w-4" />
                                                {isEmail ? 'Contact Us' : 'Visit Site'}
                                            </a>
                                        </Button>
                                    );
                                })()}
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                ))}
            </div>
        </CardContent>
        </Card>
    );
}
