'use client';

import * as React from "react";
import {
    MoreHorizontal,
    UserPlus,
    Loader2,
    ChevronDown,
    AlertTriangle,
    FileText,
    Building2,
    PlusCircle,
    UserSearch,
    Banknote,
    HelpCircle,
    Trash2,
    Pencil,
    Briefcase,
    Users,
} from "lucide-react"
import { useRouter } from "next/navigation";
import { collection, query, where } from "firebase/firestore";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Link from "next/link";
import Image from "next/image";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from "@/firebase";
import { doc } from 'firebase/firestore';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog";
import {
  ScrollArea } from "@/components/ui/scroll-area";
import { LegalDocumentDisplay } from "@/components/legal-document-display";
import { addDays, isAfter } from "date-fns";
import {
  deleteJobVacancyAction,
  deleteJobSeekerProfileAction,
  getJobsAction,
  getJobSeekersAction,
  getJobsForCommunitiesAction,
  getJobSeekersForCommunitiesAction,
} from "@/lib/actions/jobActions";
import { useToast } from "@/hooks/use-toast";
import { useCommunityNetwork } from "@/hooks/use-community-network";
import { CommunityNetworkScopeBar, NetworkOriginBadge, CollectiveCommunityFilterBar } from "@/components/community-network-banner";


type Job = {
  id: string;
  title: string;
  company: string;
  companyLogo?: string | null;
  shortDescription: string;
  ownerId: string;
  salary?: string;
  communityId?: string;
  createdAt?: any;
  expiresAt?: any;
};

type Seeker = {
  id: string;
  name: string;
  summary: string;
  ownerId: string;
  communityId?: string;
  createdAt?: any;
  expiresAt?: any;
};


