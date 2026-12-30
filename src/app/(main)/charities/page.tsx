

"use client";

import * as React from "react";
import { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import { FittedCardImage } from "@/components/ui/fitted-card-image";
import Link from "next/link";
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Heart, Loader2, Info, Upload, Camera, X, LayoutGrid, List, RefreshCw } from "lucide-react";
import { collection, query, where, onSnapshot, doc } from "firebase/firestore";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from "@/firebase";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/rich-text-editor";
import { useToast } from "@/hooks/use-toast";
import { applyForCharityListingAction, getCharitiesAction } from "@/lib/actions/charityActions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import { useCommunityNetwork } from "@/hooks/use-community-network";
import { CommunityNetworkScopeBar, NetworkOriginBadge, CollectiveCommunityFilterBar } from "@/components/community-network-banner";

type Charity = {
  id: string;
  title: string;
  description: string;
  image: string;
  dataAiHint?: string;
  category: string;
  website?: string;
  communityId?: string;
  status?: string;
};

const CharityCard = ({ charity, originLocationLabel }: { charity: Charity; originLocationLabel?: string | null }) => (
    <Dialog>
        <DialogTrigger asChild>
            <Card className="flex flex-col overflow-hidden cursor-pointer hover:shadow-lg transition-shadow">
              <CardHeader className="p-0">
                <FittedCardImage
                  src={charity.image || "https://picsum.photos/seed/charity/600/400"}
                  alt={charity.title}
                  className="w-full aspect-square"
                  dataAiHint={charity.dataAiHint || "charity work"}
                />
              </CardHeader>
              <CardContent className="p-4 flex-grow">
                 {originLocationLabel && (
                   <div className="mb-1.5">
                     <NetworkOriginBadge communityName={originLocationLabel} />
                   </div>
                 )}
                 <CardTitle className="text-base line-clamp-2">{charity.title}</CardTitle>
              </CardContent>
              <CardFooter className="p-4 pt-0 mt-auto">
                <div className="text-sm font-medium text-primary w-full text-center">Learn more</div>
              </CardFooter>
            </Card>
        </DialogTrigger>
        <DialogContent className="sm:max-w-lg grid grid-rows-[auto_minmax(0,1fr)_auto] p-0 max-h-[90vh]">
            <DialogHeader className="p-6 pb-2">
                {originLocationLabel && (
                  <div className="mb-1">
                    <NetworkOriginBadge communityName={originLocationLabel} />
                  </div>
                )}
                <DialogTitle>{charity.title}</DialogTitle>
                <DialogDescription>
                   Local Charity
                </DialogDescription>
            </DialogHeader>
            <div className="grid overflow-y-auto">
              <ScrollArea className="px-6">
                  <div className="space-y-4 pr-1 pb-4">
                      <FittedCardImage
                          src={charity.image || "https://picsum.photos/seed/charity-dialog/600/400"}
                          alt={charity.title}
                          className="w-full aspect-video rounded-md"
                      />
                       <div className="text-sm text-muted-foreground prose dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: charity.description || '' }} />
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
        </DialogContent>
    </Dialog>
);

const CharityRow = ({ charity, originLocationLabel }: { charity: Charity; originLocationLabel?: string | null }) => (
    <Dialog>
        <DialogTrigger asChild>
            <Card className="flex items-center p-4 cursor-pointer hover:shadow-md transition-shadow">
                <FittedCardImage
                    src={charity.image || 'https://picsum.photos/seed/charity-list/400'}
                    alt={charity.title}
                    className="h-16 w-16 flex-shrink-0 mr-4 rounded-md"
                    dataAiHint={charity.dataAiHint || "charity work"}
                />
                <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold">{charity.title}</h3>
                        <NetworkOriginBadge communityName={originLocationLabel} />
                    </div>
                    <p className="text-sm text-muted-foreground">{charity.category}</p>
                </div>
                <Button variant="secondary" size="sm" className="ml-4">Learn More</Button>
            </Card>
        </DialogTrigger>
        <DialogContent className="sm:max-w-lg grid grid-rows-[auto_minmax(0,1fr)_auto] p-0 max-h-[90vh]">
            <DialogHeader className="p-6 pb-2">
                {originLocationLabel && (
                  <div className="mb-1">
                    <NetworkOriginBadge communityName={originLocationLabel} />
                  </div>
                )}
                <DialogTitle>{charity.title}</DialogTitle>
                <DialogDescription>
                   Local Charity
                </DialogDescription>
            </DialogHeader>
            <div className="grid overflow-y-auto">
              <ScrollArea className="px-6">
                  <div className="space-y-4 pr-1 pb-4">
                      <FittedCardImage
                          src={charity.image || "https://picsum.photos/seed/charity-dialog/600/400"}
                          alt={charity.title}
                          className="w-full aspect-video rounded-md"
                      />
                       <div className="text-sm text-muted-foreground prose dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: charity.description || '' }} />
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
        </DialogContent>
    </Dialog>
);


