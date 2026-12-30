

"use client";

import * as React from "react";
import Image from "next/image";
import { FittedCardImage } from "@/components/ui/fitted-card-image";
import Link from "next/link";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowRight, Calendar as CalendarIcon, CircleDot, Loader2, Info, LayoutGrid, List, FilterX } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { collection, query, where, doc } from "firebase/firestore";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from "@/firebase";
import { format, startOfDay, endOfDay } from "date-fns";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { DateRange } from "react-day-picker";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";


import { isEventLiveNow, isEventUpcoming, getAdvancedRepeatingEvent, parseEventDate } from '@/lib/utils/event-utils';
import { useCommunityNetwork } from '@/hooks/use-community-network';
import { CommunityNetworkScopeBar, NetworkOriginBadge, CollectiveCommunityFilterBar } from '@/components/community-network-banner';

type CommunityEvent = {
  id: string;
  title: string;
  category: string;
  startDate: { toDate: () => Date } | Date | string | any;
  endDate?: { toDate: () => Date } | Date | string | any | null;
  repeat?: string | null;
  repeatUntil?: { toDate: () => Date } | Date | string | any | null;
  image: string;
  dataAiHint?: string;
  communityId?: string;
  status?: string;
};


const EventCard = ({ event, originLocationLabel }: { event: CommunityEvent; originLocationLabel?: string | null }) => {
  const isDemo = typeof window !== 'undefined' && (sessionStorage.getItem('isDemoMode') === 'true' || window.location.pathname.startsWith('/demo'));
  const demoPrefix = isDemo ? '/demo' : '';
  const startDate = parseEventDate(event.startDate) || new Date();
  const endDate = event.endDate ? parseEventDate(event.endDate) : null;
  const isMultiDay = startDate && endDate && format(startDate, 'yyyy-MM-dd') !== format(endDate, 'yyyy-MM-dd');

  return (
    <Card className="flex flex-col overflow-hidden">
        <CardHeader className="p-0">
            <FittedCardImage
                src={event.image || "https://picsum.photos/seed/event-live/600/400"}
                alt={event.title}
                className="w-full aspect-square"
                dataAiHint={event.dataAiHint || "community event"}
            />
        </CardHeader>
        <CardContent className="p-4 flex-grow">
            <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
              <Badge variant="secondary" className="text-xs">{event.category}</Badge>
              {event.repeat && event.repeat !== 'none' && (
                <Badge variant="outline" className="text-[10px] border-primary/40 text-primary bg-primary/5">
                  {event.repeat === 'yearly' ? 'Yearly' : event.repeat}
                </Badge>
              )}
              <NetworkOriginBadge communityName={originLocationLabel} />
            </div>
            <h3 className="font-semibold text-base line-clamp-2">{event.title}</h3>
            <p className="text-sm text-muted-foreground mt-1">
              {format(startDate, "PPP")}
              {isMultiDay && endDate && ` - ${format(endDate, "PPP")}`}
            </p>
        </CardContent>
        <CardFooter className="p-4 pt-0 mt-auto">
            <Button asChild size="sm" className="w-full">
                <Link href={`${demoPrefix}/events/${event.id}`}>
                View Details
                </Link>
            </Button>
        </CardFooter>
    </Card>
  );
};