export default function JobsPage() {
  const { user, isUserLoading } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const userProfileRef = useMemoFirebase(() => {
    if (!user || !db) return null;
    return doc(db, 'users', user.uid);
  }, [user, db]);
  const { data: userProfile, isLoading: profileLoading } = useDoc(userProfileRef);

  const isDemo = typeof window !== 'undefined' && (
    window.location.pathname.startsWith('/demo') ||
    sessionStorage.getItem('visitedCommunityId') === '9ayHMyZf4SRw2gof1AM9' ||
    sessionStorage.getItem('visitedCommunityId') === 'c_showhome' ||
    sessionStorage.getItem('isDemoMode') === 'true'
  );
  const demoPrefix = isDemo ? '/demo' : '';

  const communityId = (typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityId') : null) || userProfile?.primaryHomeCommunityId || userProfile?.homeCommunityId || userProfile?.communityId || (isDemo ? '9ayHMyZf4SRw2gof1AM9' : null);
  const { isCollectiveView, effectiveCommunityIds, memberCommunities, getCommunityLocatedLabel, networkName } = useCommunityNetwork(communityId);
  const [selectedCommunityIds, setSelectedCommunityIds] = React.useState<string[]>([]);

  React.useEffect(() => {
    setSelectedCommunityIds([]);
  }, [networkName, isCollectiveView]);

  const [isDeleting, setIsDeleting] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState<string>('vacancies');
  const [serverJobs, setServerJobs] = React.useState<Job[]>([]);
  const [serverSeekers, setServerSeekers] = React.useState<Seeker[]>([]);
  const [isServerLoading, setIsServerLoading] = React.useState(false);
  const [deletedJobIds, setDeletedJobIds] = React.useState<Set<string>>(() => new Set());
  const [deletedSeekerIds, setDeletedSeekerIds] = React.useState<Set<string>>(() => new Set());

  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'seekers') {
        setActiveTab('seekers');
      }
    }
  }, []);

  // Data queries (supports both single community and collective network view)
  const jobsQuery = useMemoFirebase(() => {
      if (isDemo || !db || !communityId || effectiveCommunityIds.length === 0) return null;
      if (isCollectiveView && effectiveCommunityIds.length > 1) {
        return query(collection(db, "jobs"), where("communityId", "in", effectiveCommunityIds));
      }
      return query(collection(db, "jobs"), where("communityId", "==", communityId));
  }, [db, communityId, isDemo, isCollectiveView, effectiveCommunityIds]);
  
  const seekersQuery = useMemoFirebase(() => {
      if (isDemo || !db || !communityId || effectiveCommunityIds.length === 0) return null;
      if (isCollectiveView && effectiveCommunityIds.length > 1) {
        return query(collection(db, "jobSeekers"), where("communityId", "in", effectiveCommunityIds));
      }
      return query(collection(db, "jobSeekers"), where("communityId", "==", communityId));
  }, [db, communityId, isDemo, isCollectiveView, effectiveCommunityIds]);

  const { data: rawJobs, isLoading: jobsLoading } = useCollection<Job>(jobsQuery);
  const { data: rawSeekers, isLoading: seekersLoading } = useCollection<Seeker>(seekersQuery);

  const effectiveIdsKey = React.useMemo(
    () => [...effectiveCommunityIds].filter(Boolean).sort().join(','),
    [effectiveCommunityIds]
  );

  React.useEffect(() => {
    if (isDemo) return;
    const cleanIds = effectiveIdsKey ? effectiveIdsKey.split(',').filter(Boolean) : [];
    if (cleanIds.length === 0) {
      setServerJobs([]);
      setServerSeekers([]);
      return;
    }

    let cancelled = false;
    setIsServerLoading(true);
    Promise.all([
      getJobsForCommunitiesAction(cleanIds),
      getJobSeekersForCommunitiesAction(cleanIds),
    ])
      .then(([jobsRes, seekersRes]) => {
        if (cancelled) return;
        if (jobsRes.success && Array.isArray(jobsRes.data)) {
          setServerJobs(jobsRes.data as Job[]);
        }
        if (seekersRes.success && Array.isArray(seekersRes.data)) {
          setServerSeekers(seekersRes.data as Seeker[]);
        }
      })
      .catch((err) => {
        console.warn('Could not fetch server jobs/seekers:', err);
      })
      .finally(() => {
        if (!cancelled) setIsServerLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isDemo, effectiveIdsKey]);

  const [demoJobs, setDemoJobs] = React.useState<Job[]>([]);
  const [demoSeekers, setDemoSeekers] = React.useState<Seeker[]>([]);
  const [isDemoLoading, setIsDemoLoading] = React.useState(false);

  const loadDemoData = React.useCallback(async () => {
    if (!communityId) return;
    setIsDemoLoading(true);
    try {
      const [jobsRes, seekersRes] = await Promise.all([
        getJobsAction(communityId),
        getJobSeekersAction(communityId),
      ]);
      const sJobs = jobsRes.success && jobsRes.data ? jobsRes.data : [];
      const sSeekers = seekersRes.success && seekersRes.data ? seekersRes.data : [];

      const localJobsKey = `demo_jobs_${communityId}`;
      const localSeekersKey = `demo_job_seekers_${communityId}`;
      const localJobs: Job[] = typeof window !== 'undefined' ? JSON.parse(sessionStorage.getItem(localJobsKey) || '[]') : [];
      const localSeekers: Seeker[] = typeof window !== 'undefined' ? JSON.parse(sessionStorage.getItem(localSeekersKey) || '[]') : [];

      setDemoJobs([...localJobs, ...sJobs.filter(s => !localJobs.some(l => l.id === s.id))] as any);
      setDemoSeekers([...localSeekers, ...sSeekers.filter(s => !localSeekers.some(l => l.id === s.id))] as any);
    } catch (e) {
      console.error(e);
    } finally {
      setIsDemoLoading(false);
    }
  }, [communityId]);

  React.useEffect(() => {
    if (isDemo && communityId) {
      loadDemoData();
    }
  }, [isDemo, communityId, loadDemoData]);

  React.useEffect(() => {
    const handleUpdate = () => {
      if (isDemo && communityId) {
        loadDemoData();
      }
    };
    window.addEventListener('demo_jobs_updated', handleUpdate);
    return () => window.removeEventListener('demo_jobs_updated', handleUpdate);
  }, [isDemo, communityId, loadDemoData]);

  const filterExpired = React.useCallback((item: any) => {
    const now = new Date();
    const createdDate = item.createdAt?.toDate ? item.createdAt.toDate() : new Date(item.createdAt || now);
    const expiryDate = item.expiresAt?.toDate ? item.expiresAt.toDate() : addDays(createdDate, 28);
    return isAfter(expiryDate, now);
  }, []);

  const mergedLiveJobs = React.useMemo(() => {
    const byId = new Map<string, Job>();
    for (const j of serverJobs || []) {
      if (!deletedJobIds.has(j.id)) byId.set(j.id, j);
    }
    for (const j of rawJobs || []) {
      if (!deletedJobIds.has(j.id)) byId.set(j.id, j);
    }
    return Array.from(byId.values());
  }, [serverJobs, rawJobs, deletedJobIds]);

  const mergedLiveSeekers = React.useMemo(() => {
    const byId = new Map<string, Seeker>();
    for (const s of serverSeekers || []) {
      if (!deletedSeekerIds.has(s.id)) byId.set(s.id, s);
    }
    for (const s of rawSeekers || []) {
      if (!deletedSeekerIds.has(s.id)) byId.set(s.id, s);
    }
    return Array.from(byId.values());
  }, [serverSeekers, rawSeekers, deletedSeekerIds]);

  const activeRawJobs = isDemo ? demoJobs : mergedLiveJobs;
  const activeRawSeekers = isDemo ? demoSeekers : mergedLiveSeekers;

  const allUnfilteredJobs = React.useMemo(() => activeRawJobs?.filter(filterExpired) || [], [activeRawJobs, filterExpired]);
  const allUnfilteredSeekers = React.useMemo(() => activeRawSeekers?.filter(filterExpired) || [], [activeRawSeekers, filterExpired]);

  const communityItemCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    const source = activeTab === 'seekers' ? allUnfilteredSeekers : allUnfilteredJobs;
    for (const item of source) {
      if (item.communityId) {
        counts[item.communityId] = (counts[item.communityId] || 0) + 1;
      }
    }
    return counts;
  }, [activeTab, allUnfilteredJobs, allUnfilteredSeekers]);

  const jobs = React.useMemo(() => {
    if (!isCollectiveView || selectedCommunityIds.length === 0) return allUnfilteredJobs;
    return allUnfilteredJobs.filter((j) => j.communityId && selectedCommunityIds.includes(j.communityId));
  }, [allUnfilteredJobs, isCollectiveView, selectedCommunityIds]);

  const seekers = React.useMemo(() => {
    if (!isCollectiveView || selectedCommunityIds.length === 0) return allUnfilteredSeekers;
    return allUnfilteredSeekers.filter((s) => s.communityId && selectedCommunityIds.includes(s.communityId));
  }, [allUnfilteredSeekers, isCollectiveView, selectedCommunityIds]);

  const handleDeleteJob = async (id: string) => {
    setIsDeleting(id);
    if (isDemo && communityId) {
      const localJobsKey = `demo_jobs_${communityId}`;
      const localJobs: Job[] = typeof window !== 'undefined' ? JSON.parse(sessionStorage.getItem(localJobsKey) || '[]') : [];
      const updated = localJobs.filter(j => j.id !== id);
      sessionStorage.setItem(localJobsKey, JSON.stringify(updated));
      setDemoJobs(prev => prev.filter(j => j.id !== id));
    }
    const result = await deleteJobVacancyAction(id, communityId || undefined);
    if (result.success) {
        setDeletedJobIds((prev) => new Set(prev).add(id));
        setServerJobs((prev) => prev.filter((j) => j.id !== id));
        toast({ title: "Vacancy Removed" });
    } else {
        toast({ title: "Error", description: result.error, variant: "destructive" });
    }
    setIsDeleting(null);
  };

  const handleDeleteSeeker = async (id: string) => {
    setIsDeleting(id);
    if (isDemo && communityId) {
      const localSeekersKey = `demo_job_seekers_${communityId}`;
      const localSeekers: Seeker[] = typeof window !== 'undefined' ? JSON.parse(sessionStorage.getItem(localSeekersKey) || '[]') : [];
      const updated = localSeekers.filter(s => s.id !== id);
      sessionStorage.setItem(localSeekersKey, JSON.stringify(updated));
      setDemoSeekers(prev => prev.filter(s => s.id !== id));
    }
    const result = await deleteJobSeekerProfileAction(id, communityId || undefined);
    if (result.success) {
        setDeletedSeekerIds((prev) => new Set(prev).add(id));
        setServerSeekers((prev) => prev.filter((s) => s.id !== id));
        toast({ title: "Profile Removed" });
    } else {
        toast({ title: "Error", description: result.error, variant: "destructive" });
    }
    setIsDeleting(null);
  };

  const loading = (isUserLoading || profileLoading || jobsLoading || seekersLoading || isServerLoading || isDemoLoading) && !jobs.length && !seekers.length;

  if (loading) {
    return (
      <div className="flex justify-center items-center h-96">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Emerald Shimmering Hero Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-500/15 via-teal-500/15 to-cyan-500/15 border border-emerald-500/20 p-6 md:p-10 shadow-lg backdrop-blur-sm">
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-teal-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-background/80 backdrop-blur-md border border-emerald-500/30 text-xs font-semibold text-emerald-600 dark:text-emerald-400 shadow-xs">
              <Briefcase className="h-3.5 w-3.5" />
              <span>Local Employment Hub</span>
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight font-headline">
              <span className="bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 dark:from-emerald-400 dark:via-teal-400 dark:to-cyan-400 bg-clip-text text-transparent">
                Jobs & Careers
              </span>
            </h1>

            <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
              {isCollectiveView && networkName
                ? `Find employment opportunities and local talent across all communities in ${networkName}.`
                : 'Find employment opportunities in your community or list job seeker profiles to get hired by local businesses.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <div className="p-4 rounded-2xl bg-background/80 backdrop-blur-md border border-border/80 shadow-xs flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <Building2 className="h-6 w-6" />
              </div>
              <div>
                <div className="text-xl font-bold">{jobs.length}</div>
                <div className="text-xs text-muted-foreground">Vacancies</div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-background/80 backdrop-blur-md border border-border/80 shadow-xs flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
                <Users className="h-6 w-6" />
              </div>
              <div>
                <div className="text-xl font-bold">{seekers.length}</div>
                <div className="text-xs text-muted-foreground">Job Seekers</div>
              </div>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="lg" className="gap-2 font-semibold shadow-md bg-emerald-600 hover:bg-emerald-700 text-white">
                  <PlusCircle className="h-5 w-5" />
                  Post to Job Board
                  <ChevronDown className="h-4 w-4 opacity-70" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link href={`${demoPrefix}/jobs/create-vacancy`}>
                    <FileText className="mr-2 h-4 w-4 text-emerald-600" />
                    Post a Job Vacancy
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link href={`${demoPrefix}/jobs/create-seeker`}>
                    <UserPlus className="mr-2 h-4 w-4 text-teal-600" />
                    Post a Job Seeker Profile
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      <CommunityNetworkScopeBar communityId={communityId} />

      <CollectiveCommunityFilterBar
        isCollectiveView={isCollectiveView}
        networkName={networkName}
        memberCommunities={memberCommunities}
        selectedCommunityIds={selectedCommunityIds}
        onChangeSelectedCommunityIds={setSelectedCommunityIds}
        itemCountsByCommunityId={communityItemCounts}
      />

      <Alert className="border-amber-500/30 bg-amber-500/5">
        <AlertTriangle className="h-4 w-4 text-amber-600" />
        <AlertTitle className="text-amber-700 dark:text-amber-400">Please Note: 28-Day Listing Duration</AlertTitle>
        <AlertDescription className="text-amber-600/90 dark:text-amber-400/90 text-xs">
          To ensure the job board stays current, all job vacancies and job seeker profiles automatically expire after 28 days.
        </AlertDescription>
      </Alert>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="vacancies">
            <Building2 className="mr-2 h-4 w-4" />
            Job Vacancies
          </TabsTrigger>
          <TabsTrigger value="seekers">
            <UserSearch className="mr-2 h-4 w-4" />
            Job Seekers
          </TabsTrigger>
        </TabsList>
        <TabsContent value="vacancies">
          <Card className="mt-6">
            <CardHeader>
              <CardTitle>Current Vacancies</CardTitle>
              <CardDescription>
                Browse job openings from local businesses.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="h-24 flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin" />
                </div>
              ) : (
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[60px]"></TableHead>
                        <TableHead>Job Title</TableHead>
                        <TableHead>Company</TableHead>
                        <TableHead>Salary / Pay</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {jobs && jobs.length > 0 ? (
                        jobs.map((job) => {
                          const isOwner = user?.uid === job.ownerId || (isDemo && job.ownerId === 'demo-personal');
                          return (
                            <ContextMenu key={job.id}>
                                <ContextMenuTrigger asChild>
                                    <TableRow className="block md:table-row">
                                    <TableCell className="block md:table-cell" data-label="Logo">
                                        <div className="relative h-10 w-10 rounded-md overflow-hidden bg-muted border flex-shrink-0">
                                            {job.companyLogo ? (
                                                <Image src={job.companyLogo} alt={job.company} fill className="object-contain p-1" />
                                            ) : (
                                                <div className="flex h-full w-full items-center justify-center">
                                                    <Building2 className="h-5 w-5 text-muted-foreground" />
                                                </div>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell className="block md:table-cell" data-label="Job Title">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="font-medium">{job.title}</span>
                                          <NetworkOriginBadge communityName={getCommunityLocatedLabel(job.communityId)} show={isCollectiveView} />
                                        </div>
                                    </TableCell>
                                    <TableCell className="block md:table-cell" data-label="Company">{job.company}</TableCell>
                                    <TableCell className="block md:table-cell" data-label="Salary">
                                        {job.salary ? (
                                            <span className="flex items-center gap-1.5 text-xs font-medium text-green-600">
                                                <Banknote className="h-3.5 w-3.5" />
                                                {job.salary}
                                            </span>
                                        ) : 'Not specified'}
                                    </TableCell>
                                    <TableCell className="block md:table-cell text-muted-foreground truncate max-w-[200px]" data-label="Description">
                                        {job.shortDescription}
                                    </TableCell>
                                    <TableCell className="block md:table-cell text-right" data-label="Actions">
                                        {isOwner ? (
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                            <Button variant="ghost" className="h-8 w-8 p-0" disabled={isDeleting === job.id}>
                                                {isDeleting === job.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
                                            </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                            <DropdownMenuItem asChild>
                                                <Link href={`${demoPrefix}/jobs/${job.id}`}>View Listing</Link>
                                            </DropdownMenuItem>
                                            <DropdownMenuItem asChild>
                                                <Link href={`${demoPrefix}/jobs/edit/${job.id}`}><Pencil className="mr-2 h-4 w-4" /> Edit Listing</Link>
                                            </DropdownMenuItem>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteJob(job.id)}>
                                                <Trash2 className="mr-2 h-4 w-4" /> Remove Listing
                                            </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                        ) : (
                                        <Button asChild variant="outline" size="sm">
                                            <Link href={`${demoPrefix}/jobs/${job.id}`}>View Listing</Link>
                                        </Button>
                                        )}
                                    </TableCell>
                                    </TableRow>
                                </ContextMenuTrigger>
                                 <ContextMenuContent>
                                    <ContextMenuLabel>Job: {job.title}</ContextMenuLabel>
                                    <ContextMenuSeparator />
                                    <ContextMenuItem asChild><Link href={`${demoPrefix}/jobs/${job.id}`}>View Listing</Link></ContextMenuItem>
                                    {isOwner && (
                                    <>
                                        <ContextMenuItem asChild><Link href={`${demoPrefix}/jobs/edit/${job.id}`}><Pencil className="mr-2 h-4 w-4" /> Edit Listing</Link></ContextMenuItem>
                                        <ContextMenuSeparator />
                                        <ContextMenuItem className="text-destructive" onSelect={() => handleDeleteJob(job.id)}><Trash2 className="mr-2 h-4 w-4" /> Remove Listing</ContextMenuItem>
                                    </>
                                    )}
                                </ContextMenuContent>
                            </ContextMenu>
                          );
                        })
                      ) : (
                        <TableRow>
                          <TableCell colSpan={6} className="h-24 text-center">
                            No job vacancies posted yet.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="seekers">
          <Card className="mt-6">
            <CardHeader>
              <CardTitle>Available Talent</CardTitle>
              <CardDescription>
                Find talented individuals in your community.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="h-24 flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin" />
                </div>
              ) : (
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Profile Summary</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {seekers && seekers.length > 0 ? (
                        seekers.map((seeker) => {
                          const isOwner = user?.uid === seeker.ownerId || (isDemo && seeker.ownerId === 'demo-personal');
                          return (
                            <ContextMenu key={seeker.id}>
                                <ContextMenuTrigger asChild>
                                <TableRow className="block md:table-row">
                                <TableCell className="block md:table-cell font-medium" data-label="Name">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span>{seeker.name}</span>
                                      <NetworkOriginBadge communityName={getCommunityLocatedLabel(seeker.communityId)} show={isCollectiveView} />
                                    </div>
                                </TableCell>
                                <TableCell className="block md:table-cell text-muted-foreground" data-label="Profile Summary">
                                    {seeker.summary}
                                </TableCell>
                                <TableCell className="block md:table-cell text-right" data-label="Actions">
                                    {isOwner ? (
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" className="h-8 w-8 p-0" disabled={isDeleting === seeker.id}>
                                            {isDeleting === seeker.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
                                        </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                        <DropdownMenuItem asChild>
                                            <Link href={`${demoPrefix}/jobs/seeker/${seeker.id}`}>View Profile</Link>
                                        </DropdownMenuItem>
                                        <DropdownMenuItem asChild>
                                            <Link href={`${demoPrefix}/jobs/seeker/edit/${seeker.id}`}><Pencil className="mr-2 h-4 w-4" /> Edit Profile</Link>
                                        </DropdownMenuItem>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteSeeker(seeker.id)}>
                                            <Trash2 className="mr-2 h-4 w-4" /> Remove Profile
                                        </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                    ) : (
                                    <Button asChild variant="outline" size="sm">
                                        <Link href={`${demoPrefix}/jobs/seeker/${seeker.id}`}>View Profile</Link>
                                    </Button>
                                    )}
                                </TableCell>
                                </TableRow>
                                </ContextMenuTrigger>
                                 <ContextMenuContent>
                                    <ContextMenuLabel>Seeker: {seeker.name}</ContextMenuLabel>
                                    <ContextMenuSeparator />
                                    <ContextMenuItem asChild>
                                        <Link href={`${demoPrefix}/jobs/seeker/${seeker.id}`}>View Profile</Link>
                                    </ContextMenuItem>
                                    {isOwner && (
                                    <>
                                        <ContextMenuItem asChild><Link href={`${demoPrefix}/jobs/seeker/edit/${seeker.id}`}><Pencil className="mr-2 h-4 w-4" /> Edit Profile</Link></ContextMenuItem>
                                        <ContextMenuSeparator />
                                        <ContextMenuItem className="text-destructive" onSelect={() => handleDeleteSeeker(seeker.id)}><Trash2 className="mr-2 h-4 w-4" /> Remove Profile</ContextMenuItem>
                                    </>
                                    )}
                                </ContextMenuContent>
                            </ContextMenu>
                          );
                        })
                      ) : (
                        <TableRow>
                          <TableCell colSpan={3} className="h-24 text-center">
                            No job seekers have created a profile yet.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}