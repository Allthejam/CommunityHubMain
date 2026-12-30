
'use client';
import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from './ui/card';
import { mockCharities } from '@/lib/mock-data';
import Image from 'next/image';
import { FittedCardImage } from '@/components/ui/fitted-card-image';
import { HeartHandshake, Loader2, ArrowRight } from 'lucide-react';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from './ui/select';
import { Button } from './ui/button';
import Link from 'next/link';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { ScrollArea } from './ui/scroll-area';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where } from 'firebase/firestore';
import { useIsMobile } from '@/hooks/use-mobile';
import { Carousel, CarouselContent, CarouselItem } from "@/components/ui/carousel";
import Autoplay from "embla-carousel-autoplay";
import { shuffleArray } from "@/lib/utils";
import { useCommunityNetwork } from "@/hooks/use-community-network";
import { NetworkOriginBadge } from "@/components/community-network-banner";

type Charity = {
  id: string;
  title: string;
  category: string;
  description: string;
  image?: string;
  dataAiHint?: string;
  website?: string;
  communityId?: string;
  status?: string;
};

// This is the structure for the mock data
type MockCharity = {
    id: number;
    title: string;
    category: string;
    description: string;
    image?: {
        imageUrl: string;
        imageHint: string;
    };
};

const CharityDialogContent = ({ charity, originCommunityName }: { charity: Charity; originCommunityName?: string | null }) => (
    <>
        <DialogHeader className="p-6 pb-2">
            {originCommunityName && (
              <div className="mb-1">
                <NetworkOriginBadge communityName={originCommunityName} />
              </div>
            )}
            <DialogTitle>{charity.title}</DialogTitle>
            <DialogDescription>
               Local Charity
            </DialogDescription>
        </DialogHeader>
        <div className="grid overflow-y-auto">
          <ScrollArea className="max-h-[60vh] px-6">
              <div className="space-y-4 pr-1 pb-4">
                  {charity.image && (
                      <FittedCardImage
                          src={charity.image}
                          alt={charity.title}
                          className="w-full aspect-video rounded-md"
                      />
                  )}
                  <div 
                    className="text-sm text-muted-foreground prose dark:prose-invert max-w-none"
                    dangerouslySetInnerHTML={{ __html: charity.description }}
                  />
              </div>
          </ScrollArea>
        </div>
         <DialogFooter className="p-6 pt-4 border-t sm:justify-start">
            {charity.website ? (
                <Button asChild>
                    <Link href={!charity.website.startsWith('http') ? `https://${charity.website}` : charity.website} target="_blank" rel="noopener noreferrer">
                        Donate or Volunteer
                    </Link>
                </Button>
            ) : (
                <Button disabled>No Website Provided</Button>
            )}
        </DialogFooter>
    </>
);

const CharityCard = ({ charity, originCommunityName }: { charity: Charity; originCommunityName?: string | null }) => (
     <Dialog>
        <DialogTrigger asChild>
            <Card className="flex flex-col overflow-hidden group cursor-pointer hover:shadow-lg transition-shadow h-full">
                <CardHeader className="p-0">
                    <div className="relative">
                      {charity.image ? (
                          <FittedCardImage
                              src={charity.image}
                              alt={charity.title}
                              className="w-full aspect-square"
                              imgClassName="transition-transform duration-300 group-hover:scale-105"
                              dataAiHint={charity.dataAiHint || 'charity'}
                          />
                      ) : (
                          <div className="relative w-full aspect-square bg-muted" />
                      )}
                      {originCommunityName && (
                        <div className="absolute top-2.5 left-2.5">
                          <NetworkOriginBadge communityName={originCommunityName} />
                        </div>
                      )}
                    </div>
                </CardHeader>
                <CardContent className="p-4 flex-grow">
                    <h3 className="font-semibold text-lg line-clamp-2 h-14">{charity.title}</h3>
                </CardContent>
                <CardFooter className="p-4 pt-0 mt-auto">
                    <div className="text-sm font-medium text-primary w-full text-center">Learn More</div>
                </CardFooter>
            </Card>
        </DialogTrigger>
        <DialogContent className="sm:max-w-lg grid grid-rows-[auto,minmax(0,1fr),auto] p-0 max-h-[90vh]">
           <CharityDialogContent charity={charity} originCommunityName={originCommunityName} />
        </DialogContent>
     </Dialog>
);


