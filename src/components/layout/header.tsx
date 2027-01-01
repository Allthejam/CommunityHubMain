'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Home as HomeIcon,
  User as UserIcon,
  Users as UsersIcon,
  Bell,
  LogOut,
  Building,
  Briefcase,
  Star,
  Newspaper,
  MessagesSquare,
  Building2,
  Map as MapIcon,
  Loader2,
  Store,
  ChevronDown,
  Shield,
  Truck,
  ShieldAlert,
  Settings as SettingsIcon,
  Crown,
  ShoppingCart,
  BadgeHelp,
  Siren,
  HeartHandshake,
  Heart,
  Calendar as CalendarIcon,
  Tv,
  X,
  BookOpen,
  Target,
  ClipboardList,
  ArrowLeft,
  UserPlus,
  Navigation,
  HeartPulse,
  Bus,
  Search,
  Sparkles,
  FileDown,
  Printer,
  Compass,
  MapPin,
  Gamepad2,
} from 'lucide-react';

import { signOut } from 'firebase/auth';
import { doc, collection, query, where, onSnapshot, serverTimestamp, updateDoc, getDoc } from 'firebase/firestore';

import { trigger1ClickGrabBag } from '@/lib/emergency-grab-bag-generator';
import { performGlobalLogout } from '@/lib/auth-logout';
import { canAccessChat } from '@/lib/chat-permissions';

import { useAuth, useUser, useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuPortal,
  DropdownMenuSubContent,
} from '@/components/ui/dropdown-menu';
import { Logo } from '@/components/icons';
import { cn } from '@/lib/utils';
import { MobileNav } from './mobile-nav';
import { NotificationBell } from './notification-bell';
import { Badge } from '../ui/badge';
import { Sheet, SheetTrigger } from '../ui/sheet';
import { Cart } from '../cart';
import { useCart } from '@/contexts/cart-context';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';
import { type Notification } from '@/lib/types/notifications';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from '@/components/ui/dialog';
import { CommunitySelector, type CommunitySelection } from '../community-selector';
import { useToast } from '@/hooks/use-toast';
import { updateUserCommunityAction, returnToHomeCommunityAction } from '@/lib/actions/userActions';
import { recordCommunityVisitAction } from '@/lib/actions/favouriteCommunitiesActions';
import { clearVisitedCommunity } from '@/hooks/use-active-community-id';
import { runAddCommunityToLeadership } from '@/lib/actions/teamActions';
import { ScrollArea } from '../ui/scroll-area';
import { Skeleton } from '../ui/skeleton';
import { Calendar } from '../ui/calendar';

const accountTypeIcons = {
    personal: UserIcon,
    business: Briefcase,
    leader: UsersIcon,
    president: Crown,
    enterprise: Building,
    advertiser: Star,
    admin: LayoutDashboard,
    owner: LayoutDashboard,
    reporter: Newspaper,
    'police-liaison-officer': Shield,
};

const mainNavItems = [
    { href: '/home', label: 'Home', icon: HomeIcon },
    { href: '/feed', label: 'Feed', icon: Newspaper },
    { href: '/travel', label: 'Travel', icon: Navigation },
    { href: '/shopping', label: 'Shopping', icon: Store },
    { href: '/chat', label: 'Chat', icon: MessagesSquare },
];

const discoverSubItems = [
    { href: '/defibrillators-and-ev', label: 'Defibrillators & EV Chargers', icon: HeartPulse, isEmergency: true },
    { href: '/travel', label: 'Local Travel & Transit', icon: Navigation },
    { href: '/events', label: 'Events', icon: CalendarIcon },
    { href: '/whatson', label: "What's On", icon: Tv },
    { href: '/news', label: 'News', icon: Newspaper },
    { href: '/directory', label: 'Businesses', icon: Building2 },
    { href: '/enterprise-partners', label: 'Enterprise Partners', icon: Briefcase },
    { href: '/national-advertisers', label: 'National Advertisers', icon: Star },
    { href: '/regional-networks', label: 'Regional Networks', icon: MapIcon },
];

const engageSubItems = [
    { href: '/communities', label: 'Community Map', icon: MapIcon },
    { href: '/forum', label: 'Forum', icon: UsersIcon },
    { href: '/jobs', label: 'Jobs', icon: Briefcase },
    { href: '/marketplace', label: 'Buy, Swap & Sell', icon: ShoppingCart },
    { href: '/lost-and-found', label: 'Lost & Found', icon: HeartHandshake },
    { href: '/charities', label: 'Charities', icon: Heart },
    { href: '/polls', label: 'Polls', icon: BadgeHelp },
    { href: '/campaigns', label: 'Local Petitions', icon: Target },
    { href: '/surveys', label: 'Surveys & Consultations', icon: ClipboardList },
    { href: '/guestbook', label: 'Guest Book', icon: BookOpen },
    { href: '/timewaisters', label: 'Time Waisters', icon: Gamepad2 },
];

const getInitials = (name: string | undefined) => {
  if (!name) return 'CH';
  const parts = name.trim().split(' ');
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + (parts[parts.length - 1][0] || '')).toUpperCase();
};