const EventRow = ({ event, originLocationLabel }: { event: CommunityEvent; originLocationLabel?: string | null }) => {
  const isDemo = typeof window !== 'undefined' && (sessionStorage.getItem('isDemoMode') === 'true' || window.location.pathname.startsWith('/demo'));
  const demoPrefix = isDemo ? '/demo' : '';
  const startDate = parseEventDate(event.startDate) || new Date();
  const endDate = event.endDate ? parseEventDate(event.endDate) : null;
  const isMultiDay = startDate && endDate && format(startDate, 'yyyy-MM-dd') !== format(endDate, 'yyyy-MM-dd');

  return (
     <Card className="flex items-center p-4">
        <FittedCardImage
            src={event.image || "https://picsum.photos/seed/event-live/600/400"}
            alt={event.title}
            className="h-16 w-16 flex-shrink-0 mr-4 rounded-md"
            dataAiHint={event.dataAiHint || "community event"}
        />
        <div className="flex-1">
            <div className="flex items-center gap-1.5 mb-1 flex-wrap">
              <Badge variant="secondary" className="text-xs">{event.category}</Badge>
              {event.repeat && event.repeat !== 'none' && (
                <Badge variant="outline" className="text-[10px] border-primary/40 text-primary bg-primary/5">
                  {event.repeat === 'yearly' ? 'Yearly' : event.repeat}
                </Badge>
              )}
              <NetworkOriginBadge communityName={originLocationLabel} />
            </div>
            <h3 className="font-semibold">{event.title}</h3>
            <p className="text-sm text-muted-foreground">
              {format(startDate, "PPP")}
              {isMultiDay && endDate && ` - ${format(endDate, "PPP")}`}
            </p>
        </div>
        <Button asChild variant="secondary" size="sm" className="ml-4">
            <Link href={`${demoPrefix}/events/${event.id}`}>View Details</Link>
        </Button>
    </Card>
  );
};

import { mockEvents } from "@/lib/mock-data";