export function LocalCharitiesFeed({ communityId }: { communityId: string | null }) {
  const [displayCount, setDisplayCount] = React.useState(3);
  const db = useFirestore();
  const isMobile = useIsMobile();
  const plugin = React.useRef(Autoplay({ delay: 5000, stopOnInteraction: true }));
  const { isCollectiveView, effectiveCommunityIds, getCommunityLocatedLabel } = useCommunityNetwork(communityId);

  const charitiesQuery = useMemoFirebase(() => {
    if (!communityId || !db || effectiveCommunityIds.length === 0) return null;
    if (isCollectiveView && effectiveCommunityIds.length > 1) {
      return query(
        collection(db, "charities"),
        where("communityId", "in", effectiveCommunityIds)
      );
    }
    return query(
        collection(db, "charities"),
        where("communityId", "==", communityId),
        where("status", "==", "Active")
    );
  }, [db, communityId, isCollectiveView, effectiveCommunityIds]);

  const { data: rawLiveCharities, isLoading: charitiesLoading } = useCollection<Charity>(charitiesQuery);
  const liveCharities = React.useMemo(
    () => (rawLiveCharities || []).filter((c) => !c.status || c.status === "Active"),
    [rawLiveCharities]
  );
  const [shuffledCharities, setShuffledCharities] = React.useState<Charity[]>([]);

  React.useEffect(() => {
    const raw = (liveCharities && liveCharities.length > 0)
      ? liveCharities
      : mockCharities.map(c => ({
          ...c,
          id: String(c.id),
          image: c.image?.imageUrl,
          dataAiHint: c.image?.imageHint
      } as Charity));
    // Fair exposure: Randomize charities on each visit
    setShuffledCharities(shuffleArray(raw as Charity[]));
  }, [liveCharities]);

  const charitiesToDisplay = shuffledCharities.length > 0 
    ? shuffledCharities 
    : ((liveCharities && liveCharities.length > 0) ? liveCharities : (mockCharities as any[]));
    
  if (charitiesLoading) {
    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <HeartHandshake className="h-6 w-6" />
                    Support Local Charities
                </CardTitle>
                <CardDescription>Get involved with organizations making a difference.</CardDescription>
            </CardHeader>
            <CardContent className="h-48 flex justify-center items-center">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </CardContent>
        </Card>
    );
  }
  
  if (charitiesToDisplay.length === 0) return null;

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2">
            <HeartHandshake className="h-6 w-6" />
            Support Local Charities
          </CardTitle>
          <CardDescription>Get involved with organizations making a difference.</CardDescription>
        </div>
        <div className="w-full sm:w-auto">
            <Select value={String(displayCount)} onValueChange={(value) => setDisplayCount(Number(value))}>
                <SelectTrigger className="w-full sm:w-[120px]">
                    <SelectValue placeholder="Show..." />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="3">Show 3</SelectItem>
                    <SelectItem value="6">Show 6</SelectItem>
                    <SelectItem value="9">Show 9</SelectItem>
                </SelectContent>
            </Select>
        </div>
      </CardHeader>
      <CardContent>
        {isMobile ? (
             <Carousel
                opts={{ align: "start", loop: charitiesToDisplay.length > 1 }}
                plugins={[plugin.current]}
                onMouseEnter={plugin.current.stop}
                onMouseLeave={plugin.current.reset}
                className="w-full"
            >
                <CarouselContent className="-ml-2">
                {charitiesToDisplay.slice(0, 5).map((charity) => (
                    <CarouselItem key={charity.id} className="pl-2 basis-2/3">
                       <CharityCard
                         charity={charity}
                         originCommunityName={isCollectiveView ? getCommunityLocatedLabel(charity.communityId) : null}
                       />
                    </CarouselItem>
                ))}
                </CarouselContent>
            </Carousel>
        ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {charitiesToDisplay.slice(0, displayCount).map(charity => (
                <CharityCard
                  key={charity.id}
                  charity={charity}
                  originCommunityName={isCollectiveView ? getCommunityLocatedLabel(charity.communityId) : null}
                />
              ))}
            </div>
        )}
      </CardContent>
       <CardFooter>
        <Button variant="outline" asChild>
            <Link href="/charities">See All Charities <ArrowRight className="ml-2 h-4 w-4" /></Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