export default function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuth();
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { cartCount } = useCart();

  // DECLARE ALL STATE AND MEMOIZED LOGIC AT THE TOP TO PREVENT REFERENCE ERRORS
  const [isClient, setIsClient] = useState(false);
  const [currentTime, setCurrentTime] = useState('');
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState(true);
  const [isCommunityDialogOpen, setIsCommunityDialogOpen] = useState(false);
  const [communitySelection, setCommunitySelection] = useState<CommunitySelection | null>({
    id: null, country: null, state: null, region: null, community: null,
  });
  const [isSwitching, setIsSwitching] = useState(false);
  const [isLocationVerified, setIsLocationVerified] = useState(false);

  const userProfileRef = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return doc(firestore, 'users', user.uid);
  }, [user, firestore]);
  const { data: userProfile, isLoading: profileLoading } = useDoc(userProfileRef);

  const homeCommunityId = userProfile?.primaryHomeCommunityId || userProfile?.homeCommunityId || userProfile?.communityId;

  const [visitedSessionId, setVisitedSessionId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return sessionStorage.getItem('visitedCommunityId');
    }
    return null;
  });

  // Keep visited community ID instantly synchronized across all navigation events and routes
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncVisitedId = () => {
      // 1. Check URL query params (?community=xxx)
      const urlParams = new URLSearchParams(window.location.search);
      const urlComm = urlParams.get('community');
      if (urlComm) {
        if (homeCommunityId && urlComm === homeCommunityId) {
          sessionStorage.removeItem('visitedCommunityId');
          setVisitedSessionId(null);
        } else {
          sessionStorage.setItem('visitedCommunityId', urlComm);
          setVisitedSessionId(urlComm);
        }
        return;
      }

      // 2. Check URL pathname (/community/:id)
      if (pathname && pathname.startsWith('/community/')) {
        const parts = pathname.split('/');
        const commIdFromPath = parts[2];
        if (commIdFromPath && commIdFromPath !== homeCommunityId && !['join', 'create'].includes(commIdFromPath)) {
          sessionStorage.setItem('visitedCommunityId', commIdFromPath);
          setVisitedSessionId(commIdFromPath);
          return;
        }
      }

      // 3. Fallback to active session storage (never use localStorage so user isn't stuck across days)
      const stored = sessionStorage.getItem('visitedCommunityId');
      if (!pathname?.startsWith('/demo') && (stored === '9ayHMyZf4SRw2gof1AM9' || sessionStorage.getItem('isDemoMode') === 'true')) {
        clearVisitedCommunity();
        setVisitedSessionId(null);
        return;
      }

      if (stored && homeCommunityId && stored === homeCommunityId) {
        clearVisitedCommunity();
        setVisitedSessionId(null);
      } else {
        setVisitedSessionId(stored && stored !== homeCommunityId ? stored : null);
      }
    };

    syncVisitedId();

    window.addEventListener('storage', syncVisitedId);
    window.addEventListener('community-change', syncVisitedId);
    return () => {
      window.removeEventListener('storage', syncVisitedId);
      window.removeEventListener('community-change', syncVisitedId);
    };
  }, [pathname, homeCommunityId]);

  const visitedCommunityIdEffective = (visitedSessionId && visitedSessionId !== homeCommunityId) ? visitedSessionId : null;
  const isVisiting = Boolean(userProfile && homeCommunityId && visitedCommunityIdEffective);

  const visitedCommunityDataRef = useMemoFirebase(() => visitedCommunityIdEffective ? doc(firestore, 'communities', visitedCommunityIdEffective) : null, [visitedCommunityIdEffective, firestore]);
  const { data: visitedCommunityData } = useDoc(visitedCommunityDataRef);

  const homeCommunityDataRef = useMemoFirebase(() => homeCommunityId && firestore ? doc(firestore, 'communities', homeCommunityId) : null, [homeCommunityId, firestore]);
  const { data: homeCommunityData } = useDoc(homeCommunityDataRef);

  const homeCommunityName = homeCommunityData?.name || userProfile?.primaryHomeCommunityName || userProfile?.homeCommunityName || userProfile?.communityName || 'Home Community';
  const visitedCommunityName = visitedCommunityData?.name || (typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityName') : null) || 'Visiting Community';
  const effectiveCommunityName = isVisiting ? visitedCommunityName : homeCommunityName;

  useEffect(() => {
    if (typeof window !== 'undefined' && visitedCommunityData?.name && isVisiting) {
      sessionStorage.setItem('visitedCommunityName', visitedCommunityData.name);
    }
  }, [visitedCommunityData?.name, isVisiting]);

  useEffect(() => {
    if (user?.uid && visitedCommunityIdEffective) {
      recordCommunityVisitAction({
        userId: user.uid,
        communityId: visitedCommunityIdEffective,
      }).catch(() => {});
    }
  }, [user?.uid, visitedCommunityIdEffective]);
  
  const visitedCommunityHasNoLeader = useMemo(() => isVisiting && visitedCommunityData?.leaderCount === 0, [isVisiting, visitedCommunityData]);

  useEffect(() => {
    setIsClient(true);
    const updateCurrentTime = () => setCurrentTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    updateCurrentTime();
    const timer = setInterval(updateCurrentTime, 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!user || !firestore) {
      setLoadingNotifications(false);
      return;
    }
    const q = query(collection(firestore, "notifications"), where("recipientId", "==", user.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const rawData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Notification));
      const filtered = rawData.filter(n => {
        const targetApp = (n as any).targetApp;
        if (targetApp === 'admin') return false;
        const typeStr = (n.type as string) || '';
        const subjectStr = (n.subject || '').toLowerCase();
        if (typeStr === 'Task Assignment' || typeStr === 'Development Task') return false;
        if (subjectStr.includes('development task')) return false;

        const statusLower = (n.status || 'new').toLowerCase();
        return statusLower === 'new' || statusLower === 'unread';
      });
      setNotifications(filtered);
      setLoadingNotifications(false);
    });
    return () => unsubscribe();
  }, [user, firestore]);

  const handleLogout = useCallback(async () => {
    await performGlobalLogout(auth, firestore, user);
  }, [auth, firestore, user]);

  const handleAdminDashboardClick = useCallback(() => {
    const email = user?.email || userProfile?.email;
    if (!email) {
      toast({ title: "Error", description: "Could not retrieve email.", variant: "destructive" });
      return;
    }
    window.location.href = `https://admin.my-community-hub.co.uk/?email=${encodeURIComponent(email)}`;
  }, [user, toast, userProfile?.email]);
  
  const handleAdvertiserDashboardClick = useCallback(() => {
    router.push('/national/dashboard');
  }, [router]);
  
  const handleCourierDashboardClick = useCallback(() => {
    const email = user?.email || userProfile?.email;
    if (!email) {
      toast({ title: "Error", description: "Could not retrieve email.", variant: "destructive" });
      return;
    }
    window.location.href = `https://www.courier.my-community-hub.co.uk/?email=${encodeURIComponent(email)}`;
  }, [user, toast, userProfile?.email]);

  const handleCommunitySwitch = async () => {
    if (!communitySelection?.community || communitySelection.community === 'other' || !user) {
      toast({ title: 'No Community Selected', description: 'Please select a community to switch to.', variant: 'destructive' });
      return;
    }
    const targetCommId = communitySelection.community;
    if (homeCommunityId && targetCommId === homeCommunityId) {
      handleReturnHome();
      return;
    }
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('visitedCommunityId', targetCommId);
      localStorage.removeItem('visitedCommunityId');
      localStorage.removeItem('visitedCommunityName');
      window.dispatchEvent(new Event('community-change'));
    }
    recordCommunityVisitAction({ userId: user.uid, communityId: targetCommId }).catch(() => {});
    setIsCommunityDialogOpen(false);
    toast({ title: 'Visiting Community', description: `Opening hub for selected community.` });
    window.location.href = `/home?community=${targetCommId}`;
  };
  
  const handleReturnHome = async () => {
    clearVisitedCommunity();
    setVisitedSessionId(null);
    if (user) {
      setIsSwitching(true);
      await returnToHomeCommunityAction({ userId: user.uid }).catch(console.error);
      setIsSwitching(false);
    }
    toast({ title: 'Returned Home', description: `Returned to your locked Home Community hub.` });
    window.location.href = '/home';
  };

  
  const handleClaimLeadership = async () => {
    const vId = visitedCommunityIdEffective;
    if (!user || !vId) {
      toast({ title: "Error", description: "You must be logged in to claim a community.", variant: "destructive"});
      return;
    }
    setIsSwitching(true);
    const result = await runAddCommunityToLeadership({ userId: user.uid, communityId: vId });
    if (result.success) {
        toast({ title: "Congratulations!", description: "You are now the leader of this community." });
        window.location.reload();
    } else {
        toast({ title: "Error", description: result.error, variant: "destructive" });
    }
    setIsSwitching(false);
  };

  const businessesQuery = useMemoFirebase(() => {
    if (!userProfile?.communityId || !firestore) return null;
    return query(
      collection(firestore, "businesses"),
      where("primaryCommunityId", "==", userProfile.communityId),
      where("status", "in", ["Approved", "Subscribed"])
    );
  }, [firestore, userProfile?.communityId]);

  const { data: businesses } = useCollection<{id: string, businessCategory?: string}>(businessesQuery);

  const businessSubItems = useMemo(() => {
    if (!businesses || !Array.isArray(businesses)) return [];
    const uniqueCategories = [...new Set(businesses.map(b => b.businessCategory).filter(Boolean))];
    
    const categoryItems = uniqueCategories.sort().map(categoryValue => {
        const categoryLabel = (categoryValue || '').split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' & ');
        return {
            href: `/directory?category=${categoryValue}`,
            label: categoryLabel,
            icon: Briefcase,
        };
    });
    
    return [
      { href: '/directory', label: 'All Businesses', icon: Building2 },
      ...categoryItems
    ];
  }, [businesses]);

  const dashboards = useMemo(() => {
    const availableDashboards: { href?: string; onClick?: () => void; label: string; icon: React.ElementType }[] = [];
    if (!userProfile) return [];

    const accountType = userProfile.accountType || 'personal';
    const role = userProfile.role || 'personal';

    // Personal residents have NO backoffice dashboard links
    if (accountType === 'personal' && role === 'personal' && !userProfile.isStaff && !userProfile.permissions?.isStaff) {
      return [];
    }

    const isPlatformStaff = userProfile.isStaff === true ||
                            userProfile.permissions?.isStaff === true || 
                            userProfile.permissions?.isAdmin === true ||
                            userProfile.role === 'admin' || 
                            userProfile.role === 'owner' ||
                            userProfile.accountType === 'admin' ||
                            userProfile.accountType === 'owner';
    
    if (isPlatformStaff) {
      availableDashboards.push({ onClick: handleAdminDashboardClick, label: 'Admin', icon: LayoutDashboard });
    }

    const isLeaderRole = ['president', 'leader', 'vice-president'].includes(role) ||
                         (role !== 'personal' && ['president', 'leader'].includes(accountType)) ||
                         (userProfile.communityRoles && Object.values(userProfile.communityRoles).some((r: any) => ['president', 'leader', 'vice-president'].includes(r.role)));

    // Leaders only get leader dashboard (NOT business, regional, or advertiser)
    if (isLeaderRole || (isPlatformStaff && !['business', 'advertiser', 'national', 'regional'].includes(accountType))) {
      availableDashboards.push({ href: '/leader/dashboard', label: 'Leader', icon: Crown });
    }

    // Business gets only business dashboard (NO leader dashboard)
    if (accountType === 'business' || userProfile.permissions?.isBusinessOwner || userProfile.permissions?.isBusinessTeamMember) {
      availableDashboards.push({ href: '/business/dashboard', label: 'Business', icon: Briefcase });
    }
    
    if (accountType === 'enterprise' || userProfile.permissions?.isEnterpriseUser) {
      availableDashboards.push({ href: '/enterprise/dashboard', label: 'Enterprise', icon: Building });
    }

    // National Advertiser gets only advertiser dashboard (NO leader dashboard)
    if (accountType === 'advertiser' || accountType === 'national') {
      availableDashboards.push({ href: '/national/dashboard', label: 'Advertiser', icon: Star });
    }

    // Regional Authority gets only regional back-office dashboard (NO leader dashboard)
    if (accountType === 'regional' || userProfile.permissions?.isRegionalNetwork) {
      availableDashboards.push({ href: '/regional/dashboard', label: 'Regional Back-Office', icon: MapIcon });
    }

    if (role === 'reporter') {
      availableDashboards.push({ href: '/reporter/dashboard', label: 'Reporter', icon: Newspaper });
    }

    const isPoliceLiaison = (role === 'police-liaison-officer') || 
                            (userProfile.communityRoles && Object.values(userProfile.communityRoles).some((r: any) => r.role === 'police-liaison-officer'));
    if (isPoliceLiaison) {
        availableDashboards.push({ href: '/leader/dashboard', label: 'Police', icon: Shield });
    }

    if (userProfile.permissions?.isCourier || accountType === 'courier') {
        availableDashboards.push({ href: '/courier/dashboard', label: 'Courier', icon: Truck });
    }
    
    return Array.from(new Map(availableDashboards.map(item => [item.label, item])).values());
  }, [userProfile, handleAdminDashboardClick, handleAdvertiserDashboardClick]);

  const hasEmergencyAccess = useMemo(() => {
    if (!userProfile) return false;
    const isPlatformStaff = userProfile.isStaff === true ||
                            userProfile.permissions?.isStaff === true || 
                            userProfile.permissions?.isAdmin === true ||
                            userProfile.role === 'admin' || 
                            userProfile.role === 'owner' ||
                            userProfile.accountType === 'admin' ||
                            userProfile.accountType === 'owner';
    const isLeader = ['president', 'leader', 'vice-president'].includes(userProfile.role) ||
                     ['president', 'leader'].includes(userProfile.accountType) ||
                     (userProfile.communityRoles && Object.values(userProfile.communityRoles).some((r: any) => ['president', 'leader', 'vice-president'].includes(r.role)));
    const hasEmergencyPermission = userProfile.permissions?.viewEmergency || 
                                   userProfile.permissions?.emergencyCanViewPlan || 
                                   userProfile.permissions?.isCommunityCreator ||
                                   (userProfile.communityRoles && Object.values(userProfile.communityRoles).some((r: any) => r.permissions?.viewEmergency || r.permissions?.emergencyCanViewPlan));
    return Boolean(isPlatformStaff || isLeader || hasEmergencyPermission);
  }, [userProfile]);

  const handleQuickGrabBag = useCallback(() => {
    trigger1ClickGrabBag({
      communityId: visitedCommunityIdEffective || homeCommunityId,
      userProfile,
      firestore,
      toast
    });
  }, [visitedCommunityIdEffective, homeCommunityId, userProfile, firestore, toast]);

  const renderAuthControls = () => {
    if (!isClient || isUserLoading || profileLoading) {
        return (
            <div className="flex items-center gap-2">
                <Skeleton className="h-8 w-8 rounded-full" />
                <Skeleton className="h-8 w-8 rounded-full" />
                <Skeleton className="h-8 w-16" />
            </div>
        );
    }
    if (user) {
        const CurrentAccountIcon = userProfile?.role ? accountTypeIcons[userProfile.role as keyof typeof accountTypeIcons] || UserIcon : UserIcon;
        return (
            <>
              <Link href="/search">
                <Button variant="ghost" size="icon" className="relative h-8 w-8 rounded-full hover:bg-muted" title="Search Ecosystem">
                  <Search className="h-5 w-5 text-foreground" />
                  <span className="sr-only">Search</span>
                </Button>
              </Link>
              <NotificationBell />
              
              <Sheet>
                  <SheetTrigger asChild>
                      <Button variant="ghost" size="icon" className="relative h-8 w-8 rounded-full">
                          <ShoppingCart className="h-5 w-5" />
                          {cartCount > 0 && <Badge variant="destructive" className="absolute -top-1 -right-1 h-4 w-4 justify-center p-0 text-xs">{cartCount}</Badge>}
                          <span className="sr-only">Open basket</span>
                      </Button>
                  </SheetTrigger>
                  <Cart />
              </Sheet>

              <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                  <Button
                      variant="ghost"
                      className="relative h-8 w-8 rounded-full"
                  >
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={userProfile?.avatar} alt={userProfile?.name || "Avatar"} />
                        <AvatarFallback>{userProfile ? getInitials(userProfile.name) : '...'}</AvatarFallback>
                      </Avatar>
                  </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-56" align="end" forceMount>
                      <DropdownMenuLabel className="font-normal">
                          <div className="flex flex-col space-y-1">
                            <p className="text-sm font-medium leading-none">{userProfile?.name}</p>
                            <p className="text-xs leading-none text-muted-foreground">{user?.email}</p>
                            {(userProfile?.accountType === 'national' || userProfile?.accountType === 'advertiser') && (
                              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1 pt-1">
                                <Star className="h-3 w-3 fill-current" /> National Advertiser
                              </span>
                            )}
                          </div>
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <Sheet>
                        <SheetTrigger asChild>
                            <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                                <ShoppingCart className="mr-2 h-4 w-4" />
                                <span>My Basket</span>
                                {cartCount > 0 && <Badge variant="secondary" className="ml-auto">{cartCount}</Badge>}
                            </DropdownMenuItem>
                        </SheetTrigger>
                        <Cart />
                      </Sheet>
                       <DropdownMenuItem asChild>
                          <Link href="/orders">
                              <ShoppingCart className="mr-2 h-4 w-4" />
                              <span>My Orders</span>
                          </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                          <Link href="/chat">
                              <MessagesSquare className="mr-2 h-4 w-4" />
                              <span>{canAccessChat(userProfile) ? 'Messages & Chat' : 'My Inquiries'}</span>
                          </Link>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                     {dashboards.length > 0 && (
                          <DropdownMenuGroup>
                          <DropdownMenuLabel>Dashboards</DropdownMenuLabel>
                          {dashboards.map((dash) => (
                                <DropdownMenuItem key={dash.label} onClick={dash.onClick || (() => router.push(dash.href!))}>
                                    <dash.icon className="mr-2 h-4 w-4" />{dash.label} Dashboard
                                </DropdownMenuItem>
                            ))}
                          </DropdownMenuGroup>
                      )}
                      {/* 1-CLICK EMERGENCY GRAB-BAG (LEADERS & RESILIENCE OFFICERS ONLY) */}
                      {hasEmergencyAccess && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuGroup>
                            <DropdownMenuLabel className="text-[11px] font-black text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center justify-between">
                              <span>Civil Resilience</span>
                              <span className="text-[9px] bg-amber-500/20 text-amber-700 dark:text-amber-300 font-mono px-1 py-0.2 rounded font-normal">ISO 22301</span>
                            </DropdownMenuLabel>
                            <DropdownMenuItem
                              className="font-bold text-amber-800 dark:text-amber-200 bg-amber-500/10 hover:bg-amber-500/20 dark:hover:bg-amber-500/30 cursor-pointer flex items-center justify-between py-2"
                              onClick={handleQuickGrabBag}
                              title="Generate 2-page A4 physical emergency action runbook with keyholder contacts and offline contingency data"
                            >
                              <div className="flex items-center gap-2">
                                <FileDown className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                                <span className="text-xs">1-Click Grab-Bag Dossier</span>
                              </div>
                              <span className="text-[10px] bg-amber-200 dark:bg-amber-900/80 text-amber-950 dark:text-amber-100 font-mono px-1.5 py-0.5 rounded font-black border border-amber-400/40">PDF</span>
                            </DropdownMenuItem>
                          </DropdownMenuGroup>
                        </>
                      )}
                      <DropdownMenuSeparator />
                      {/* VIEW DEMO COMMUNITY SANDBOX (STRICT OWNER ONLY) */}
                      {(userProfile?.accountType === 'owner' || userProfile?.role === 'owner' || userProfile?.email === 'allan_jamieson@outlook.com' || user?.email === 'allan_jamieson@outlook.com') && (
                        <DropdownMenuItem
                          className="font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 cursor-pointer"
                          onClick={() => {
                            if (typeof window !== 'undefined') {
                              sessionStorage.setItem('visitedCommunityId', '9ayHMyZf4SRw2gof1AM9');
                              sessionStorage.setItem('sandboxPersona', 'leader');
                              sessionStorage.setItem('isDemoMode', 'true');
                            }
                            router.push('/demo/home');
                          }}
                        >
                          <Sparkles className="mr-2 h-4 w-4 text-emerald-500" />
                          <span>View Demo Community (Sandbox)</span>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem asChild>
                          <Link href="/home">
                              <HomeIcon className="mr-2 h-4 w-4" />
                              Public Home
                          </Link>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild><Link href={user ? `/profile/${user.uid}` : '#'}>
                          <UserIcon className="mr-2 h-4 w-4" />
                          <span>My Public Profile</span>
                      </Link></DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link
                          href="/favourites"
                          className="my-0.5 py-1.5 font-semibold text-rose-800 dark:text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 focus:bg-rose-500/20 border border-rose-500/25 rounded-md cursor-pointer flex items-center justify-between"
                        >
                          <div className="flex items-center gap-2">
                            <Heart className="h-4 w-4 text-rose-500 fill-rose-500 shrink-0" />
                            <span className="text-xs">Favourite Communities</span>
                          </div>
                          <span className="text-[10px] bg-rose-600 text-white px-1.5 py-0.5 rounded-full font-bold">
                            {Math.min(8, Array.isArray(userProfile?.favouriteCommunities) ? userProfile.favouriteCommunities.length : 0)}/8
                          </span>
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild><Link href="/settings"><SettingsIcon className="mr-2 h-4 w-4" /><span>Settings</span></Link></DropdownMenuItem>
                      <DropdownMenuItem asChild><Link href="/report-issue"><ShieldAlert className="mr-2 h-4 w-4" /><span>Report an Issue</span></Link></DropdownMenuItem>
                      <Dialog open={isCommunityDialogOpen} onOpenChange={setIsCommunityDialogOpen}>
                          <DialogTrigger asChild>
                              <DropdownMenuItem
                                onSelect={(e) => e.preventDefault()}
                                className="my-1 py-2 font-semibold text-teal-800 dark:text-teal-200 bg-gradient-to-r from-teal-500/15 to-sky-500/15 hover:from-teal-500/25 hover:to-sky-500/25 focus:from-teal-500/25 focus:to-sky-500/25 border border-teal-500/30 rounded-md cursor-pointer flex items-center justify-between"
                              >
                                <div className="flex items-center gap-2">
                                  <Compass className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
                                  <span className="text-xs">Visit Another Community</span>
                                </div>
                                <span className="text-[10px] bg-teal-600 text-white px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
                                  Explore
                                </span>
                              </DropdownMenuItem>
                          </DialogTrigger>
                          <DialogContent className="sm:max-w-lg grid grid-rows-[auto,minmax(0,1fr),auto] p-0 max-h-[90vh] overflow-hidden border-0 shadow-2xl">
                              <DialogHeader className="bg-gradient-to-r from-slate-900 via-teal-800 to-sky-700 text-white p-6 space-y-2 text-left">
                                  <div className="flex items-center gap-3">
                                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 border border-white/25 shadow-inner shrink-0">
                                      <Compass className="h-6 w-6 text-teal-200" />
                                    </div>
                                    <div className="space-y-0.5">
                                      <Badge className="bg-white/20 hover:bg-white/20 text-white border-white/30 text-[10px] font-bold uppercase tracking-wider">
                                        Community Explorer
                                      </Badge>
                                      <DialogTitle className="text-xl font-black tracking-tight text-white">
                                        Visit Another Community
                                      </DialogTitle>
                                    </div>
                                  </div>
                                  <DialogDescription className="text-sky-100/90 text-xs leading-relaxed pt-1">
                                    Browse live news, weather, roadworks, events &amp; local shops in another registered hub. Your home community ({homeCommunityName}) stays safely saved.
                                  </DialogDescription>
                              </DialogHeader>
                              <ScrollArea className="h-auto">
                                  <div className="p-6 space-y-4">
                                      {isVisiting ? (
                                        <div className="rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 p-3 flex items-center justify-between gap-2 text-xs">
                                          <div className="flex items-center gap-2 min-w-0 text-amber-900 dark:text-amber-200">
                                            <MapPin className="h-4 w-4 text-amber-600 shrink-0" />
                                            <span className="truncate">
                                              Currently visiting <strong>{visitedCommunityName}</strong>
                                            </span>
                                          </div>
                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => {
                                              setIsCommunityDialogOpen(false);
                                              handleReturnHome();
                                            }}
                                            disabled={isSwitching}
                                            className="h-7 text-[11px] font-bold border-amber-400 bg-amber-100 hover:bg-amber-200 text-amber-950 dark:bg-amber-900/60 dark:text-amber-100 shrink-0 gap-1"
                                          >
                                            <HomeIcon className="h-3 w-3" />
                                            Return Home
                                          </Button>
                                        </div>
                                      ) : (
                                        <div className="rounded-xl border border-sky-200/80 dark:border-sky-800/60 bg-sky-50/60 dark:bg-sky-950/20 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                                          <span className="text-sky-900 dark:text-sky-200">
                                            Prefer to browse visually on a map?
                                          </span>
                                          <Link
                                            href="/communities"
                                            onClick={() => setIsCommunityDialogOpen(false)}
                                            className="font-bold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1 shrink-0"
                                          >
                                            <MapIcon className="h-3.5 w-3.5" />
                                            Open Map
                                          </Link>
                                        </div>
                                      )}

                                      <div className="rounded-xl border border-teal-200/70 dark:border-teal-800/50 bg-gradient-to-b from-teal-50/40 to-transparent dark:from-teal-950/20 p-4">
                                        <CommunitySelector selection={communitySelection} onSelectionChange={setCommunitySelection} isLocationVerified={isLocationVerified} onVerificationChange={setIsLocationVerified} allowCreation={false} />
                                      </div>
                                  </div>
                              </ScrollArea>
                              <DialogFooter className="px-6 py-4 border-t bg-muted/30 flex-row justify-end gap-2">
                                  <DialogClose asChild>
                                    <Button variant="outline">Cancel</Button>
                                  </DialogClose>
                                  <Button
                                    onClick={handleCommunitySwitch}
                                    disabled={isSwitching || !communitySelection?.community || communitySelection.community === 'other'}
                                    className="bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-700 hover:to-sky-700 text-white font-bold shadow-sm gap-1.5"
                                  >
                                      {isSwitching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Compass className="h-4 w-4" />}
                                      Visit Community
                                  </Button>
                              </DialogFooter>
                          </DialogContent>
                      </Dialog>
                      {userProfile?.settings?.hasBroadcastAccess && (
                          <DropdownMenuItem asChild><Link href="/broadcast"><Siren className="mr-2 h-4 w-4 text-destructive" /><span>Broadcast System</span></Link></DropdownMenuItem>
                      )}
                      <DropdownMenuItem disabled className="opacity-80">
                          <CurrentAccountIcon className="mr-2 h-4 w-4" /><span className='capitalize'>{userProfile?.accountType === 'national' || userProfile?.accountType === 'advertiser' ? 'National Advertiser' : (userProfile?.role || 'Personal')}</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <TooltipProvider>
                      <Tooltip>
                          <TooltipTrigger asChild>
                          <div className={cn(isVisiting && "cursor-not-allowed")}>
                              <DropdownMenuItem onClick={handleLogout} disabled={isVisiting}>
                              <LogOut className="mr-2 h-4 w-4" />Log out
                              </DropdownMenuItem>
                          </div>
                          </TooltipTrigger>
                          {isVisiting && <TooltipContent><p>Return to your home community before logging out.</p></TooltipContent>}
                      </Tooltip>
                      </TooltipProvider>
                  </DropdownMenuContent>
              </DropdownMenu>
            </>
        );
    }
    return <Button asChild><Link href="/">Sign In</Link></Button>;
  };
  const isPublicLoginPreview = isClient && pathname === '/about' && (
    (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('source') === 'login') || 
    (!user && !isUserLoading)
  );
  if (isPublicLoginPreview) {
    return (
      <header className="sticky top-0 z-40 w-full border-b bg-card/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5 transition-opacity hover:opacity-90">
            <Logo className="h-7 w-7 text-primary" />
            <span className="font-bold text-lg font-headline tracking-tight text-foreground">
              Community Hub
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Button asChild variant="ghost" size="sm" className="gap-1.5 text-xs font-semibold">
              <Link href="/">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Sign In
              </Link>
            </Button>
            <Button asChild size="sm" className="gap-1.5 text-xs font-semibold shadow-sm">
              <Link href="/signup/account-type">
                <UserPlus className="h-3.5 w-3.5" />
                Create Account
              </Link>
            </Button>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className={cn("sticky top-0 z-30 flex h-auto min-h-16 flex-col justify-center border-b bg-card")}>
       {isClient && isVisiting && (
        <div className="bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-200 px-3 py-1.5 sm:p-2 text-xs sm:text-sm flex items-center justify-between sm:justify-center gap-2 sm:gap-4 w-full overflow-hidden">
          <p className="truncate min-w-0 flex-1 sm:flex-initial">
            <span className="hidden sm:inline">You are currently visiting the </span>
            <span className="sm:hidden">Visiting </span>
            <strong>{visitedCommunityName}</strong>
            <span className="hidden sm:inline"> hub.</span>
          </p>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isVisiting && visitedCommunityData?.leaderCount === 0 ? (
              <Dialog>
                <DialogTrigger asChild>
                  <Button
                    size="sm"
                    className="bg-primary hover:bg-primary/90 text-primary-foreground px-2.5 sm:px-3 h-8"
                    title="Become the Leader"
                    aria-label="Become the Leader"
                  >
                    <Crown className="h-4 w-4 sm:mr-2 shrink-0" />
                    <span className="hidden sm:inline">Become the Leader</span>
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Confirm Leadership of {visitedCommunityData?.name}</DialogTitle></DialogHeader>
                  <div className="py-4"><p className="text-sm text-muted-foreground">As a leader, you will earn a <strong>70% revenue share</strong> from subscriptions in this community.</p></div>
                  <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button onClick={handleClaimLeadership} disabled={isSwitching}>{isSwitching && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Confirm & Become Leader</Button></DialogFooter>
                </DialogContent>
              </Dialog>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              className="border-amber-300 dark:border-amber-700 bg-amber-200 dark:bg-amber-800/50 hover:bg-amber-300 dark:hover:bg-amber-800 px-2.5 sm:px-3 h-8"
              onClick={handleReturnHome}
              disabled={isSwitching}
              title="Return to Home"
              aria-label="Return to Home"
            >
              {isSwitching ? <Loader2 className="h-4 w-4 sm:mr-2 animate-spin shrink-0" /> : <HomeIcon className="h-4 w-4 sm:mr-2 shrink-0" />}
              <span className="hidden sm:inline">Return to Home</span>
            </Button>
          </div>
        </div>
      )}
      <div className="flex w-full items-center gap-2 md:gap-3 px-4 sm:px-6 py-2">
        {isClient && <MobileNav menuItems={[...mainNavItems.filter(item => item.href !== '/chat' || canAccessChat(userProfile)), { href: '#', label: 'Discover', icon: MapIcon, subItems: discoverSubItems }, { href: '#', label: 'Engage', icon: UsersIcon, subItems: engageSubItems }] as any} />}
        
        {/* Brand + Community Name: stacked under logo on tablet (md–lg) to give nav menu more space */}
        <div className="flex items-center gap-2 shrink-0 mr-1 md:flex-col md:items-start md:gap-0.5 xl:flex-row xl:items-center xl:gap-3">
          <Link href="/home" className="flex items-center gap-2 font-bold text-lg shrink-0">
              <Logo className="w-8 h-8 md:w-7 md:h-7 xl:w-8 xl:h-8" />
              <div className="flex items-baseline gap-2">
                <span className="text-primary hidden sm:inline-block leading-tight md:text-base xl:text-lg">Community Hub</span>
                {isClient && <p className="text-xs font-mono text-muted-foreground hidden xl:inline-block">{currentTime}</p>}
              </div>
          </Link>

          {/* Top Community Indicator: Visitor Badge when visiting, Name only (no visitor badge) when on home community */}
          {isClient && (
            <div className="flex items-center shrink-0 md:pl-9 xl:pl-0">
              {isVisiting ? (
                <div 
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 md:px-2 md:py-0.5 xl:px-2.5 xl:py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs md:text-[11px] xl:text-xs font-bold shadow-xs hover:bg-amber-500/25 transition-all cursor-pointer"
                  onClick={() => setIsCommunityDialogOpen(true)}
                  title={`You are currently visiting ${visitedCommunityName}. Click to change or return home.`}
                >
                  <Badge className="bg-amber-500 hover:bg-amber-600 text-white border-0 text-[10px] font-extrabold uppercase px-1.5 py-0 tracking-wider">
                    Visitor
                  </Badge>
                  <Compass className="h-3.5 w-3.5 md:h-3 md:w-3 xl:h-3.5 xl:w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="font-bold truncate max-w-[110px] sm:max-w-[160px] md:max-w-[155px] xl:max-w-[210px]">
                    {visitedCommunityName}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleReturnHome();
                    }}
                    className="ml-0.5 p-0.5 rounded-full hover:bg-amber-500/30 text-amber-900 dark:text-amber-100 transition-colors"
                    title="Return to your registered home community"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                homeCommunityId && (
                  <div 
                    className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 md:px-2 md:py-0.5 xl:px-2.5 xl:py-1 rounded-full bg-muted/60 hover:bg-muted border border-border/70 text-xs md:text-[11px] xl:text-xs font-medium text-foreground transition-all cursor-pointer"
                    onClick={() => setIsCommunityDialogOpen(true)}
                    title={`Your registered community: ${homeCommunityName}. Click to switch.`}
                  >
                    <MapPin className="h-3.5 w-3.5 md:h-3 md:w-3 xl:h-3.5 xl:w-3.5 text-primary shrink-0" />
                    <span className="font-semibold truncate max-w-[120px] md:max-w-[155px] xl:max-w-[180px]">
                      {homeCommunityName}
                    </span>
                  </div>
                )
              )}
            </div>
          )}
        </div>
        
        <div className="flex w-full items-center">
            <nav className="hidden w-full flex-1 md:flex">
                {isClient ? (
                    <ScrollArea className="w-full">
                        <div className="flex items-center justify-center gap-1 flex-wrap py-2">
                            {mainNavItems.filter(item => item.href !== '/chat' || canAccessChat(userProfile)).map((item) => (
                                <Button
                                    key={item.href}
                                    variant="ghost"
                                    asChild
                                    size="sm"
                                    className={cn(
                                        'justify-start text-xs',
                                        pathname === item.href &&
                                        'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground'
                                    )}
                                >
                                    <Link href={item.href}>
                                        <item.icon className="mr-2 h-4 w-4" />
                                        {item.label}
                                    </Link>
                                </Button>
                            ))}
                            {discoverSubItems.length > 0 && (
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="sm" className="justify-start text-xs">
                                            <MapIcon className="mr-2 h-4 w-4" /> Discover <ChevronDown className="ml-1 h-4 w-4" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="start">
                                        {discoverSubItems.map(subItem => {
                                            if (subItem.label === 'Businesses') {
                                                return (
                                                    <DropdownMenuSub key={subItem.href}>
                                                        <DropdownMenuSubTrigger>
                                                            <Briefcase className="mr-2 h-4 w-4" />
                                                            <span>{subItem.label}</span>
                                                        </DropdownMenuSubTrigger>
                                                        <DropdownMenuPortal>
                                                            <DropdownMenuSubContent>
                                                            {businessSubItems.map(bizItem => {
                                                                const Icon = bizItem.icon;
                                                                return (
                                                                    <DropdownMenuItem key={bizItem.href} asChild>
                                                                        <Link href={bizItem.href}>
                                                                            <Icon className="mr-2 h-4 w-4" />
                                                                            {bizItem.label}
                                                                        </Link>
                                                                    </DropdownMenuItem>
                                                                )
                                                            })}
                                                            </DropdownMenuSubContent>
                                                        </DropdownMenuPortal>
                                                    </DropdownMenuSub>
                                                )
                                            }
                                            const Icon = subItem.icon;
                                            return (
                                                <DropdownMenuItem key={subItem.href} asChild>
                                                    <Link href={subItem.href} className={(subItem as any).isEmergency ? "text-red-600 dark:text-red-400 font-bold hover:text-red-700" : ""}>
    <Icon className={`mr-2 h-4 w-4 ${(subItem as any).isEmergency ? "text-red-600 dark:text-red-400" : ""}`} />
    {subItem.label}
  </Link>
                                                </DropdownMenuItem>
                                            );
                                        })}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            )}
                            {engageSubItems.length > 0 && (
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="sm" className="justify-start text-xs">
                                            <UsersIcon className="mr-2 h-4 w-4" /> Engage <ChevronDown className="ml-1 h-4 w-4" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent>
                                        {engageSubItems.map(subItem => {
                                            const Icon = subItem.icon;
                                            return (
                                                <DropdownMenuItem key={subItem.href} asChild>
                                                    <Link href={subItem.href}><Icon className="mr-2 h-4 w-4" /> {subItem.label}</Link>
                                                </DropdownMenuItem>
                                            )
                                        })}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            )}
                        </div>
                    </ScrollArea>
                ) : (
                    <div className="flex w-full items-center justify-center gap-2">
                        <Skeleton className="h-8 w-24 rounded-md" />
                        <Skeleton className="h-8 w-24 rounded-md" />
                        <Skeleton className="h-8 w-24 rounded-md" />
                        <Skeleton className="h-8 w-24 rounded-md" />
                    </div>
                )}
            </nav>

            <div className="ml-auto flex items-center gap-2 shrink-0">
                {renderAuthControls()}
            </div>
          </div>
       </div>
    </header>
  );
}