const ApplyForListingDialog = () => {
    const { user } = useUser();
    const db = useFirestore();
    const userProfileRef = useMemoFirebase(() => {
        if (!user || !db) return null;
        return doc(db, 'users', user.uid);
    }, [user, db]);
    const { data: userProfile } = useDoc(userProfileRef);

    const { toast } = useToast();
    const [open, setOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Form State
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [website, setWebsite] = useState("");
    const [contactPerson, setContactPerson] = useState("");
    const [contactNumber, setContactNumber] = useState("");
    const [image, setImage] = useState<string | null>(null);
    const [isCameraOpen, setIsCameraOpen] = useState(false);
    const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);

    const videoRef = React.useRef<HTMLVideoElement>(null);
    const canvasRef = React.useRef<HTMLCanvasElement>(null);
    const fileInputRef = React.useRef<HTMLInputElement>(null);
    const [facingMode, setFacingMode] = React.useState<'user' | 'environment'>('environment');
    const [videoDevices, setVideoDevices] = React.useState<MediaDeviceInfo[]>([]);
    const streamRef = React.useRef<MediaStream | null>(null);


    React.useEffect(() => {
        const getCameraStream = async () => {
            if (isCameraOpen) {
                if (streamRef.current) {
                    streamRef.current.getTracks().forEach(track => track.stop());
                }

                const constraints: MediaStreamConstraints = {
                    video: { facingMode }
                };

                try {
                    const stream = await navigator.mediaDevices.getUserMedia(constraints);
                    if (videoRef.current) {
                        videoRef.current.srcObject = stream;
                    }
                    streamRef.current = stream;
                    setHasCameraPermission(true);

                    const devices = await navigator.mediaDevices.enumerateDevices();
                    setVideoDevices(devices.filter(d => d.kind === 'videoinput'));

                } catch (error) {
                    console.error("Error accessing camera:", error);
                    setHasCameraPermission(false);
                    setIsCameraOpen(false);
                    toast({
                        variant: "destructive",
                        title: "Camera Access Error",
                        description: "Could not access the specified camera. Please check permissions."
                    });
                }
            } else {
                if (streamRef.current) {
                    streamRef.current.getTracks().forEach(track => track.stop());
                    streamRef.current = null;
                }
            }
        };

        getCameraStream();

        return () => {
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(track => track.stop());
            }
        };
    }, [isCameraOpen, facingMode, toast]);


    const handleSwitchCamera = () => {
        setFacingMode(prev => (prev === 'user' ? 'environment' : 'user'));
    };

    const handleCapture = () => {
        if (videoRef.current && canvasRef.current) {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            canvas.getContext('2d')?.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
            setImage(canvas.toDataURL('image/jpeg', 0.9));
            setIsCameraOpen(false);
        }
    };

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => setImage(reader.result as string);
            reader.readAsDataURL(file);
        }
    };

    const handleSubmit = async () => {
        const isDemo = typeof window !== 'undefined' && (sessionStorage.getItem('isDemoMode') === 'true' || window.location.pathname.startsWith('/demo'));
        const effectiveCommunityId = isDemo ? '9ayHMyZf4SRw2gof1AM9' : ((typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityId') : null) || userProfile?.primaryHomeCommunityId || userProfile?.homeCommunityId || userProfile?.communityId || 'N3SarfGXPLxBI7XcsinX');
        const effectiveUserId = user?.uid || (isDemo ? 'demo-personal' : '');

        if (!effectiveCommunityId) {
            toast({ variant: "destructive", title: "Error", description: "Could not determine your community." });
            return;
        }
        if (!title || !description || !contactPerson || !contactNumber) {
            toast({ variant: "destructive", title: "Missing Fields", description: "Please fill out all required fields." });
            return;
        }

        setIsSubmitting(true);
        const newCharityItem: Charity = {
            id: `charity-${Date.now()}`,
            title,
            description,
            website: website || undefined,
            category: "Community Support",
            image: image || "https://picsum.photos/seed/charity/600/400",
        };

        if (isDemo && typeof window !== 'undefined') {
            try {
                const existing = JSON.parse(sessionStorage.getItem(`demo_charities_${effectiveCommunityId}`) || localStorage.getItem(`demo_charities_${effectiveCommunityId}`) || '[]');
                existing.unshift(newCharityItem);
                sessionStorage.setItem(`demo_charities_${effectiveCommunityId}`, JSON.stringify(existing));
                localStorage.setItem(`demo_charities_${effectiveCommunityId}`, JSON.stringify(existing));
                window.dispatchEvent(new CustomEvent('demo_charities_updated', { detail: existing }));
            } catch (e) {}
        }

        const result = await applyForCharityListingAction({
            title,
            description,
            website,
            contactPerson,
            contactNumber,
            image,
            communityId: effectiveCommunityId,
            userId: effectiveUserId,
        });
        setIsSubmitting(false);

        if (result.success || isDemo) {
            toast({ title: isDemo ? "Charity Listed!" : "Application Submitted", description: isDemo ? "Your charity listing is now live in the demo." : "Your application has been sent for review." });
            setOpen(false);
            setTitle("");
            setDescription("");
            setWebsite("");
            setContactPerson("");
            setContactNumber("");
            setImage(null);
        } else {
            toast({ variant: "destructive", title: "Submission Failed", description: result.error });
        }
    };
    
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button>Apply to be Listed</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Charity Listing Application</DialogTitle>
                    <DialogDescription>Submit your charity's details for review by a community leader.</DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4 max-h-[60vh] overflow-y-auto pr-4">
                    <div className="space-y-2">
                        <Label htmlFor="charity-name">Charity Name *</Label>
                        <Input id="charity-name" value={title} onChange={(e) => setTitle(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="charity-description">Description *</Label>
                        <RichTextEditor value={description} onChange={setDescription} placeholder="Describe your charity's mission and work..." />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="charity-website">Website</Label>
                        <Input id="charity-website" type="url" value={website} onChange={(e) => setWebsite(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                        <Label>Image / Logo</Label>
                        {image ? (
                             <div className="relative w-48 h-36 bg-muted rounded-md overflow-hidden">
                                <Image src={image} alt="Preview" fill unoptimized style={{objectFit:"contain"}} className="rounded-md" />
                                <Button type="button" variant="destructive" size="icon" className="absolute -top-2 -right-2 h-7 w-7 rounded-full" onClick={() => setImage(null)}><X className="h-4 w-4" /></Button>
                            </div>
                        ) : (
                            <div className="flex gap-2">
                                <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}><Upload className="mr-2" /> Upload</Button>
                                <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
                                <Button type="button" variant="outline" onClick={() => setIsCameraOpen(true)}><Camera className="mr-2" /> Take Picture</Button>
                            </div>
                        )}
                        <canvas ref={canvasRef} className="hidden" />
                    </div>
                     <Alert>
                        <Info className="h-4 w-4" />
                        <AlertTitle>Internal Contact Details</AlertTitle>
                        <AlertDescription>This information is for verification purposes only and will NOT be displayed publicly.</AlertDescription>
                    </Alert>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="contact-person">Your Full Name *</Label>
                            <Input id="contact-person" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="contact-number">Your Contact Number *</Label>
                            <Input id="contact-number" type="tel" value={contactNumber} onChange={(e) => setContactNumber(e.target.value)} />
                        </div>
                    </div>
                </div>
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                    <Button type="button" onClick={handleSubmit} disabled={isSubmitting}>
                        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Submit Application
                    </Button>
                </DialogFooter>
                 <Dialog open={isCameraOpen} onOpenChange={setIsCameraOpen}>
                    <DialogContent>
                        <DialogHeader><DialogTitle>Take a Picture</DialogTitle></DialogHeader>
                        <video ref={videoRef} className="w-full aspect-video rounded-md bg-muted" autoPlay muted playsInline />
                        {hasCameraPermission === false && <Alert variant="destructive"><AlertTitle>Camera Access Required</AlertTitle><AlertDescription>Please allow camera access in your browser.</AlertDescription></Alert>}
                         <DialogFooter>
                            <Button onClick={handleCapture} disabled={hasCameraPermission !== true}><Camera className="mr-2" /> Capture</Button>
                            {videoDevices.length > 1 && (
                                <Button variant="outline" onClick={handleSwitchCamera}>
                                    <RefreshCw className="mr-2 h-4 w-4" /> Switch Camera
                                </Button>
                            )}
                            <Button variant="outline" onClick={() => setIsCameraOpen(false)}>Cancel</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </DialogContent>
        </Dialog>
    )
}

export default function CharitiesPage() {
  const [charities, setCharities] = useState<Charity[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState("All");
  const [view, setView] = React.useState('grid');
  
  const { user, isUserLoading: authLoading } = useUser();
  const db = useFirestore();

  const isDemo = typeof window !== 'undefined' && (sessionStorage.getItem('isDemoMode') === 'true' || window.location.pathname.startsWith('/demo'));
  const userProfileRef = useMemoFirebase(() => (user && db ? doc(db, 'users', user.uid) : null), [user, db]);
  const { data: userProfile, isLoading: profileLoading } = useDoc(userProfileRef);

  const activeCommunityId = isDemo ? '9ayHMyZf4SRw2gof1AM9' : ((typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityId') : null) || userProfile?.primaryHomeCommunityId || userProfile?.homeCommunityId || userProfile?.communityId || 'N3SarfGXPLxBI7XcsinX');
  const { isCollectiveView, effectiveCommunityIds, memberCommunities, getCommunityLocatedLabel, networkName } = useCommunityNetwork(activeCommunityId);
  const [selectedCommunityIds, setSelectedCommunityIds] = useState<string[]>([]);

  useEffect(() => {
    setSelectedCommunityIds([]);
  }, [networkName, isCollectiveView]);

  const charitiesQuery = useMemoFirebase(() => {
    if (!activeCommunityId || !db || isDemo || effectiveCommunityIds.length === 0) return null;
    if (isCollectiveView && effectiveCommunityIds.length > 1) {
      return query(
        collection(db, "charities"),
        where("communityId", "in", effectiveCommunityIds)
      );
    }
    return query(
        collection(db, "charities"),
        where("communityId", "==", activeCommunityId)
    );
  }, [db, activeCommunityId, isDemo, isCollectiveView, effectiveCommunityIds]);

  const { data: charitiesData, isLoading: itemsLoading } = useCollection<Charity>(charitiesQuery);

  const loadCharities = React.useCallback(async () => {
    if (!activeCommunityId) return;
    
    // Check local / session storage first for demo mode
    let localItems: Charity[] = [];
    if (isDemo && typeof window !== 'undefined') {
      try {
        const cached = sessionStorage.getItem(`demo_charities_${activeCommunityId}`) || localStorage.getItem(`demo_charities_${activeCommunityId}`);
        if (cached) localItems = JSON.parse(cached);
      } catch (e) {}
    }

    if (isDemo) {
      setLoading(true);
      const res = await getCharitiesAction(activeCommunityId);
      let serverItems: Charity[] = [];
      if (res.success && res.data) {
        serverItems = res.data.map(item => ({
          id: item.id,
          title: item.title,
          description: item.description,
          image: item.image,
          category: item.category || "Community Support",
          website: item.website,
        }));
      }
      // Combine unique
      const combined = [...localItems];
      for (const s of serverItems) {
        if (!combined.some(c => c.id === s.id || c.title === s.title)) {
          combined.push(s);
        }
      }
      setCharities(combined);
      setLoading(false);
    } else {
      const liveItems = (charitiesData || []).filter(
        (c) => !c.status || ["Active", "Live", "approved"].includes(c.status)
      );
      setCharities(liveItems);
      setLoading(authLoading || profileLoading || itemsLoading);
    }
  }, [activeCommunityId, isDemo, charitiesData, authLoading, profileLoading, itemsLoading]);

  useEffect(() => {
    loadCharities();
  }, [loadCharities]);

  useEffect(() => {
    const handleUpdate = () => {
      loadCharities();
    };
    window.addEventListener('demo_charities_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('demo_charities_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [loadCharities]);

  const categories = useMemo(() => {
    if (!charities) return ["All"];
    const uniqueCategories = new Set(charities.map(c => c.category));
    return ["All", ...Array.from(uniqueCategories)];
  }, [charities]);

  const communityItemCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of charities || []) {
      if (c.communityId) {
        counts[c.communityId] = (counts[c.communityId] || 0) + 1;
      }
    }
    return counts;
  }, [charities]);

  const filteredCharities = useMemo(() => {
    let list = charities || [];
    if (isCollectiveView && selectedCommunityIds.length > 0) {
      list = list.filter((c) => c.communityId && selectedCommunityIds.includes(c.communityId));
    }
    if (activeFilter === "All") return list;
    return list.filter(charity => charity.category === activeFilter);
  }, [charities, activeFilter, isCollectiveView, selectedCommunityIds]);
    
  if (loading) {
      return (
          <div className="flex justify-center items-center h-96">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
      );
  }

  return (
    <div className="space-y-8">
      {/* Rose & Emerald Shimmering Hero Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-rose-500/15 via-pink-500/15 to-emerald-500/15 border border-rose-500/20 p-6 md:p-10 shadow-lg backdrop-blur-sm">
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-rose-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-background/80 backdrop-blur-md border border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400 shadow-xs">
              <Heart className="h-3.5 w-3.5 fill-rose-500" />
              <span>Community Non-Profit Directory</span>
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight font-headline">
              <span className="bg-gradient-to-r from-rose-600 via-pink-600 to-emerald-600 dark:from-rose-400 dark:via-pink-400 dark:to-emerald-400 bg-clip-text text-transparent">
                Local Charities & Causes
              </span>
            </h1>

            <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
              Find and support registered non-profit organizations, community groups, and local causes making a positive impact in your area.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <div className="p-4 rounded-2xl bg-background/80 backdrop-blur-md border border-border/80 shadow-xs flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                <Heart className="h-6 w-6" />
              </div>
              <div>
                <div className="text-xl font-bold">{charities.length}</div>
                <div className="text-xs text-muted-foreground font-medium">Registered Charities</div>
              </div>
            </div>

            <ApplyForListingDialog />
          </div>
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

      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {categories.map((category) => (
            <Button
              key={category}
              variant={activeFilter === category ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveFilter(category)}
              className={cn("rounded-full text-xs font-medium", activeFilter === category && "bg-rose-600 hover:bg-rose-700 text-white")}
            >
              {category}
            </Button>
          ))}
        </div>

        <div className="flex items-center gap-1 rounded-md bg-muted p-1 shrink-0">
          <Button variant={view === 'grid' ? 'default' : 'ghost'} size="sm" onClick={() => setView('grid')}>
            <LayoutGrid className="h-4 w-4" />
          </Button>
          <Button variant={view === 'list' ? 'default' : 'ghost'} size="sm" onClick={() => setView('list')}>
            <List className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {view === 'grid' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {filteredCharities && filteredCharities.length > 0 ? (
            filteredCharities.map((charity) => (
              <CharityCard
                key={charity.id}
                charity={charity}
                originLocationLabel={isCollectiveView ? getCommunityLocatedLabel(charity.communityId) : null}
              />
            ))
          ) : (
            <Card className="col-span-full h-48 flex flex-col items-center justify-center border-dashed">
              <Heart className="h-8 w-8 text-muted-foreground/40 mb-2" />
              <p className="text-sm font-medium text-muted-foreground">No charities listed for this category yet.</p>
            </Card>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredCharities && filteredCharities.length > 0 ? (
            filteredCharities.map((charity) => (
              <CharityRow
                key={charity.id}
                charity={charity}
                originLocationLabel={isCollectiveView ? getCommunityLocatedLabel(charity.communityId) : null}
              />
            ))
          ) : (
            <Card className="col-span-full h-48 flex flex-col items-center justify-center border-dashed">
              <Heart className="h-8 w-8 text-muted-foreground/40 mb-2" />
              <p className="text-sm font-medium text-muted-foreground">No charities listed for this category yet.</p>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
