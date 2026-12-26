"use client";

import * as React from "react";
import Image from "next/image";
import { FittedCardImage } from "@/components/ui/fitted-card-image";
import Link from "next/link";
import { useParams, useRouter, usePathname } from "next/navigation";
import { doc, getDoc, collection, query, orderBy } from "firebase/firestore";
import { useFirestore, useCollection, useMemoFirebase } from "@/firebase";
import { getCommunityProfileAction } from '@/lib/actions/communityProfileActions';
import { type DefibrillatorItem, DEFAULT_DEMO_DEFIBRILLATORS as defaultDemoDefibrillators } from '@/lib/types/defibrillators';
import { type EvChargerItem, DEFAULT_DEMO_EV_CHARGERS as defaultDemoEvChargers } from '@/lib/types/ev-chargers';
import {
    ArrowLeft,
    Loader2,
    HeartPulse,
    Navigation,
    MapPin,
    HelpCircle,
    Phone,
    User,
    Mail,
    Shield,
    ShieldAlert,
    ExternalLink,
    Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardContent, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Separator } from "@/components/ui/separator";

type CommunityProfileData = {
    headline?: string;
    introduction?: string;
    population?: string;
    area?: string;
    yearEstablished?: string;
    mainContent?: string;
    mapEmbedCode?: string;
    bannerImage?: string;
    imageOne?: string;
    imageTwo?: string;
    usefulInformation?: { name: string; number: string; address: string; }[];
    defibrillators?: DefibrillatorItem[];
    evChargers?: EvChargerItem[];
    communityInformation?: {
        name: string;
        title: string;
        email: string;
        phone: string;
    }[];
    policeContact?: {
        stationName: string;
        officerName: string;
        contactEmail: string;
        contactPhone: string;
    };
    showLeadershipOnAboutPage?: boolean;
};

type CommunityData = {
    name?: string;
    profileId?: string;
}

type FaqItem = {
    id: string;
    question: string;
    answer: string;
    order: number;
}