export default function EventsPage() {
  const { user, isUserLoading: authLoading } = useUser();
  const db = useFirestore();
  const [view, setView] = React.useState('grid');
  
  const [date, setDate] = React.useState<DateRange | undefined>();
  const [sortOption, setSortOption] = React.useState('startDate-asc');

  const userProfileRef = useMemoFirebase(() => (user && db ? doc(db, "users", user.uid) : null), [user, db]);
  const { data: userProfile, isLoading: profileLoading } = useDoc(userProfileRef);

  const activeCommunityId = (typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityId') : null) || userProfile?.primaryHomeCommunityId || userProfile?.homeCommunityId || userProfile?.communityId;
  const { isCollectiveView, effectiveCommunityIds, memberCommunities, getCommunityLocatedLabel, networkName } = useCommunityNetwork(activeCommunityId);
  const [selectedCommunityIds, setSelectedCommunityIds] = React.useState<string[]>([]);

  React.useEffect(() => {
    setSelectedCommunityIds([]);
  }, [networkName, isCollectiveView]);

  const eventsQuery = useMemoFirebase(() => {
    if (!activeCommunityId || !db || effectiveCommunityIds.length === 0) {
      return null;
    }
    if (isCollectiveView && effectiveCommunityIds.length > 1) {
      return query(
        collection(db, "events"),
        where("communityId", "in", effectiveCommunityIds)
      );
    }
    return query(
      collection(db, "events"),
      where("communityId", "==", activeCommunityId),
      where("status", "in", ["Live", "Upcoming", "approved"])
    );
  }, [db, activeCommunityId, isCollectiveView, effectiveCommunityIds]);

  const { data: rawEvents, isLoading: eventsLoading } = useCollection<CommunityEvent>(eventsQuery);

  const events = React.useMemo(() => {
    const approvedRaw = (rawEvents || []).filter(
      (e) => !e.status || ["Live", "Upcoming", "approved"].includes(e.status)
    );
    const list = approvedRaw.length > 0 ? approvedRaw : mockEvents;
    return list.map(e => {
      const start = parseEventDate(e.startDate) || new Date();
      const end = e.endDate ? parseEventDate(e.endDate) : undefined;
      return {
        ...e,
        startDate: { toDate: () => start },
        endDate: end ? { toDate: () => end } : undefined,
        image: (e.image as any)?.imageUrl || (typeof e.image === 'string' ? e.image : "https://picsum.photos/seed/event-live/600/400"),
        dataAiHint: e.dataAiHint || "community event"
      };
    }) as CommunityEvent[];
  }, [rawEvents]);

  const loading = authLoading || profileLoading || eventsLoading;
  const now = React.useMemo(() => new Date(), []);

  const communityItemCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const ev of events || []) {
      if (!isEventLiveNow(ev, now) && !isEventUpcoming(ev, now)) continue;
      if (ev.communityId) {
        counts[ev.communityId] = (counts[ev.communityId] || 0) + 1;
      }
    }
    return counts;
  }, [events, now]);
  
  const filteredAndSortedEvents = React.useMemo(() => {
    let filtered = events || [];

    if (isCollectiveView && selectedCommunityIds.length > 0) {
      filtered = filtered.filter((ev) => ev.communityId && selectedCommunityIds.includes(ev.communityId));
    }

    // Filter by date range
    if (date?.from) {
        const filterStart = startOfDay(date.from);
        const filterEnd = date.to ? endOfDay(date.to) : endOfDay(date.from);
        
        filtered = filtered.filter(event => {
            const start = parseEventDate(event.startDate) || new Date();
            const end = (event.endDate ? parseEventDate(event.endDate) : null) || start;
            const eventStart = startOfDay(start);
            const eventEnd = endOfDay(end);
            
            // Check for overlap: event starts before filter ends AND event ends after filter starts
            return eventStart <= filterEnd && eventEnd >= filterStart;
        });
    }

    // Sort
    const [key, order] = sortOption.split('-');
    return filtered.sort((a, b) => {
        let valA: string | number, valB: string | number;
        if (key === 'startDate') {
            const dateA = parseEventDate(a.startDate) || new Date();
            const dateB = parseEventDate(b.startDate) || new Date();
            valA = dateA.getTime();
            valB = dateB.getTime();
        } else { // title
            valA = a.title.toLowerCase();
            valB = b.title.toLowerCase();
        }

        if (valA < valB) return order === 'asc' ? -1 : 1;
        if (valA > valB) return order === 'asc' ? 1 : -1;
        return 0;
    });

  }, [events, date, sortOption, isCollectiveView, selectedCommunityIds]);


  const liveEvents = filteredAndSortedEvents.filter(event => isEventLiveNow(event, now));
  const upcomingEvents = filteredAndSortedEvents.filter(event => isEventUpcoming(event, now));
  
  const isFiltered = !!date || selectedCommunityIds.length > 0;

  const handleReset = () => {
    setDate(undefined);
    setSortOption('startDate-asc');
    setSelectedCommunityIds([]);
  };

  if (loading) {
      return (
          <div className="flex justify-center items-center h-96">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
      );
  }

  return (
    <div className="space-y-12">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
            <h1 className="text-3xl font-bold tracking-tight font-headline">Local Events</h1>
            <p className="text-muted-foreground">
            Stay up-to-date with the latest events happening in your area.
            </p>
        </div>
        <div className="flex w-full sm:w-auto flex-col sm:flex-row items-center gap-2">
            <DateRangePicker date={date} onDateChange={setDate} />
            <Select value={sortOption} onValueChange={setSortOption}>
                <SelectTrigger className="w-full sm:w-[180px]">
                    <SelectValue placeholder="Sort by..." />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="startDate-asc">Date (Soonest)</SelectItem>
                    <SelectItem value="startDate-desc">Date (Furthest)</SelectItem>
                    <SelectItem value="title-asc">Title (A-Z)</SelectItem>
                    <SelectItem value="title-desc">Title (Z-A)</SelectItem>
                </SelectContent>
            </Select>
            <div className="flex items-center gap-1 rounded-md bg-muted p-1">
                <Button variant={view === 'grid' ? 'default' : 'ghost'} size="sm" onClick={() => setView('grid')}>
                    <LayoutGrid className="h-5 w-5" />
                    <span className="hidden sm:inline ml-2">Grid</span>
                </Button>
                <Button variant={view === 'list' ? 'default' : 'ghost'} size="sm" onClick={() => setView('list')}>
                    <List className="h-5 w-5" />
                    <span className="hidden sm:inline ml-2">List</span>
                </Button>
            </div>
             {isFiltered && (
                <Button variant="ghost" onClick={handleReset}>
                    Reset
                    <FilterX className="ml-2 h-4 w-4" />
                </Button>
            )}
        </div>
      </div>

      <CommunityNetworkScopeBar communityId={activeCommunityId} />

      <CollectiveCommunityFilterBar
        isCollectiveView={isCollectiveView}
        networkName={networkName}
        memberCommunities={memberCommunities}
        selectedCommunityIds={selectedCommunityIds}
        onChangeSelectedCommunityIds={setSelectedCommunityIds}
        itemCountsByCommunityId={communityItemCounts}
      />
      
      {(!events || events.length === 0) && (
           <Card className="overflow-hidden">
                <div className="grid md:grid-cols-2 items-center">
                    <div className="p-6 sm:p-8">
                        <AlertTitle className="text-2xl font-bold font-headline flex items-center gap-2 mb-2"><Info /> No Events Yet</AlertTitle>
                        <AlertDescription className="text-muted-foreground">
                            There are currently no events scheduled in your community. Check back soon for updates!
                        </AlertDescription>
                    </div>
                     <div className="h-48 md:h-full w-full relative">
                        <FittedCardImage
                            src="https://images.unsplash.com/photo-1511795408833-2a1367206173?q=80&w=2070&auto=format&fit=crop"
                            alt="Placeholder image of a community event"
                            className="w-full h-full"
                            dataAiHint="community event"
                        />
                    </div>
                </div>
            </Card>
      )}

      {liveEvents.length > 0 && (
        <section className="space-y-6">
            <div className="flex items-center gap-3">
            <CircleDot className="h-7 w-7 text-destructive animate-pulse" />
            <h2 className="text-2xl font-bold tracking-tight font-headline">Live Now</h2>
            </div>
             {view === 'grid' ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {liveEvents.map((event) => (
                      <EventCard
                        key={event.id}
                        event={event}
                        originLocationLabel={isCollectiveView ? getCommunityLocatedLabel(event.communityId) : null}
                      />
                    ))}
                </div>
            ) : (
                <div className="space-y-4">
                    {liveEvents.map((event) => (
                      <EventRow
                        key={event.id}
                        event={event}
                        originLocationLabel={isCollectiveView ? getCommunityLocatedLabel(event.communityId) : null}
                      />
                    ))}
                </div>
            )}
        </section>
      )}

      {liveEvents.length > 0 && upcomingEvents.length > 0 && <Separator />}

      {upcomingEvents.length > 0 && (
        <section className="space-y-6">
            <div className="flex items-center gap-3">
            <CalendarIcon className="h-7 w-7 text-primary" />
            <h2 className="text-2xl font-bold tracking-tight font-headline">Upcoming Community Events</h2>
            </div>
            {view === 'grid' ? (
                 <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {upcomingEvents.map((event) => (
                      <EventCard
                        key={event.id}
                        event={event}
                        originLocationLabel={isCollectiveView ? getCommunityLocatedLabel(event.communityId) : null}
                      />
                    ))}
                </div>
            ) : (
                <div className="space-y-4">
                    {upcomingEvents.map((event) => (
                      <EventRow
                        key={event.id}
                        event={event}
                        originLocationLabel={isCollectiveView ? getCommunityLocatedLabel(event.communityId) : null}
                      />
                    ))}
                </div>
            )}
        </section>
      )}

       {isFiltered && liveEvents.length === 0 && upcomingEvents.length === 0 && (
           <Card className="col-span-full h-48 flex items-center justify-center">
                <p className="text-muted-foreground">No events found for the selected date range.</p>
            </Card>
      )}
    </div>
  );
}
