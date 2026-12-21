'use client';

import React, { useState, useEffect, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { 
    runGetAllPublicCommunities, 
    PublicCommunityData, 
    runSaveCommunityCentroid,
    runGetAllRegionalNetworks,
    PublicRegionalNetworkData
} from '@/lib/actions/communityActions';

import { calculateDistanceMiles, getCentroidFromGeoJson } from '@/components/communities-map-view';
import { updateUserCommunityAction } from '@/lib/actions/userActions';
import { useUser, useFirestore } from '@/firebase';
import { collection, query, where, onSnapshot, doc, getDocs, updateDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';

import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip';
import { 
    Search, 
    MapPin, 
    Crown, 
    Users, 
    Compass, 
    Loader2, 
    Filter, 
    Sparkles, 
    Building2, 
    ExternalLink,
    LocateFixed,
    Navigation,
    Home,
    AlertCircle,
    Info,
    RotateCcw,
    X,
    Network
} from 'lucide-react';


// Dynamic import for Leaflet map to prevent SSR issues
const CommunitiesMapView = dynamic(() => import('@/components/communities-map-view'), {
    ssr: false,
    loading: () => (
        <div className="w-full h-[550px] md:h-[650px] bg-slate-100 dark:bg-slate-800 rounded-2xl flex flex-col items-center justify-center gap-3 border">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm font-medium text-muted-foreground">Loading Interactive Community Map...</p>
        </div>
    )
});

export default function CommunitiesDiscoveryPage() {
    const { user, userProfile } = useUser();
    const { toast } = useToast();
    const router = useRouter();
    const db = useFirestore();

    const [communities, setCommunities] = useState<PublicCommunityData[]>([]);
    const [regionalNetworks, setRegionalNetworks] = useState<PublicRegionalNetworkData[]>([]);
    const [loading, setLoading] = useState(true);

    // Map Layer Checkbox Filter Toggles
    const [showCommunityBoundaries, setShowCommunityBoundaries] = useState<boolean>(true);
    const [showRegionalNetworks, setShowRegionalNetworks] = useState<boolean>(true);

    // Your True Location State (ONLY set by Registered Home Community or Live GPS — never by searching)
    const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
    const [locationLabel, setLocationLabel] = useState<string>('United Kingdom (National Overview)');
    const [mapFocus, setMapFocus] = useState<{ lat: number; lng: number; zoom?: number; label?: string; seq: number } | null>(null);
    const [searchedAreaCenter, setSearchedAreaCenter] = useState<{ lat: number; lng: number; label: string } | null>(null);
    const [customLocationQuery, setCustomLocationQuery] = useState('');
    const [isLocating, setIsLocating] = useState(false);
    const [isSearchingLocation, setIsSearchingLocation] = useState(false);
    const [locationDenied, setLocationDenied] = useState(false);

    // Filters: Country -> Constituent/State -> Region -> Target Community
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCountry, setSelectedCountry] = useState<string>('United Kingdom');
    const [selectedState, setSelectedState] = useState<string>('all');
    const [selectedRegion, setSelectedRegion] = useState<string>('all');
    const [selectedTargetCommunityId, setSelectedTargetCommunityId] = useState<string>('all');
    const [enableRadiusFilter, setEnableRadiusFilter] = useState<boolean>(true); // Default true for precise location filtering
    const [maxDistanceMiles, setMaxDistanceMiles] = useState<number>(25);
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'no-leader'>('all');

    // Selection
    const [selectedCommunityId, setSelectedCommunityId] = useState<string | null>(null);
    const [switchingId, setSwitchingId] = useState<string | null>(null);

    // Cascading Handlers
    const handleCountryChange = (country: string) => {
        setSelectedCountry(country);
        setSelectedState('all');
        setSelectedRegion('all');
        setSelectedTargetCommunityId('all');
    };

    const handleStateChange = (state: string) => {
        setSelectedState(state);
        setSelectedRegion('all');
        setSelectedTargetCommunityId('all');
    };

    const handleRegionChange = (region: string) => {
        setSelectedRegion(region);
        setSelectedTargetCommunityId('all');
    };

    const handleTargetCommunityChange = (communityId: string) => {
        setSelectedTargetCommunityId(communityId);
        if (communityId !== 'all') {
            setSelectedCommunityId(communityId);
            const target = communities.find(c => c.id === communityId);
            const coords = target?.centroid || (target?.boundary ? getCentroidFromGeoJson(target.boundary) : null);
            if (coords) {
                setMapFocus({ lat: coords.lat, lng: coords.lng, zoom: 12, seq: Date.now() });
            }
        }
    };

    // Geocode unmapped communities
    const geocodeUnmappedCommunities = async (commList: PublicCommunityData[]) => {
        const unmapped = commList.filter(c => !c.centroid && c.boundary);
        for (const comm of unmapped.slice(0, 5)) {
            if (comm.boundary) {
                const centroid = getCentroidFromGeoJson(comm.boundary);
                if (centroid) {
                    comm.centroid = centroid;
                    runSaveCommunityCentroid(comm.id, centroid);
                }
            }
        }
    };

    // Fetch Communities and Regional Networks
    useEffect(() => {
        const fetchCommunitiesAndNetworks = async () => {
            setLoading(true);
            try {
                if (db) {
                    const [commSnap, regRes] = await Promise.all([
                        getDocs(query(collection(db, 'communities'), where('visibility', '==', 'public'))),
                        runGetAllRegionalNetworks(),
                    ]);

                    const clientCommunities: PublicCommunityData[] = commSnap.docs.map(docSnap => {
                        const data = docSnap.data();
                        return {
                            id: docSnap.id,
                            name: data.name || '',
                            country: data.country || '',
                            state: data.state || '',
                            region: data.region || '',
                            status: data.status || 'inactive',
                            leaderCount: data.leaderCount || 0,
                            memberCount: data.memberCount || 0,
                            boundary: data.boundary || undefined,
                            centroid: data.centroid || undefined,
                            communityNetworkId: data.communityNetworkId || undefined,
                            communityNetworkName: data.communityNetworkName || undefined,
                        };
                    });

                    setCommunities(clientCommunities);
                    geocodeUnmappedCommunities(clientCommunities);

                    if (regRes.success && regRes.networks) {
                        setRegionalNetworks(regRes.networks);
                    }
                    setLoading(false);
                    return;
                }
            } catch (clientErr) {
                console.warn("Client Firestore communities fetch failed, falling back to Server Actions:", clientErr);
            }
            setLoading(true);
            const [commRes, regRes] = await Promise.all([
                runGetAllPublicCommunities(),
                runGetAllRegionalNetworks()
            ]);

            if (commRes.success && commRes.communities) {
                setCommunities(commRes.communities);
                geocodeUnmappedCommunities(commRes.communities);
            } else if (commRes.error) {
                toast({ title: "Error", description: commRes.error || "Failed to load communities", variant: "destructive" });
            }

            if (regRes.success && regRes.networks) {
                setRegionalNetworks(regRes.networks);
            }

            setLoading(false);
        };
        fetchCommunitiesAndNetworks();
    }, []);

    const [fetchedUserProfile, setFetchedUserProfile] = useState<any>(null);

    // Fetch logged-in user profile document directly from Firestore
    useEffect(() => {
        if (!db || !user?.uid) return;
        const unsub = onSnapshot(doc(db, "users", user.uid), (snapshot) => {
            if (snapshot.exists()) {
                setFetchedUserProfile(snapshot.data());
            }
        });
        return () => unsub();
    }, [db, user?.uid]);

    // Set User's True Location to Registered Home Community & center map
    const setRegisteredCommunityAsCenter = (
        commList: PublicCommunityData[] = communities,
        profileData: any = fetchedUserProfile,
        silent: boolean = false
    ): boolean => {
        const homeCommId = profileData?.primaryHomeCommunityId || profileData?.homeCommunityId || profileData?.communityId || (user as any)?.communityId;
        
        let homeComm: PublicCommunityData | undefined = undefined;
        if (homeCommId) {
            homeComm = commList.find(c => c.id === homeCommId);
        }

        if (homeComm) {
            let coords = homeComm.centroid;
            if (!coords && homeComm.boundary) {
                coords = getCentroidFromGeoJson(homeComm.boundary) || undefined;
            }
            if (coords) {
                setUserLocation(coords);
                setLocationLabel(`Registered Community (${homeComm.name})`);
                setSearchedAreaCenter(null);
                setMapFocus({ lat: coords.lat, lng: coords.lng, zoom: 10, seq: Date.now() });
                setSelectedCommunityId(homeComm.id);
                if (!silent) {
                    toast({ title: "Your Location Restored", description: `Your location is set to your registered community: ${homeComm.name}` });
                }
                return true;
            }
        } else if (commList.length > 0) {
            // If user has no registered community or not logged in, default to first available community in list
            const defaultComm = commList[0];
            let coords = defaultComm.centroid;
            if (!coords && defaultComm.boundary) {
                coords = getCentroidFromGeoJson(defaultComm.boundary) || undefined;
            }
            if (coords) {
                setUserLocation(coords);
                setLocationLabel(`Overview (${defaultComm.name})`);
                setSearchedAreaCenter(null);
                setMapFocus({ lat: coords.lat, lng: coords.lng, zoom: 9, seq: Date.now() });
                setSelectedCommunityId(defaultComm.id);
                return true;
            }
        }
        return false;
    };

    // Default to user's registered community when communities or user profile first loads
    useEffect(() => {
        if (searchedAreaCenter || searchQuery.trim()) return;
        if (communities.length > 0) {
            setRegisteredCommunityAsCenter(communities, fetchedUserProfile, true);
        }
    }, [communities, fetchedUserProfile]);

    // Get Live Device GPS / Wi-Fi Geolocation (updates Your Location without touching community search)
    const requestGpsLocation = () => {
        if (!navigator.geolocation) {
            toast({ title: "Not Supported", description: "Geolocation is not supported by your browser." });
            return;
        }
        setIsLocating(true);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                setUserLocation(coords);
                const isCoarseEstimate = typeof pos.coords.accuracy === 'number' && pos.coords.accuracy > 5000;
                const accuracyMiles = typeof pos.coords.accuracy === 'number' ? Math.max(1, Math.round(pos.coords.accuracy / 1609.34)) : null;
                setLocationLabel(isCoarseEstimate ? 'Approximate Wi-Fi / ISP Location' : 'Your Live GPS Location');
                setSearchedAreaCenter(null);
                setMapFocus({ lat: coords.lat, lng: coords.lng, zoom: 11, seq: Date.now() });
                setIsLocating(false);
                setLocationDenied(false);
                toast({
                    title: isCoarseEstimate ? "Approximate Location Found" : "Live GPS Location Found",
                    description: isCoarseEstimate && accuracyMiles
                        ? `Using Wi-Fi/ISP estimate (~${accuracyMiles} mi accuracy). On desktop, click "Registered Community" to lock your location to your home hub.`
                        : "Your location pin is now locked to your live GPS coordinates."
                });
            },
            (err) => {
                console.warn("Geolocation denied or unavailable:", err);
                toast({
                    title: "Location Unavailable",
                    description: err.code === 1
                        ? "Location permission was denied. Using your registered home community instead."
                        : "Could not get a GPS fix in time. Using your registered home community instead.",
                    variant: "destructive"
                });
                setIsLocating(false);
                setLocationDenied(true);
                setRegisteredCommunityAsCenter(communities, fetchedUserProfile, true);
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    };

    const handleClearCommunitySearch = () => {
        setCustomLocationQuery('');
        setSearchQuery('');
        setSearchedAreaCenter(null);
        if (userLocation) {
            setMapFocus({ lat: userLocation.lat, lng: userLocation.lng, zoom: 10, seq: Date.now() });
        }
    };

    // Search for a Community, Town, or Postcode WITHOUT resetting or moving the user's location
    const handleCommunityOrAreaSearch = async (queryText?: string) => {
        const term = (queryText ?? customLocationQuery).trim();
        if (!term) {
            handleClearCommunitySearch();
            return;
        }

        const q = term.toLowerCase();

        // 0. Check named Community Networks first (e.g. "Spey Valley" or "City of Inverness")
        const networkMatches = processedCommunities.filter(
            (c) => c.communityNetworkName && c.communityNetworkName.toLowerCase().includes(q)
        );
        if (networkMatches.length > 0) {
            const matchedNetName = networkMatches[0].communityNetworkName!;
            setSearchQuery(term);
            setSearchedAreaCenter(null);
            setSelectedCommunityId(networkMatches[0].id);

            const withCoords = networkMatches.filter((c) => c.centroid);
            if (withCoords.length > 0) {
                const avgLat = withCoords.reduce((acc, c) => acc + c.centroid!.lat, 0) / withCoords.length;
                const avgLng = withCoords.reduce((acc, c) => acc + c.centroid!.lng, 0) / withCoords.length;
                setMapFocus({ lat: avgLat, lng: avgLng, zoom: 10, seq: Date.now() });
            }
            toast({
                title: `Community Network: ${matchedNetName}`,
                description: `Showing ${networkMatches.length} linked communities in "${matchedNetName}". Your location remains locked.`,
            });
            return;
        }

        // 1. Check registered communities by name (exact -> startsWith -> includes)
        const exactMatch = processedCommunities.find(c => c.name.toLowerCase() === q);
        const prefixMatch = processedCommunities.find(c => c.name.toLowerCase().startsWith(q));
        const partialMatch = processedCommunities.find(c => c.name.toLowerCase().includes(q));
        const bestCommMatch = exactMatch || prefixMatch || partialMatch;

        if (bestCommMatch) {
            setSearchQuery(term);
            setSearchedAreaCenter(null);
            setSelectedCommunityId(bestCommMatch.id);

            const coords = bestCommMatch.centroid || (bestCommMatch.boundary ? getCentroidFromGeoJson(bestCommMatch.boundary) : null);
            if (coords) {
                setMapFocus({ lat: coords.lat, lng: coords.lng, zoom: 12, seq: Date.now() });
                toast({
                    title: "Community Found",
                    description: `Viewing ${bestCommMatch.name} on the map. Your location remains locked.`
                });
                return;
            }
        }

        // 2. Otherwise geocode town / postcode / region to pan map & show nearby communities (without altering userLocation!)
        setIsSearchingLocation(true);
        try {
            const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&countrycodes=gb&q=${encodeURIComponent(term)}`);
            const data = await response.json();

            if (data && data.length > 0) {
                const lat = parseFloat(data[0].lat);
                const lng = parseFloat(data[0].lon);
                const areaName = data[0].display_name.split(',')[0] || term;
                // Clear name-only filter so all communities near this postcode/town appear
                setSearchQuery('');
                setSearchedAreaCenter({ lat, lng, label: areaName });
                setMapFocus({ lat, lng, zoom: 11, label: areaName, seq: Date.now() });
                toast({
                    title: `Exploring ${areaName}`,
                    description: `Showing communities near ${areaName}. Your personal location was not changed.`
                });
            } else if (!bestCommMatch) {
                toast({
                    title: "No Communities or Postcode Found",
                    description: `Could not find "${term}". Try a community name, town, or UK postcode.`,
                    variant: "destructive"
                });
            }
        } catch (error) {
            toast({ title: "Search Error", description: "Failed to search area. Please try again.", variant: "destructive" });
        } finally {
            setIsSearchingLocation(false);
        }
    };



    const [dbCountries, setDbCountries] = useState<{ id: string; name: string }[]>([]);
    const [dbStates, setDbStates] = useState<{ id: string; name: string; parent?: string }[]>([]);
    const [dbRegions, setDbRegions] = useState<{ id: string; name: string; parent?: string }[]>([]);

    // 1. Fetch 250+ Countries from locations collection
    useEffect(() => {
        if (!db) return;
        const q = query(collection(db, "locations"), where("type", "==", "country"));
        const unsub = onSnapshot(q, (snapshot) => {
            const countryList = snapshot.docs.map(doc => ({ id: doc.id, name: (doc.data().name || '').trim() })).sort((a, b) => {
                const popular = ['United Kingdom', 'United States'];
                const aIsPopular = popular.indexOf(a.name);
                const bIsPopular = popular.indexOf(b.name);
                if (aIsPopular > -1 && bIsPopular > -1) return aIsPopular - bIsPopular;
                if (aIsPopular > -1) return -1;
                if (bIsPopular > -1) return 1;
                return a.name.localeCompare(b.name);
            });
            setDbCountries(countryList);
        });
        return () => unsub();
    }, [db]);

    // Selected Country Location Doc
    const selectedCountryDoc = useMemo(() => {
        if (selectedCountry === 'all') return null;
        return dbCountries.find(c => c.name.toLowerCase() === selectedCountry.toLowerCase() || c.id === selectedCountry);
    }, [dbCountries, selectedCountry]);

    // 2. Fetch States/Constituents based on selected Country ID
    useEffect(() => {
        if (!db || !selectedCountryDoc) {
            setDbStates([]);
            return;
        }
        const q = query(collection(db, "locations"), where("type", "==", "state"), where("parent", "==", selectedCountryDoc.id));
        const unsub = onSnapshot(q, (snapshot) => {
            const stateList = snapshot.docs.map(doc => ({ id: doc.id, name: (doc.data().name || '').trim(), parent: doc.data().parent })).sort((a, b) => a.name.localeCompare(b.name));
            setDbStates(stateList);
        });
        return () => unsub();
    }, [db, selectedCountryDoc]);

    // Selected State Location Doc
    const selectedStateDoc = useMemo(() => {
        if (selectedState === 'all') return null;
        return dbStates.find(s => s.name.toLowerCase() === selectedState.toLowerCase() || s.id === selectedState);
    }, [dbStates, selectedState]);

    // 3. Fetch Regions based on selected State ID
    useEffect(() => {
        if (!db || !selectedStateDoc) {
            setDbRegions([]);
            return;
        }
        const q = query(collection(db, "locations"), where("type", "==", "region"), where("parent", "==", selectedStateDoc.id));
        const unsub = onSnapshot(q, (snapshot) => {
            const regionList = snapshot.docs.map(doc => ({ id: doc.id, name: (doc.data().name || '').trim(), parent: doc.data().parent })).sort((a, b) => a.name.localeCompare(b.name));
            setDbRegions(regionList);
        });
        return () => unsub();
    }, [db, selectedStateDoc]);

    // Dynamic Cascading Location Lists
    const availableCountries = useMemo(() => {
        if (dbCountries.length > 0) {
            return dbCountries.map(c => c.name);
        }
        const set = new Set<string>(['United Kingdom', 'United States']);
        communities.forEach(c => {
            if (c.country) set.add(c.country);
        });
        return Array.from(set).sort();
    }, [dbCountries, communities]);

    const availableStates = useMemo(() => {
        if (dbStates.length > 0) {
            return dbStates.map(s => s.name);
        }
        const set = new Set<string>();
        communities.forEach(c => {
            const matchCountry = selectedCountry === 'all' || (c.country && c.country.toLowerCase() === selectedCountry.toLowerCase());
            if (matchCountry && c.state) {
                set.add(c.state);
            }
        });
        return Array.from(set).sort();
    }, [dbStates, communities, selectedCountry]);

    const availableRegions = useMemo(() => {
        if (dbRegions.length > 0) {
            return dbRegions.map(r => r.name);
        }
        const set = new Set<string>();
        communities.forEach(c => {
            const matchCountry = selectedCountry === 'all' || (c.country && c.country.toLowerCase() === selectedCountry.toLowerCase());
            const matchState = selectedState === 'all' || (c.state && c.state.toLowerCase() === selectedState.toLowerCase());
            if (matchCountry && matchState && c.region) {
                set.add(c.region);
            }
        });
        return Array.from(set).sort();
    }, [dbRegions, communities, selectedCountry, selectedState]);

    const availableTargetCommunities = useMemo(() => {
        return communities.filter(c => {
            const matchCountry = selectedCountry === 'all' || (c.country && c.country.toLowerCase() === selectedCountry.toLowerCase());
            const matchState = selectedState === 'all' || (c.state && c.state.toLowerCase() === selectedState.toLowerCase());
            const matchRegion = selectedRegion === 'all' || (c.region && c.region.toLowerCase() === selectedRegion.toLowerCase());
            return matchCountry && matchState && matchRegion;
        }).sort((a, b) => a.name.localeCompare(b.name));
    }, [communities, selectedCountry, selectedState, selectedRegion]);

    // Enhanced Communities with Distance & Centroids
    const processedCommunities = useMemo(() => {
        return communities.map(c => {
            let coords = c.centroid;
            if (!coords && c.boundary) {
                coords = getCentroidFromGeoJson(c.boundary) || undefined;
            }

            let distance: number | undefined = undefined;
            if (userLocation && coords) {
                distance = calculateDistanceMiles(userLocation.lat, userLocation.lng, coords.lat, coords.lng);
            }

            return {
                ...c,
                centroid: coords,
                distance
            };
        });
    }, [communities, userLocation]);

    // Filtered & Sorted Communities
    const filteredCommunities = useMemo(() => {
        return processedCommunities.filter(c => {
            // Country Filter
            if (selectedCountry !== 'all') {
                if (!c.country || c.country.toLowerCase() !== selectedCountry.toLowerCase()) {
                    return false;
                }
            }

            // State / Constituent Filter
            if (selectedState !== 'all') {
                if (!c.state || c.state.toLowerCase() !== selectedState.toLowerCase()) {
                    return false;
                }
            }

            // Region Filter
            if (selectedRegion !== 'all') {
                if (!c.region || c.region.toLowerCase() !== selectedRegion.toLowerCase()) {
                    return false;
                }
            }

            // Target Community Filter
            if (selectedTargetCommunityId !== 'all') {
                if (c.id !== selectedTargetCommunityId) {
                    return false;
                }
            }

            // Text Search (matches community name, region, state, OR named Community Network!)
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                const matchName = c.name.toLowerCase().includes(q);
                const matchRegion = c.region?.toLowerCase().includes(q);
                const matchState = c.state?.toLowerCase().includes(q);
                const matchNetwork = c.communityNetworkName?.toLowerCase().includes(q);
                if (!matchName && !matchRegion && !matchState && !matchNetwork) return false;
            }

            // Status Filter
            if (statusFilter === 'active' && (c.leaderCount || 0) === 0 && c.status !== 'active') return false;
            if (statusFilter === 'no-leader' && (c.leaderCount || 0) > 0) return false;

            // Distance Radius Filter:
            // - Bypassed when user explicitly types a community search query or selects a specific community
            // - Measured around searchedAreaCenter if user searched a postcode/town, otherwise around userLocation
            const isDirectCommunityQuery = searchQuery.trim() !== '' || selectedTargetCommunityId !== 'all';
            const radiusOrigin = searchedAreaCenter || userLocation;
            if (enableRadiusFilter && radiusOrigin && !isDirectCommunityQuery) {
                if (!c.centroid) return false;
                const distFromOrigin = searchedAreaCenter
                    ? calculateDistanceMiles(searchedAreaCenter.lat, searchedAreaCenter.lng, c.centroid.lat, c.centroid.lng)
                    : c.distance;
                if (distFromOrigin === undefined || distFromOrigin > maxDistanceMiles) {
                    return false;
                }
            }

            return true;
        }).sort((a, b) => {
            if (searchedAreaCenter && a.centroid && b.centroid) {
                const distA = calculateDistanceMiles(searchedAreaCenter.lat, searchedAreaCenter.lng, a.centroid.lat, a.centroid.lng);
                const distB = calculateDistanceMiles(searchedAreaCenter.lat, searchedAreaCenter.lng, b.centroid.lat, b.centroid.lng);
                return distA - distB;
            }
            if (a.distance !== undefined && b.distance !== undefined) {
                return a.distance - b.distance;
            }
            return a.name.localeCompare(b.name);
        });
    }, [processedCommunities, searchQuery, selectedCountry, selectedState, selectedRegion, selectedTargetCommunityId, statusFilter, enableRadiusFilter, maxDistanceMiles, userLocation, searchedAreaCenter]);

    // Switch Community Handler
    const handleSwitchCommunity = async (commId: string, commName: string) => {
        if (!user) {
            router.push('/signup');
            return;
        }
        setSwitchingId(commId);

        if (typeof window !== 'undefined') {
            sessionStorage.setItem('visitedCommunityId', commId);
            sessionStorage.setItem('visitedCommunityName', commName);
            window.dispatchEvent(new Event('community-change'));
        }

        const res = await updateUserCommunityAction({ userId: user.uid, communityId: commId }).catch((e) => {
            console.error("updateUserCommunityAction error:", e);
            return { success: true, communityName: commName };
        });
        setSwitchingId(null);

        if (res.success) {
            toast({ title: "Community Switched!", description: `You are now viewing ${commName}` });
            window.location.href = `/home?community=${commId}`;
        } else {
            toast({ title: "Error", description: res.error || "Failed to switch community", variant: "destructive" });
        }
    };


    // Stats Counters
    const activeCount = useMemo(() => communities.filter(c => c.status === 'active' || (c.leaderCount || 0) > 0).length, [communities]);
    const noLeaderCount = useMemo(() => communities.filter(c => (c.leaderCount || 0) === 0).length, [communities]);

    const hasCustomFilters =
        searchQuery.trim() !== '' ||
        customLocationQuery.trim() !== '' ||
        searchedAreaCenter !== null ||
        selectedCountry !== 'United Kingdom' ||
        selectedState !== 'all' ||
        selectedRegion !== 'all' ||
        selectedTargetCommunityId !== 'all' ||
        statusFilter !== 'all' ||
        !enableRadiusFilter ||
        maxDistanceMiles !== 25 ||
        !showCommunityBoundaries ||
        !showRegionalNetworks;

    const handleResetFilters = () => {
        setSearchQuery('');
        setCustomLocationQuery('');
        setSearchedAreaCenter(null);
        setSelectedCountry('United Kingdom');
        setSelectedState('all');
        setSelectedRegion('all');
        setSelectedTargetCommunityId('all');
        setStatusFilter('all');
        setEnableRadiusFilter(true);
        setMaxDistanceMiles(25);
        setShowCommunityBoundaries(true);
        setShowRegionalNetworks(true);
        setSelectedCommunityId(null);
        setRegisteredCommunityAsCenter(communities, fetchedUserProfile, true);
        toast({
            title: 'Filters Reset',
            description: 'Restored default map filters and returned view to your registered community.',
        });
    };

    return (
        <div className="container mx-auto px-4 py-6 sm:py-8 space-y-6 max-w-7xl">
            {/* Vibrant Gradient Hero Section */}
            <div className="rounded-3xl overflow-hidden border-2 border-teal-400/40 dark:border-teal-700/50 shadow-lg bg-gradient-to-r from-slate-900 via-teal-800 to-sky-700 text-white p-6 sm:p-8">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
                    <div className="space-y-2 max-w-2xl">
                        <div className="flex items-center gap-2 flex-wrap">
                            <Badge className="bg-white/15 hover:bg-white/15 text-teal-100 border-white/25 text-[10px] font-bold uppercase tracking-wider gap-1">
                                <Sparkles className="h-3 w-3 text-amber-300" />
                                Interactive Geofenced Map
                            </Badge>
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-black font-headline flex items-center gap-2.5 tracking-tight">
                            <div className="p-2 rounded-xl bg-white/15 border border-white/25 shadow-inner">
                                <Compass className="h-6 w-6 text-teal-200" />
                            </div>
                            Explore Communities
                        </h1>
                        <p className="text-sky-100/90 text-xs sm:text-sm leading-relaxed">
                            Find local digital town squares near you, explore mapped community boundaries, visit neighbouring hubs, or claim leadership of an available area.
                        </p>
                    </div>

                    {/* Colourful Stats Pills */}
                    <div className="flex flex-wrap gap-2 text-xs font-bold">
                        <Badge className="px-3 py-1.5 bg-white/15 hover:bg-white/20 text-white border border-white/25 shadow-xs">
                            <Building2 className="h-3.5 w-3.5 mr-1.5 text-sky-200" />
                            {communities.length} Communities
                        </Badge>
                        <Badge className="px-3 py-1.5 bg-emerald-500/25 hover:bg-emerald-500/30 text-emerald-100 border border-emerald-300/40 shadow-xs">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 mr-1.5 inline-block animate-pulse"></span>
                            {activeCount} Active
                        </Badge>
                        <Badge className="px-3 py-1.5 bg-amber-400/25 hover:bg-amber-400/30 text-amber-100 border border-amber-300/40 shadow-xs">
                            <Crown className="h-3.5 w-3.5 mr-1.5 text-amber-300" />
                            {noLeaderCount} Leader Needed
                        </Badge>
                    </div>
                </div>
            </div>

            {/* Colourful Filter Toolbar with Reset Filters Tab */}
            <Card className="border-t-4 border-t-teal-600 shadow-md bg-gradient-to-b from-teal-50/35 via-card to-card dark:from-teal-950/20 overflow-hidden">
                <div className="px-4 sm:px-6 py-3 border-b bg-gradient-to-r from-teal-500/10 via-sky-500/10 to-indigo-500/10 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-teal-600 text-white shadow-xs">
                            <Filter className="h-3.5 w-3.5" />
                        </div>
                        <span className="text-sm font-bold text-foreground">Map &amp; Region Filters</span>
                        <Badge variant="outline" className="bg-background/80 text-[11px] font-semibold border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-200">
                            Showing {filteredCommunities.length} of {communities.length}
                        </Badge>
                    </div>

                    <Button
                        type="button"
                        size="sm"
                        variant={hasCustomFilters ? 'default' : 'outline'}
                        onClick={handleResetFilters}
                        className={
                            hasCustomFilters
                                ? 'h-8 text-xs font-bold gap-1.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 shadow-xs'
                                : 'h-8 text-xs font-semibold gap-1.5 border-teal-300 dark:border-teal-700 hover:bg-teal-50 dark:hover:bg-teal-950/40'
                        }
                    >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset Filters
                    </Button>
                </div>
                <CardContent className="p-4 sm:p-6 space-y-4">
                    {/* Your Location Pin Bar + Independent Community / Area Search */}
                    <div className="p-4 bg-gradient-to-r from-blue-50/80 to-teal-50/50 dark:from-blue-950/40 dark:to-teal-950/20 border border-blue-100 dark:border-blue-900/50 rounded-2xl space-y-3">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                            <div className="flex flex-wrap items-center gap-3">
                                <div className="flex items-center gap-2">
                                    <Navigation className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                                    <div>
                                        <span className="text-muted-foreground block text-[11px]">Your Location (Locked):</span>
                                        <strong className="text-blue-950 dark:text-blue-200 text-sm font-bold">{locationLabel}</strong>
                                    </div>
                                </div>

                                {(searchedAreaCenter || searchQuery.trim()) && (
                                    <Badge className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5 py-1 px-2.5 text-xs font-semibold shadow-xs">
                                        <Search className="h-3 w-3" />
                                        <span>
                                            Exploring: {searchedAreaCenter ? searchedAreaCenter.label : `"${searchQuery.trim()}"`}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleClearCommunitySearch}
                                            className="ml-1 rounded-full hover:bg-white/20 p-0.5 transition-colors"
                                            title="Clear search and return map view to your location"
                                        >
                                            <X className="h-3 w-3" />
                                        </button>
                                    </Badge>
                                )}
                            </div>

                            {/* Your Location Source Buttons */}
                            <div className="flex items-center gap-2 w-full sm:w-auto">
                                <Button 
                                    size="sm" 
                                    variant="outline" 
                                    onClick={() => setRegisteredCommunityAsCenter()}
                                    className="h-8 text-xs font-semibold gap-1.5 bg-background shadow-xs hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/50 border-emerald-200"
                                    title="Set your location to your registered home community"
                                >
                                    <Home className="h-3.5 w-3.5 text-emerald-600" />
                                    <span>Registered Community</span>
                                </Button>

                                <div className="flex items-center gap-1">
                                    <Button 
                                        size="sm" 
                                        variant="outline" 
                                        onClick={requestGpsLocation} 
                                        disabled={isLocating}
                                        className="h-8 text-xs font-semibold gap-1.5 bg-background shadow-xs hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-blue-950/50"
                                        title="Set your location from live device GPS"
                                    >
                                        {isLocating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LocateFixed className="h-3.5 w-3.5 text-blue-600" />}
                                        <span>Live GPS</span>
                                    </Button>

                                    <TooltipProvider>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <button type="button" className="text-amber-600 dark:text-amber-400 hover:text-amber-700 p-1 transition-colors rounded-full hover:bg-amber-100/50 dark:hover:bg-amber-950/50" aria-label="Wi-Fi accuracy information">
                                                    <AlertCircle className="h-4 w-4" />
                                                </button>
                                            </TooltipTrigger>
                                            <TooltipContent className="max-w-xs text-xs p-3 space-y-1.5 bg-slate-900 text-slate-100 border-slate-700 shadow-xl">
                                                <p className="font-bold text-amber-300 flex items-center gap-1.5">
                                                    <AlertCircle className="h-3.5 w-3.5" />
                                                    Desktop Wi-Fi vs Mobile GPS
                                                </p>
                                                <p className="leading-relaxed">
                                                    Desktop Wi-Fi connections rely on ISP routing hubs which can place you hundreds of miles away. Use <strong>Registered Community</strong> on desktop, or <strong>Live GPS</strong> when travelling on mobile.
                                                </p>
                                            </TooltipContent>
                                        </Tooltip>
                                    </TooltipProvider>
                                </div>
                            </div>
                        </div>

                        {/* Community / Town / Postcode Search (pans map & filters results WITHOUT changing Your Location) */}
                        <div className="flex items-center gap-2 pt-2 border-t border-blue-100/80 dark:border-blue-900/40">
                            <div className="relative flex-1">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                                <Input
                                    placeholder="Search for a community, town, or postcode (e.g. Ullapool, Salford, IV26)..."
                                    value={customLocationQuery}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setCustomLocationQuery(val);
                                        setSearchQuery(val);
                                        if (!val.trim()) {
                                            setSearchedAreaCenter(null);
                                        }
                                    }}
                                    onKeyDown={(e) => e.key === 'Enter' && handleCommunityOrAreaSearch()}
                                    className="h-9 text-xs pl-8 pr-8 bg-background border-teal-200 dark:border-teal-800 focus-visible:ring-teal-500"
                                />
                                {customLocationQuery && (
                                    <button
                                        type="button"
                                        onClick={handleClearCommunitySearch}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded-full"
                                        title="Clear community search"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                            <Button 
                                size="sm" 
                                variant="default"
                                onClick={() => handleCommunityOrAreaSearch()}
                                disabled={isSearchingLocation || !customLocationQuery.trim()}
                                className="h-9 text-xs font-semibold shrink-0 bg-teal-600 hover:bg-teal-700 text-white gap-1.5"
                            >
                                {isSearchingLocation ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                                <span>Search Communities</span>
                            </Button>
                        </div>
                    </div>

                    {/* Cascading Location Filter Toolbar (Country -> Constituent -> Region -> Community) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        {/* 1. Country Select */}
                        <div>
                            <Label className="text-[11px] font-medium text-muted-foreground mb-1 block">Country</Label>
                            <Select value={selectedCountry} onValueChange={handleCountryChange}>
                                <SelectTrigger className="h-9 text-xs">
                                    <SelectValue placeholder="All Countries" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Countries</SelectItem>
                                    {availableCountries.map(c => (
                                        <SelectItem key={c} value={c}>{c}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* 2. Constituent / State Select */}
                        <div>
                            <Label className="text-[11px] font-medium text-muted-foreground mb-1 block">
                                {selectedCountry === 'United Kingdom' ? 'Constituent' : selectedCountry === 'United States' ? 'State' : 'State / Constituent'}
                            </Label>
                            <Select value={selectedState} onValueChange={handleStateChange}>
                                <SelectTrigger className="h-9 text-xs">
                                    <SelectValue placeholder="All Constituents" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All {selectedCountry === 'United Kingdom' ? 'Constituents' : 'States'}</SelectItem>
                                    {availableStates.map(st => (
                                        <SelectItem key={st} value={st}>{st}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* 3. Region Select */}
                        <div>
                            <Label className="text-[11px] font-medium text-muted-foreground mb-1 block">Region</Label>
                            <Select value={selectedRegion} onValueChange={handleRegionChange}>
                                <SelectTrigger className="h-9 text-xs">
                                    <SelectValue placeholder="All Regions" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Regions</SelectItem>
                                    {availableRegions.map(reg => (
                                        <SelectItem key={reg} value={reg}>{reg}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* 4. Specific Community Select */}
                        <div>
                            <Label className="text-[11px] font-medium text-muted-foreground mb-1 block">Community</Label>
                            <Select value={selectedTargetCommunityId} onValueChange={handleTargetCommunityChange}>
                                <SelectTrigger className="h-9 text-xs">
                                    <SelectValue placeholder="All Communities" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Communities</SelectItem>
                                    {availableTargetCommunities.map(comm => (
                                        <SelectItem key={comm.id} value={comm.id}>{comm.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* 5. Status Filter */}
                        <div>
                            <Label className="text-[11px] font-medium text-muted-foreground mb-1 block">Leader Status</Label>
                            <Select value={statusFilter} onValueChange={(val: any) => setStatusFilter(val)}>
                                <SelectTrigger className="h-9 text-xs">
                                    <SelectValue placeholder="All Statuses" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Statuses</SelectItem>
                                    <SelectItem value="active">Active Only</SelectItem>
                                    <SelectItem value="no-leader">Leader Role Available</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {/* Optional Radius Slider Toggle */}
                    <div className="pt-2 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm">
                        <div className="flex items-center space-x-2">
                            <Checkbox 
                                id="radius-filter" 
                                checked={enableRadiusFilter} 
                                onCheckedChange={(checked) => setEnableRadiusFilter(!!checked)} 
                            />
                            <Label htmlFor="radius-filter" className="text-xs cursor-pointer font-medium">
                                Filter list by distance radius from {searchedAreaCenter ? `searched area (${searchedAreaCenter.label})` : locationLabel.split(',')[0]}
                            </Label>
                        </div>

                        {enableRadiusFilter && (
                            <div className="flex items-center gap-3 w-full sm:w-auto">
                                <span className="text-xs text-muted-foreground whitespace-nowrap">
                                    Radius: <strong>{maxDistanceMiles} miles</strong>
                                </span>
                                <div className="w-full sm:w-48">
                                    <Slider
                                        value={[maxDistanceMiles]}
                                        min={5}
                                        max={150}
                                        step={5}
                                        onValueChange={(val) => setMaxDistanceMiles(val[0])}
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Map Layer Overlay Checkbox Toggles */}
                    <div className="pt-3 border-t flex flex-wrap items-center justify-between gap-4 text-xs">
                        <div className="flex flex-wrap items-center gap-6">
                            <span className="font-semibold text-muted-foreground uppercase text-[10px] tracking-wider">Map Layer Filters:</span>
                            
                            <div className="flex items-center space-x-2">
                                <Checkbox 
                                    id="show-community-layers" 
                                    checked={showCommunityBoundaries} 
                                    onCheckedChange={(checked) => setShowCommunityBoundaries(!!checked)} 
                                />
                                <Label htmlFor="show-community-layers" className="text-xs cursor-pointer font-medium flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span>
                                    <span>Community Hubs & Boundaries</span>
                                </Label>
                            </div>

                            <div className="flex items-center space-x-2">
                                <Checkbox 
                                    id="show-regional-layers" 
                                    checked={showRegionalNetworks} 
                                    onCheckedChange={(checked) => setShowRegionalNetworks(!!checked)} 
                                />
                                <Label htmlFor="show-regional-layers" className="text-xs cursor-pointer font-medium flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300">
                                    <span className="w-3 h-2 rounded-xs border border-indigo-500 bg-indigo-500/30 inline-block"></span>
                                    <span>Regional Networks ({regionalNetworks.length})</span>
                                </Label>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Main Interactive Grid Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Interactive Leaflet Map Column */}
                <div className="lg:col-span-7 xl:col-span-8">
                    <CommunitiesMapView
                        communities={filteredCommunities}
                        allCommunities={processedCommunities}
                        regionalNetworks={regionalNetworks}
                        showCommunityBoundaries={showCommunityBoundaries}
                        showRegionalNetworks={showRegionalNetworks}
                        userLocation={userLocation}
                        mapFocus={mapFocus}
                        selectedCommunityId={selectedCommunityId}
                        onSelectCommunity={(id) => setSelectedCommunityId(id)}
                        onRequestGpsLocation={requestGpsLocation}
                        isLocating={isLocating}
                    />
                </div>


                {/* Search Results List Column */}
                <div className="lg:col-span-5 xl:col-span-4 space-y-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-lg font-bold font-headline">
                            Matching Communities ({filteredCommunities.length})
                        </h2>
                        {userLocation && (
                            <span className="text-xs text-muted-foreground">Sorted by distance</span>
                        )}
                    </div>

                    {loading ? (
                        <div className="flex flex-col items-center justify-center p-12 space-y-3">
                            <Loader2 className="h-8 w-8 animate-spin text-primary" />
                            <p className="text-sm text-muted-foreground">Loading communities...</p>
                        </div>
                    ) : filteredCommunities.length === 0 ? (
                        <Card className="text-center p-8">
                            <CardContent className="space-y-3 pt-6">
                                <Building2 className="h-10 w-10 text-muted-foreground mx-auto" />
                                <h3 className="font-semibold text-lg">No Communities Found</h3>
                                <p className="text-sm text-muted-foreground">
                                    Try expanding your search radius or clearing your region filter.
                                </p>
                                <Button 
                                    variant="outline" 
                                    size="sm" 
                                    onClick={handleResetFilters}
                                >
                                    Reset Filters
                                </Button>
                            </CardContent>
                        </Card>
                    ) : (
                        <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                            {filteredCommunities.map(comm => {
                                const isActive = comm.status === 'active' || (comm.leaderCount || 0) > 0;
                                const isSelected = selectedCommunityId === comm.id;

                                return (
                                    <Card 
                                        key={comm.id} 
                                        className={`transition-all duration-200 cursor-pointer hover:border-primary/50 ${isSelected ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'bg-card'}`}
                                        onClick={() => setSelectedCommunityId(comm.id)}
                                    >
                                        <CardContent className="p-4 space-y-3">
                                            <div className="flex items-start justify-between gap-2">
                                                <div>
                                                    <h3 className="font-bold text-base hover:text-primary flex items-center gap-1.5">
                                                        {comm.name}
                                                    </h3>
                                                    <p className="text-xs text-muted-foreground">
                                                        {[comm.region, comm.state].filter(Boolean).join(', ')}
                                                    </p>
                                                    {comm.communityNetworkName && (
                                                        <Badge variant="outline" className="mt-1 text-[10px] font-bold bg-teal-50/80 text-teal-800 border-teal-300 dark:bg-teal-950/50 dark:text-teal-200 dark:border-teal-700 gap-1">
                                                            <Network className="h-2.5 w-2.5 text-teal-600" />
                                                            Part of {comm.communityNetworkName}
                                                        </Badge>
                                                    )}
                                                </div>
                                                <Badge variant={isActive ? "default" : "secondary"} className={isActive ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300" : "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"}>
                                                    {isActive ? 'Active' : 'Leader Needed'}
                                                </Badge>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground pt-1 border-t">
                                                <span className="flex items-center gap-1">
                                                    <Users className="h-3.5 w-3.5 text-primary" />
                                                    <strong>{comm.memberCount || 0}</strong> Members
                                                </span>
                                                <span className="flex items-center gap-1">
                                                    <Crown className="h-3.5 w-3.5 text-amber-500" />
                                                    <strong>{comm.leaderCount || 0}</strong> Leaders
                                                </span>
                                                {comm.distance !== undefined && (
                                                    <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400 font-semibold ml-auto">
                                                        <MapPin className="h-3.5 w-3.5" />
                                                        {comm.distance} mi
                                                    </span>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-2 pt-2">
                                                <Button 
                                                    size="sm" 
                                                    className="w-full text-xs font-semibold" 
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleSwitchCommunity(comm.id, comm.name);
                                                    }}
                                                    disabled={switchingId === comm.id}
                                                >
                                                    {switchingId === comm.id ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <ExternalLink className="h-3.5 w-3.5 mr-1" />}
                                                    Visit Community Hub
                                                </Button>

                                                {(comm.leaderCount || 0) === 0 && (
                                                    <Button 
                                                        size="sm" 
                                                        variant="outline"
                                                        className="w-full text-xs border-amber-300 text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/50"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            router.push('/signup/leader');
                                                        }}
                                                    >
                                                        <Crown className="h-3.5 w-3.5 mr-1 text-amber-500" />
                                                        Become Leader
                                                    </Button>
                                                )}
                                            </div>
                                        </CardContent>
                                    </Card>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