export default function CommunityAboutPage() {
    const params = useParams();
    const router = useRouter();
    const communityId = params.communityId as string;
    const db = useFirestore();

    const pathname = usePathname();
    const isDemo = pathname?.startsWith('/demo') || communityId === '9ayHMyZf4SRw2gof1AM9';
    const demoPrefix = isDemo ? '/demo' : '';

    const [aboutData, setAboutData] = React.useState<CommunityProfileData | null>(null);
    const [communityName, setCommunityName] = React.useState("");
    const [loading, setLoading] = React.useState(true);
    const [isEmergencyPublic, setIsEmergencyPublic] = React.useState(false);
    
    const faqsQuery = useMemoFirebase(() => {
        if (!communityId || !db) return null;
        return query(collection(db, `communities/${communityId}/faqs`), orderBy("order", "asc"));
    }, [communityId, db]);
    
    const { data: faqs, isLoading: faqsLoading } = useCollection<FaqItem>(faqsQuery);

    const fetchAboutData = React.useCallback(async () => {
        if (!communityId) return;
        setLoading(true);
        try {
            let loadedProfile: CommunityProfileData | null = null;
            let loadedCommunityName = isDemo ? "Oakridge & DemoVille" : "";

            // 1. Fetch authoritative profile from server action (handles comfeed vs default database)
            const profileActionRes = await getCommunityProfileAction(communityId);
            if (profileActionRes.success && profileActionRes.data) {
                loadedProfile = profileActionRes.data;
                if (profileActionRes.communityName) {
                    loadedCommunityName = profileActionRes.communityName;
                }
            }

            // 2. If non-demo and not loaded yet, query client Firestore
            if (!loadedProfile && !isDemo && db) {
                const communityRef = doc(db, 'communities', communityId as string);
                const communitySnap = await getDoc(communityRef);

                if (communitySnap.exists()) {
                    const communityData = communitySnap.data() as CommunityData;
                    if (communityData.name) loadedCommunityName = communityData.name;

                    if (communityData.profileId) {
                        const profileRef = doc(db, 'community_profiles', communityData.profileId);
                        const profileSnap = await getDoc(profileRef);
                        if (profileSnap.exists()) {
                            loadedProfile = profileSnap.data() as CommunityProfileData;
                        }
                    }
                }
            }

            // 3. Only apply preview/demo cache on top of loadedProfile (never overwrite full Firestore profile with partial cache)
            if (typeof window !== 'undefined') {
                if (!isDemo) {
                    // Purge any partial demo_about cache accidentally written by older builds for live communities
                    sessionStorage.removeItem(`demo_about_${communityId}`);
                    localStorage.removeItem(`demo_about_${communityId}`);
                } else {
                    const cached = sessionStorage.getItem('aboutPagePreview') || sessionStorage.getItem(`demo_about_${communityId}`) || localStorage.getItem(`demo_about_${communityId}`);
                    if (cached) {
                        try {
                            const parsed = JSON.parse(cached);
                            if (parsed && typeof parsed === 'object') {
                                loadedProfile = { ...(loadedProfile || {}), ...parsed };
                            }
                        } catch (e) {}
                    }
                }
            }

            // 4. If demo and still no profile data, fallback to demo defaults
            if (!loadedProfile && isDemo) {
                loadedProfile = {
                    headline: "About Oakridge & DemoVille",
                    introduction: "Welcome to Oakridge & DemoVille — our model demonstration community showcasing the future of connected towns and local business support.",
                    population: "14,850",
                    area: "18.4 sq km",
                    yearEstablished: "1842",
                    mainContent: "<p>Oakridge & DemoVille combines historic market town charm with modern digital civic infrastructure. Our community hub provides real-time emergency coordination, a thriving virtual high street, active community discussions, and comprehensive visitor guides.</p>",
                    usefulInformation: [
                        { name: "Town Council Hall", number: "01632 960001", address: "1 High Street, Oakridge, DE1 4MO" },
                        { name: "Community Medical Centre", number: "01632 960002", address: "Oakridge Health Park, Station Road" },
                        { name: "Tourist Information & Heritage", number: "01632 960003", address: "Market Place, Oakridge" }
                    ],
                    communityInformation: [
                        { name: "Fiona Macleod", title: "Community Council President & Hub Leader", email: "leader@oakridge-community.co.uk", phone: "07700 900123" }
                    ],
                    policeContact: {
                        stationName: "Oakridge Neighbourhood Police Station",
                        officerName: "Inspector Dave Campbell",
                        contactEmail: "neighbourhood@demo-police.pnn.police.uk",
                        contactPhone: "101 (Non-Emergency) / 999 (Emergency)"
                    },
                    showLeadershipOnAboutPage: true,
                    defibrillators: defaultDemoDefibrillators,
                };
            }

            setCommunityName(loadedCommunityName || (isDemo ? "Oakridge & DemoVille" : ""));
            setAboutData(loadedProfile);

            // Check if Emergency Action Plan is public
            if (db) {
                const planRef = doc(db, 'communities', communityId as string, 'emergency_plan', 'main');
                const planSnap = await getDoc(planRef);
                if (planSnap.exists()) {
                    const planData = planSnap.data();
                    setIsEmergencyPublic(planData?.isPublicOnAboutPage === true);
                } else if (isDemo) {
                    setIsEmergencyPublic(true);
                }
            }
        } catch (error) {
            console.error("Failed to fetch community data:", error);
        } finally {
            setLoading(false);
        }
    }, [communityId, db, isDemo]);

    React.useEffect(() => {
        fetchAboutData();

        const handleUpdate = () => {
            fetchAboutData();
        };
        window.addEventListener('demo_about_updated', handleUpdate);
        window.addEventListener('storage', handleUpdate);
        return () => {
            window.removeEventListener('demo_about_updated', handleUpdate);
            window.removeEventListener('storage', handleUpdate);
        };
    }, [fetchAboutData]);
    
    const handleScrollToFaq = () => {
        document.getElementById('faq-section')?.scrollIntoView({ behavior: 'smooth' });
    };

    if (loading || faqsLoading) {
        return (
            <div className="flex justify-center items-center h-96">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
        );
    }
    
    if (!aboutData) {
         return (
            <div className="text-center py-12">
                <h1 className="text-2xl font-bold">About {communityName}</h1>
                <p className="text-muted-foreground mt-4">This community hasn't created their "About" page yet.</p>
                <Button asChild variant="link" className="mt-4">
                    <Link href={`${demoPrefix}/home`}><ArrowLeft className="mr-2 h-4 w-4" />Back to Home</Link>
                </Button>
            </div>
        );
    }

    return (
        <div className="container mx-auto bg-card p-4 sm:p-6 lg:p-8 rounded-2xl shadow-sm border space-y-8">
            {/* Top Navigation & Fast Links */}
            <div className="flex flex-wrap justify-between items-center gap-3">
                <Button variant="ghost" size="sm" onClick={() => router.back()}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                </Button>
                
                <div className="flex items-center gap-2 flex-wrap">
                    {isEmergencyPublic && (
                        <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="bg-red-500/10 border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500/20 font-bold gap-2 shadow-sm"
                        >
                            <Link href={`${demoPrefix}/community/${communityId}/emergency`}>
                                <ShieldAlert className="h-4 w-4 text-red-500" />
                                Emergency & Resilience
                            </Link>
                        </Button>
                    )}
                    {faqs && faqs.length > 0 && (
                        <Button variant="outline" size="sm" onClick={handleScrollToFaq}>
                            <HelpCircle className="mr-2 h-4 w-4" />
                            FAQs
                        </Button>
                    )}
                </div>
            </div>
            
            <div className="space-y-12">
                <div className="text-center">
                    <h1 className="text-3xl sm:text-4xl font-bold font-headline">{aboutData.headline || `About ${communityName}`}</h1>
                    {aboutData.introduction && (
                        <div 
                            className="mt-4 text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto prose dark:prose-invert"
                            dangerouslySetInnerHTML={{ __html: aboutData.introduction }} 
                        />
                    )}
                </div>

                {aboutData.bannerImage && (
                    <div className="flex justify-center w-full">
                        <FittedCardImage
                            src={aboutData.bannerImage}
                            alt="Community Banner"
                            className="w-full max-w-[600px] aspect-[16/9] sm:h-[240px] rounded-2xl shadow-lg border"
                            priority
                        />
                    </div>
                )}
                
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
                    <Card><CardHeader className="p-4"><CardTitle className="text-xl">{aboutData.population || "N/A"}</CardTitle><CardContent className="p-0"><p className="text-xs text-muted-foreground">Population</p></CardContent></CardHeader></Card>
                    <Card><CardHeader className="p-4"><CardTitle className="text-xl">{aboutData.area || "N/A"}</CardTitle><CardContent className="p-0"><p className="text-xs text-muted-foreground">Area</p></CardContent></CardHeader></Card>
                    <Card><CardHeader className="p-4"><CardTitle className="text-xl">{aboutData.yearEstablished || "N/A"}</CardTitle><CardContent className="p-0"><p className="text-xs text-muted-foreground">Established</p></CardContent></CardHeader></Card>
                </div>

                {aboutData.mainContent && (
                    <div 
                        className="prose dark:prose-invert max-w-none leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: aboutData.mainContent }} 
                    />
                )}

                {/* Life-Saving Defibrillators Section */}
                {((aboutData.defibrillators && aboutData.defibrillators.length > 0) || isDemo) && (
                    <div className="pt-8 border-t">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                            <div>
                                <h2 className="text-2xl font-bold font-headline flex items-center gap-2 text-red-600 dark:text-red-500">
                                    <HeartPulse className="h-6 w-6" /> Life-Saving Defibrillators (AED)
                                </h2>
                                <p className="text-sm text-muted-foreground mt-1">
                                    In a cardiac emergency, dial 999 immediately. The ambulance operator will provide the cabinet keypad access code.
                                </p>
                            </div>
                            <Button asChild className="bg-red-600 hover:bg-red-700 text-white font-bold gap-2 shrink-0 shadow-sm">
                                <Link href={`${demoPrefix}/defibrillators-and-ev`}>
                                    <Navigation className="h-4 w-4" /> Open Full AED Map &amp; Locator
                                </Link>
                            </Button>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            {(aboutData.defibrillators || defaultDemoDefibrillators).slice(0, 4).map((defib, index) => {
                                const dest = defib.lat && defib.lng ? `${defib.lat},${defib.lng}` : encodeURIComponent(defib.address);
                                const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=walking`;
                                return (
                                    <Card key={index} className="border-2 border-red-100 dark:border-red-950/60 bg-red-50/20 dark:bg-red-950/10 shadow-xs flex flex-col justify-between">
                                        <CardHeader className="p-4 pb-2">
                                            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                                                {defib.accessType === '24_7' ? (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                                        ● 24/7 Public Access
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                                                        ● Restricted Hours
                                                    </span>
                                                )}
                                                {defib.cabinetCodeInstructions && (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300">
                                                        {defib.cabinetCodeInstructions}
                                                    </span>
                                                )}
                                            </div>
                                            <CardTitle className="text-base font-bold text-foreground leading-snug">{defib.name}</CardTitle>
                                            <CardDescription className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                                                <MapPin className="h-3.5 w-3.5 shrink-0 text-red-600" />
                                                <span className="line-clamp-1">{defib.address}</span>
                                            </CardDescription>
                                        </CardHeader>
                                        <CardContent className="p-4 pt-0 pb-3 text-xs text-muted-foreground">
                                            {defib.locationNotes && (
                                                <p className="italic bg-muted/40 p-2 rounded-md mb-2">&ldquo;{defib.locationNotes}&rdquo;</p>
                                            )}
                                        </CardContent>
                                        <CardFooter className="p-4 pt-0 flex gap-2">
                                            <Button asChild size="sm" className="w-full bg-red-600 hover:bg-red-700 text-white font-semibold text-xs gap-1.5 shadow-xs">
                                                <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                                                    <Navigation className="h-3.5 w-3.5" /> Walking Directions
                                                </a>
                                            </Button>
                                        </CardFooter>
                                    </Card>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Local EV Charge Points */}
                <div className="pt-8 border-t">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                        <div>
                            <h2 className="text-2xl font-bold font-headline flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                                <Zap className="h-6 w-6" /> Local EV Charge Points
                            </h2>
                            <p className="text-sm text-muted-foreground mt-1">
                                Find electric vehicle charging bays, connector speeds, and exact street locations in {communityName || 'the community'}.
                            </p>
                        </div>
                        <Button asChild className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-2 shrink-0 shadow-sm">
                            <Link href={`${demoPrefix}/defibrillators-and-ev`}>
                                <Navigation className="h-4 w-4" /> Open Full AED &amp; EV Map
                            </Link>
                        </Button>
                    </div>
                    {((aboutData.evChargers && aboutData.evChargers.length > 0) || isDemo) ? (
                        <div className="grid gap-4 sm:grid-cols-2">
                            {(aboutData.evChargers && aboutData.evChargers.length > 0 ? aboutData.evChargers : defaultDemoEvChargers).map((charger, index) => {
                                const dest = charger.lat && charger.lng ? `${charger.lat},${charger.lng}` : encodeURIComponent(charger.address);
                                const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${dest}`;
                                return (
                                    <Card key={charger.id || index} className="border-2 border-emerald-100 dark:border-emerald-950/60 bg-emerald-50/20 dark:bg-emerald-950/10 shadow-xs flex flex-col justify-between">
                                        <CardHeader className="p-4 pb-2">
                                            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${charger.accessType === '24_7' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'}`}>
                                                    {charger.accessType === '24_7' ? '● 24/7 Public Access' : '● Restricted Hours'}
                                                </span>
                                                {charger.powerKw && (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                                                        {charger.powerKw}
                                                    </span>
                                                )}
                                                {charger.connectorType && (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                                                        {charger.connectorType}
                                                    </span>
                                                )}
                                            </div>
                                            <CardTitle className="text-base font-bold text-foreground leading-snug">{charger.name}</CardTitle>
                                            <CardDescription className="text-xs text-muted-foreground flex items-start gap-1 mt-1">
                                                <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600 mt-0.5" />
                                                <span>{charger.address}</span>
                                            </CardDescription>
                                        </CardHeader>
                                        <CardContent className="p-4 pt-0 pb-3 text-xs text-muted-foreground space-y-1.5">
                                            {typeof charger.lat === 'number' && typeof charger.lng === 'number' && (
                                                <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                                                    Location: {charger.lat.toFixed(5)}, {charger.lng.toFixed(5)}
                                                </p>
                                            )}
                                            {charger.operatorName && (
                                                <p>Network: <strong className="text-foreground">{charger.operatorName}</strong>{charger.baysCount ? ` • ${charger.baysCount} bays` : ''}</p>
                                            )}
                                            {charger.locationNotes && (
                                                <p className="italic bg-muted/40 p-2 rounded-md">&ldquo;{charger.locationNotes}&rdquo;</p>
                                            )}
                                        </CardContent>
                                        <CardFooter className="p-4 pt-0 flex gap-2">
                                            <Button asChild size="sm" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs gap-1.5 shadow-xs">
                                                <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                                                    <Navigation className="h-3.5 w-3.5" /> Get Directions
                                                </a>
                                            </Button>
                                        </CardFooter>
                                    </Card>
                                );
                            })}
                        </div>
                    ) : (
                        <Card className="border-dashed bg-muted/20">
                            <CardContent className="py-6 text-center text-sm text-muted-foreground">
                                No EV charge points listed for this community yet. Community leaders can add charging locations in <strong>Leader &gt; About Page</strong>.
                            </CardContent>
                        </Card>
                    )}
                </div>

                {/* Useful Contacts */}
                {aboutData.usefulInformation && aboutData.usefulInformation.length > 0 && (
                    <div className="pt-8 border-t">
                        <h2 className="text-2xl font-bold font-headline mb-6 flex items-center gap-2 text-primary"><Phone className="h-6 w-6"/> Useful Contacts</h2>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {aboutData.usefulInformation.map((contact, index) => (
                                <Card key={index} className="bg-secondary/20 border-none">
                                    <CardHeader>
                                        <CardTitle className="text-lg">{contact.name}</CardTitle>
                                    </CardHeader>
                                    <CardContent className="text-sm">
                                        <p className="font-bold text-foreground">{contact.number}</p>
                                        <p className="mt-1 text-muted-foreground">{contact.address}</p>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    </div>
                )}

                {/* Police Contact */}
                {aboutData.policeContact?.stationName && (
                     <div className="pt-8 border-t">
                         <h2 className="text-2xl font-bold font-headline mb-6 flex items-center gap-2 text-primary"><Shield className="h-6 w-6"/> Police & Community Safety</h2>
                         <Card className="max-w-md bg-destructive/5 border-destructive/20">
                            <CardHeader>
                                <CardTitle>{aboutData.policeContact.stationName}</CardTitle>
                                {aboutData.policeContact.officerName && <CardDescription>Lead: {aboutData.policeContact.officerName}</CardDescription>}
                            </CardHeader>
                            <CardContent className="space-y-3 text-sm">
                                <div className="flex items-center gap-2">
                                    <Phone className="h-4 w-4 text-muted-foreground" />
                                    <span>{aboutData.policeContact.contactPhone}</span>
                                </div>
                                {aboutData.policeContact.contactEmail && (
                                     <div className="flex items-center gap-2">
                                        <Mail className="h-4 w-4 text-muted-foreground" />
                                        <span>{aboutData.policeContact.contactEmail}</span>
                                    </div>
                                )}
                            </CardContent>
                         </Card>
                     </div>
                )}

                {/* Images */}
                {(aboutData.imageOne || aboutData.imageTwo) && (
                    <div className="flex flex-wrap justify-center items-center gap-6">
                        {aboutData.imageOne && (
                            <FittedCardImage
                                src={aboutData.imageOne}
                                alt="Community Image One"
                                className="w-full max-w-[600px] aspect-[16/9] sm:h-[240px] rounded-xl shadow-md border"
                            />
                        )}
                        {aboutData.imageTwo && (
                            <FittedCardImage
                                src={aboutData.imageTwo}
                                alt="Community Image Two"
                                className="w-full max-w-[600px] aspect-[16/9] sm:h-[240px] rounded-xl shadow-md border"
                            />
                        )}
                    </div>
                )}

                {aboutData.mapEmbedCode && (
                    <div className="pt-8 border-t">
                         <h2 className="text-2xl font-bold font-headline mb-6 flex items-center gap-2 text-primary"><MapPin className="h-6 w-6"/> Our Location</h2>
                         <div
                            className="aspect-video w-full rounded-md border bg-muted map-embed-container shadow-md"
                            dangerouslySetInnerHTML={{ __html: aboutData.mapEmbedCode }}
                        />
                    </div>
                )}
                
                {/* FAQs */}
                {faqs && faqs.length > 0 && (
                    <div id="faq-section" className="pt-8 border-t">
                        <h2 className="text-2xl font-bold font-headline mb-6 flex items-center gap-2 text-primary"><HelpCircle className="h-6 w-6" /> Frequently Asked Questions</h2>
                        <Accordion type="single" collapsible className="w-full">
                            {faqs.map(faq => (
                                <AccordionItem key={faq.id} value={faq.id}>
                                    <AccordionTrigger className="text-lg font-semibold">{faq.question}</AccordionTrigger>
                                    <AccordionContent>
                                        <div className="prose dark:prose-invert max-w-none text-muted-foreground" dangerouslySetInnerHTML={{ __html: faq.answer }} />
                                    </AccordionContent>
                                </AccordionItem>
                            ))}
                        </Accordion>
                    </div>
                )}

                {/* Community Leadership */}
                {aboutData.showLeadershipOnAboutPage !== false && aboutData.communityInformation && aboutData.communityInformation.length > 0 && (
                    <div className="pt-8 border-t">
                        <h2 className="text-2xl font-bold font-headline mb-6 flex items-center gap-2 text-primary"><User className="h-6 w-6"/> Community Leadership</h2>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {aboutData.communityInformation.map((leader, index) => (
                                <Card key={index} className="shadow-none border-dashed">
                                    <CardHeader>
                                        <CardTitle className="text-lg">{leader.name}</CardTitle>
                                        {leader.title && <CardDescription>{leader.title}</CardDescription>}
                                    </CardHeader>
                                    <CardContent className="text-sm text-muted-foreground space-y-2">
                                        {leader.email && (
                                            <div className="flex items-center gap-2">
                                                <Mail className="h-4 w-4" />
                                                <a href={`mailto:${leader.email}`} className="hover:underline text-primary break-all">{leader.email}</a>
                                            </div>
                                        )}
                                        {leader.phone && (
                                            <div className="flex items-center gap-2">
                                                <Phone className="h-4 w-4" />
                                                <span>{leader.phone}</span>
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
