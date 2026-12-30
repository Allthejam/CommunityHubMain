
'use client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from './ui/card';
import { mockNews } from '@/lib/mock-data';
import Image from 'next/image';
import { FittedCardImage } from '@/components/ui/fitted-card-image';
import { Button } from './ui/button';
import Link from 'next/link';
import { Newspaper, ArrowRight, Loader2 } from 'lucide-react';
import { Badge } from './ui/badge';
import { format } from 'date-fns';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where } from 'firebase/firestore';
import React from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import { Carousel, CarouselContent, CarouselItem } from "@/components/ui/carousel";
import Autoplay from "embla-carousel-autoplay";
import { useCommunityNetwork } from '@/hooks/use-community-network';
import { NetworkOriginBadge } from '@/components/community-network-banner';

type NewsStory = {
    id: string;
    title: string;
    author: string;
    category: string;
    image?: string;
    dataAiHint?: string;
    date: { toDate: () => Date } | Date; // Allow both Timestamp and Date
};

type MappedNewsStory = {
    id: string;
    title: string;
    author: string;
    category: string;
    image?: {
        imageUrl: string;
        imageHint: string;
    };
    date: Date;
    communityId?: string;
    originCommunityName?: string | null;
}

const NewsStoryCard = ({ story }: { story: MappedNewsStory }) => (
    <Card className="flex flex-col overflow-hidden h-full">
        <CardHeader className="p-0">
            {story.image ? (
                <FittedCardImage
                    src={story.image.imageUrl}
                    alt={story.title}
                    className="w-full aspect-[4/3]"
                    imgClassName="transition-transform duration-300 group-hover:scale-105"
                    dataAiHint={story.image.imageHint}
                />
            ) : (
                <div className="relative w-full aspect-[4/3] bg-muted" />
            )}
        </CardHeader>
        <CardContent className="p-4 flex-grow">
            <div className="flex items-center gap-1.5 flex-wrap mb-2">
                <Badge variant="secondary">{story.category}</Badge>
                <NetworkOriginBadge communityName={story.originCommunityName} />
            </div>
            <h3 className="font-semibold text-lg line-clamp-2">{story.title}</h3>
            <p className="text-sm text-muted-foreground mt-1">
                By {story.author || 'Community Editorial'} on {story.date && !isNaN(story.date.getTime()) ? format(story.date, "PPP") : 'Recently'}
            </p>
        </CardContent>
        <CardFooter className="p-4 pt-0">
            <Button asChild size="sm" className="w-full">
                <Link href={`/news/${story.id}`}>
                    Read More <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
            </Button>
        </CardFooter>
    </Card>
);

export function NewsFeed({ communityId }: { communityId: string | null }) {
  const db = useFirestore();
  const { isCollectiveView, effectiveCommunityIds, getCommunityLocatedLabel } = useCommunityNetwork(communityId);

  const newsQuery = useMemoFirebase(() => {
    if (!communityId || !db || effectiveCommunityIds.length === 0) return null;
    if (isCollectiveView && effectiveCommunityIds.length > 1) {
      return query(
        collection(db, "news"),
        where("communityId", "in", effectiveCommunityIds)
      );
    }
    return query(
        collection(db, "news"),
        where("communityId", "==", communityId),
        where("status", "==", "Published")
    );
  }, [db, communityId, isCollectiveView, effectiveCommunityIds]);
  
  const { data: rawLiveNews, isLoading: newsLoading } = useCollection<NewsStory>(newsQuery);
  const liveNews = React.useMemo(
    () => (rawLiveNews || []).filter((s: any) => !s.status || s.status === "Published"),
    [rawLiveNews]
  );
  
  const newsToDisplay: MappedNewsStory[] = React.useMemo(() => {
    const sourceData = (liveNews && liveNews.length > 0) ? liveNews : mockNews;
    
    return sourceData.map(story => {
        const rawDate = (story as any).date || (story as any).publishedAt || (story as any).createdAt;
        let storyDate: Date = new Date();
        if (rawDate && typeof rawDate.toDate === 'function') {
            storyDate = rawDate.toDate();
        } else if (rawDate) {
            const parsed = new Date(rawDate);
            if (!isNaN(parsed.getTime())) {
                storyDate = parsed;
            }
        }
        
        return {
            id: String(story.id),
            title: story.title,
            author: story.author,
            category: story.category,
            image: story.image 
                ? (typeof story.image === 'string' 
                    ? { imageUrl: story.image, imageHint: story.dataAiHint || 'news story' }
                    : (story.image as any))
                : undefined,
            date: storyDate,
            communityId: (story as any).communityId,
            originCommunityName: isCollectiveView ? getCommunityLocatedLabel((story as any).communityId) : null,
        };
    });
  }, [liveNews, isCollectiveView, getCommunityLocatedLabel]);
  
  const isMobile = useIsMobile();
  const plugin = React.useRef(Autoplay({ delay: 5000, stopOnInteraction: true }));


  if (newsLoading) {
     return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Newspaper className="h-6 w-6" />
                    Local News
                </CardTitle>
                <CardDescription>The latest headlines from your community.</CardDescription>
            </CardHeader>
            <CardContent className="h-48 flex justify-center items-center">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </CardContent>
        </Card>
    );
  }

  if (newsToDisplay.length === 0) return null;


  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
            <Newspaper className="h-6 w-6" />
            Local News
        </CardTitle>
        <CardDescription>The latest headlines from your community.</CardDescription>
      </CardHeader>
      <CardContent>
        {isMobile ? (
             <Carousel
                opts={{ align: "start", loop: newsToDisplay.length > 1 }}
                plugins={[plugin.current]}
                onMouseEnter={plugin.current.stop}
                onMouseLeave={plugin.current.reset}
                className="w-full"
            >
                <CarouselContent className="-ml-2">
                {newsToDisplay.slice(0, 5).map(story => (
                    <CarouselItem key={story.id} className="pl-2 basis-2/3">
                        <NewsStoryCard story={story} />
                    </CarouselItem>
                ))}
                </CarouselContent>
            </Carousel>
        ) : (
             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {newsToDisplay.slice(0, 3).map(story => <NewsStoryCard key={story.id} story={story} />)}
            </div>
        )}
      </CardContent>
       <CardFooter>
        <Button variant="outline" asChild>
          <Link href="/news">
            See All News Stories <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
