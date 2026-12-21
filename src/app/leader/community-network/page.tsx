'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { doc } from 'firebase/firestore';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Network,
  Sparkles,
  Search,
  PlusCircle,
  CheckCircle2,
  XCircle,
  MapPin,
  Users,
  ShieldCheck,
  Pencil,
  Send,
  LogOut,
  Loader2,
  Info,
  Lock,
} from 'lucide-react';
import {
  getCommunityNetworkDashboardDataAction,
  createCommunityNetworkAction,
  updateCommunityNetworkDetailsAction,
  inviteOrAddCommunityToNetworkAction,
  respondToNetworkInviteAction,
  requestToJoinNetworkAction,
  respondToJoinRequestAction,
  cancelNetworkInviteOrRequestAction,
  leaveCommunityNetworkAction,
  confirmProvisionalNetworkMembershipAction,
  type CommunityNetworkRecord,
  type NetworkInviteItem,
  type NetworkJoinRequestItem,
} from '@/lib/actions/communityNetworkActions';

const MAX_NETWORK_COMMUNITIES = 15;

const ADMIN_EMAILS = [
  'allan_jamieson@outlook.com',
  'west2uk@hotmail.co.uk',
  'a.jamieson@my-community-hub.co.uk',
  'info@my-community-hub.co.uk',
];

export default function LeaderCommunityNetworkPage() {
  const { user, isUserLoading } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const userProfileRef = useMemoFirebase(
    () => (user && db ? doc(db, 'users', user.uid) : null),
    [user, db]
  );
  const { data: userProfile, isLoading: profileLoading } = useDoc<any>(userProfileRef);

  const [visitedId, setVisitedId] = useState<string | null>(null);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => setVisitedId(sessionStorage.getItem('visitedCommunityId'));
    sync();
    window.addEventListener('community-change', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('community-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const impersonating = userProfile?.impersonating;
  const activeCommunityId: string | null =
    visitedId ||
    impersonating?.communityId ||
    userProfile?.primaryHomeCommunityId ||
    userProfile?.homeCommunityId ||
    userProfile?.communityId ||
    null;

  const isPlatformAdmin = useMemo(() => {
    const email = String(user?.email || userProfile?.email || '').toLowerCase().trim();
    return (
      ADMIN_EMAILS.includes(email) ||
      ['admin', 'owner', 'administrator', 'superadmin'].includes(String(userProfile?.accountType || '').toLowerCase()) ||
      ['admin', 'owner', 'administrator', 'superadmin'].includes(String(userProfile?.role || '').toLowerCase()) ||
      userProfile?.isAdmin === true ||
      userProfile?.permissions?.isAdmin === true
    );
  }, [user?.email, userProfile]);

  const [loadingData, setLoadingData] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [communityInfo, setCommunityInfo] = useState<{
    id: string;
    name: string;
    region: string;
    state: string;
    country: string;
    communityNetworkId?: string;
    communityNetworkProvisional?: boolean;
  } | null>(null);

  const [currentNetwork, setCurrentNetwork] = useState<CommunityNetworkRecord | null>(null);
  const [incomingInvites, setIncomingInvites] = useState<
    Array<{ network: CommunityNetworkRecord; invite: NetworkInviteItem }>
  >([]);
  const [outgoingRequests, setOutgoingRequests] = useState<
    Array<{ network: CommunityNetworkRecord; request: NetworkJoinRequestItem }>
  >([]);
  const [allNetworks, setAllNetworks] = useState<CommunityNetworkRecord[]>([]);
  const [availableCommunities, setAvailableCommunities] = useState<
    Array<{
      id: string;
      name: string;
      region: string;
      state: string;
      country: string;
      leaderCount: number;
      sameRegion: boolean;
      lockedNetworkName?: string | null;
    }>
  >([]);

  // Form States
  const [newNetworkName, setNewNetworkName] = useState('');
  const [newNetworkDesc, setNewNetworkDesc] = useState('');

  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const [networkSearchQuery, setNetworkSearchQuery] = useState('');
  const [neighbourSearchQuery, setNeighbourSearchQuery] = useState('');
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  const refreshDashboard = useCallback(async () => {
    if (!activeCommunityId) return;
    setLoadingData(true);
    const res = await getCommunityNetworkDashboardDataAction({ communityId: activeCommunityId });
    if (res.success) {
      setCommunityInfo(res.community || null);
      setCurrentNetwork(res.currentNetwork || null);
      setIncomingInvites(res.incomingInvites);
      setOutgoingRequests(res.outgoingRequests);
      setAllNetworks(res.allNetworks);
      setAvailableCommunities(res.availableCommunities);
      if (res.currentNetwork) {
        setEditName(res.currentNetwork.name);
        setEditDesc(res.currentNetwork.description || '');
      }
    } else {
      toast({
        title: 'Failed to load Community Network',
        description: res.error || 'Please try again.',
        variant: 'destructive',
      });
    }
    setLoadingData(false);
  }, [activeCommunityId, toast]);

  useEffect(() => {
    if (activeCommunityId) {
      refreshDashboard();
    }
  }, [activeCommunityId, refreshDashboard]);

  const handleCreateNetwork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeCommunityId) return;
    setBusyAction('create');
    const res = await createCommunityNetworkAction({
      communityId: activeCommunityId,
      userId: user.uid,
      name: newNetworkName,
      description: newNetworkDesc,
    });
    setBusyAction(null);

    if (res.success) {
      toast({
        title: 'Community Network Created!',
        description: `"${newNetworkName.trim()}" is live. You can now invite neighbouring communities to join.`,
      });
      setNewNetworkName('');
      setNewNetworkDesc('');
      await refreshDashboard();
    } else {
      toast({ title: 'Could Not Create Network', description: res.error, variant: 'destructive' });
    }
  };

  const handleSaveDetails = async () => {
    if (!user || !activeCommunityId || !currentNetwork) return;
    setBusyAction('edit-details');
    const res = await updateCommunityNetworkDetailsAction({
      networkId: currentNetwork.id,
      actingCommunityId: activeCommunityId,
      userId: user.uid,
      name: editName,
      description: editDesc,
    });
    setBusyAction(null);

    if (res.success) {
      toast({
        title: 'Network Updated',
        description: 'Updated network name and description across all linked communities.',
      });
      setIsEditingDetails(false);
      await refreshDashboard();
    } else {
      toast({ title: 'Update Failed', description: res.error, variant: 'destructive' });
    }
  };

  const handleInviteOrLink = async (targetCommId: string, targetName: string, directAdminLink: boolean) => {
    if (!user || !activeCommunityId || !currentNetwork) return;
    setBusyAction(`invite-${targetCommId}`);
    const res = await inviteOrAddCommunityToNetworkAction({
      networkId: currentNetwork.id,
      actingCommunityId: activeCommunityId,
      targetCommunityId: targetCommId,
      userId: user.uid,
      adminDirectAdd: directAdminLink,
    });
    setBusyAction(null);

    if (res.success) {
      toast({
        title: res.mode === 'added' ? 'Community Linked!' : 'Invitation Sent!',
        description:
          res.mode === 'added'
            ? `${targetName} is now linked into "${currentNetwork.name}".`
            : `Sent an invitation to ${targetName}'s Leader Back Office.`,
      });
      await refreshDashboard();
    } else {
      toast({ title: 'Action Failed', description: res.error, variant: 'destructive' });
    }
  };

  const handleRespondToInvite = async (networkId: string, netName: string, accept: boolean) => {
    if (!user || !activeCommunityId) return;
    setBusyAction(`respond-invite-${networkId}`);
    const res = await respondToNetworkInviteAction({
      networkId,
      communityId: activeCommunityId,
      userId: user.uid,
      accept,
    });
    setBusyAction(null);

    if (res.success) {
      toast({
        title: accept ? `Joined ${netName}!` : 'Invitation Declined',
        description: accept
          ? `${communityInfo?.name || 'Your community'} is now an equal partner in "${netName}".`
          : `Declined the invitation from "${netName}".`,
      });
      await refreshDashboard();
    } else {
      toast({ title: 'Error', description: res.error, variant: 'destructive' });
    }
  };

  const handleRequestJoin = async (networkId: string, netName: string, adminInstantJoin: boolean) => {
    if (!user || !activeCommunityId) return;
    setBusyAction(`join-${networkId}`);

    if (adminInstantJoin && isPlatformAdmin) {
      const res = await inviteOrAddCommunityToNetworkAction({
        networkId,
        actingCommunityId: activeCommunityId,
        targetCommunityId: activeCommunityId,
        userId: user.uid,
        adminDirectAdd: true,
      });
      setBusyAction(null);
      if (res.success) {
        toast({
          title: `Linked into ${netName}!`,
          description: `${communityInfo?.name || 'Community'} was added to "${netName}".`,
        });
        await refreshDashboard();
      } else {
        toast({ title: 'Error', description: res.error, variant: 'destructive' });
      }
      return;
    }

    const res = await requestToJoinNetworkAction({
      networkId,
      communityId: activeCommunityId,
      userId: user.uid,
    });
    setBusyAction(null);

    if (res.success) {
      toast({
        title: res.autoJoined ? `Joined ${netName}!` : 'Membership Request Sent',
        description: res.autoJoined
          ? `You already had an open invite from "${netName}", so you have been linked right away!`
          : `Any member Leader in "${netName}" can now approve your request.`,
      });
      await refreshDashboard();
    } else {
      toast({ title: 'Request Failed', description: res.error, variant: 'destructive' });
    }
  };

  const handleRespondJoinRequest = async (reqCommunityId: string, reqCommunityName: string, approve: boolean) => {
    if (!user || !activeCommunityId || !currentNetwork) return;
    setBusyAction(`req-${reqCommunityId}`);
    const res = await respondToJoinRequestAction({
      networkId: currentNetwork.id,
      actingCommunityId: activeCommunityId,
      requestingCommunityId: reqCommunityId,
      userId: user.uid,
      approve,
    });
    setBusyAction(null);

    if (res.success) {
      toast({
        title: approve ? `${reqCommunityName} Approved!` : 'Request Declined',
        description: approve
          ? `${reqCommunityName} is now part of "${currentNetwork.name}".`
          : `Declined the request from ${reqCommunityName}.`,
      });
      await refreshDashboard();
    } else {
      toast({ title: 'Error', description: res.error, variant: 'destructive' });
    }
  };

  const handleCancelPending = async (networkId: string, targetCommId: string, kind: 'invite' | 'request') => {
    if (!user || !activeCommunityId) return;
    setBusyAction(`cancel-${networkId}-${targetCommId}`);
    const res = await cancelNetworkInviteOrRequestAction({
      networkId,
      actingCommunityId: activeCommunityId,
      targetCommunityId: targetCommId,
      userId: user.uid,
      kind,
    });
    setBusyAction(null);
    if (res.success) {
      toast({ title: kind === 'invite' ? 'Invite Cancelled' : 'Request Withdrawn' });
      await refreshDashboard();
    } else {
      toast({ title: 'Error', description: res.error, variant: 'destructive' });
    }
  };

  const handleLeaveNetwork = async () => {
    if (!user || !activeCommunityId || !currentNetwork) return;
    setBusyAction('leave');
    const res = await leaveCommunityNetworkAction({
      networkId: currentNetwork.id,
      communityId: activeCommunityId,
      userId: user.uid,
    });
    setBusyAction(null);
    setConfirmLeaveOpen(false);

    if (res.success) {
      toast({
        title: res.dissolved ? 'Network Closed' : 'Left Community Network',
        description: res.dissolved
          ? 'As the last member community, the network has been closed cleanly.'
          : `${communityInfo?.name || 'Your community'} is now operating independently again.`,
      });
      await refreshDashboard();
    } else {
      toast({ title: 'Error', description: res.error, variant: 'destructive' });
    }
  };

  const handleConfirmProvisional = async () => {
    if (!user || !activeCommunityId || !currentNetwork) return;
    setBusyAction('confirm-provisional');
    const res = await confirmProvisionalNetworkMembershipAction({
      networkId: currentNetwork.id,
      communityId: activeCommunityId,
      userId: user.uid,
    });
    setBusyAction(null);
    if (res.success) {
      toast({
        title: 'Membership Confirmed',
        description: `Confirmed ${communityInfo?.name || 'your community'}'s place in "${currentNetwork.name}".`,
      });
      await refreshDashboard();
    } else {
      toast({ title: 'Error', description: res.error, variant: 'destructive' });
    }
  };

  const filteredBrowseNetworks = useMemo(() => {
    const q = networkSearchQuery.trim().toLowerCase();
    if (!q) return allNetworks;
    return allNetworks.filter(
      (n) =>
        n.name.toLowerCase().includes(q) ||
        n.description.toLowerCase().includes(q) ||
        n.memberCommunities.some(
          (m) => m.name.toLowerCase().includes(q) || (m.region && m.region.toLowerCase().includes(q))
        )
    );
  }, [allNetworks, networkSearchQuery]);

  const filteredNeighbours = useMemo(() => {
    const pendingInviteIds = new Set((currentNetwork?.pendingInvites || []).map((i) => i.communityId));
    const list = availableCommunities.filter((c) => !pendingInviteIds.has(c.id));
    const q = neighbourSearchQuery.trim().toLowerCase();
    if (!q) return list.slice(0, 30);
    return list
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.region.toLowerCase().includes(q) ||
          c.state.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [availableCommunities, currentNetwork?.pendingInvites, neighbourSearchQuery]);

  if (isUserLoading || profileLoading || loadingData) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
        <p className="text-sm text-muted-foreground">Loading Community Network manager...</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Vibrant Gradient Hero */}
      <div className="rounded-3xl overflow-hidden border-2 border-teal-400/40 dark:border-teal-700/50 shadow-lg bg-gradient-to-r from-slate-900 via-teal-800 to-cyan-700 text-white p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2 max-w-3xl">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge className="bg-white/15 hover:bg-white/15 text-teal-100 border-white/25 text-[10px] font-bold uppercase tracking-wider gap-1">
                <Sparkles className="h-3 w-3 text-amber-300" />
                Equal-Partner Collective Groups
              </Badge>
              {communityInfo?.name && (
                <Badge className="bg-emerald-400/20 hover:bg-emerald-400/20 text-emerald-100 border-emerald-300/30 text-[11px] font-bold gap-1">
                  <MapPin className="h-3 w-3" />
                  Managing: {communityInfo.name}
                </Badge>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-black font-headline flex items-center gap-3 tracking-tight">
              <div className="p-2 rounded-xl bg-white/15 border border-white/25 shadow-inner">
                <Network className="h-6 w-6 text-teal-200" />
              </div>
              Community Networks
            </h1>

            <p className="text-cyan-100/90 text-xs sm:text-sm leading-relaxed">
              Link neighbouring communities or city wards together (e.g. <em>City of Inverness</em> or{' '}
              <em>Spey Valley</em>) so residents and visitors can toggle a shared collective view across Home feeds,
              Business Directory, Jobs, Lost &amp; Found, Buy/Swap/Sell, and Social Feed — while keeping every
              community&apos;s Back Office, Shopping/Couriers, Event Till, and 70% Revenue Share 100% independent.
            </p>
          </div>
        </div>
      </div>

      {/* Safeguard Info Strip */}
      <div className="rounded-2xl border border-teal-200 dark:border-teal-800/60 bg-teal-50/60 dark:bg-teal-950/25 p-4 flex items-start gap-3 text-xs sm:text-sm">
        <ShieldCheck className="h-5 w-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
        <div className="space-y-1 text-slate-700 dark:text-slate-200">
          <p className="font-bold text-teal-950 dark:text-teal-100">
            How Equal-Partner Community Networks Work:
          </p>
          <ul className="list-disc pl-4 space-y-0.5 text-xs text-muted-foreground">
            <li>
              <strong>One Network at a Time:</strong> Each community can belong to <strong>1</strong> Community Network
              at any given time (up to {MAX_NETWORK_COMMUNITIES} communities per network).
            </li>
            <li>
              <strong>Equal Democratic Say:</strong> Every member community has equal status — any member Leader can
              refine the network&apos;s name, invite neighbouring hubs, or approve incoming membership requests.
            </li>
            <li>
              <strong>Zero Financial or Data Merging:</strong> Every business, post, job, and user remains registered to
              its own home community. Leaving a network is instant and never affects your data or funds.
            </li>
          </ul>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* CASE A: CURRENTLY IN A COMMUNITY NETWORK                              */}
      {/* ===================================================================== */}
      {currentNetwork ? (
        <div className="space-y-6">
          {/* Provisional Admin Setup Banner (if applicable) */}
          {communityInfo?.communityNetworkProvisional && (
            <Card className="border-amber-400 bg-amber-50/70 dark:bg-amber-950/30">
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 text-xs sm:text-sm">
                  <Info className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-amber-950 dark:text-amber-100">
                      Provisionally Linked by Platform Administration
                    </p>
                    <p className="text-amber-800 dark:text-amber-200 text-xs mt-0.5">
                      <strong>{communityInfo.name}</strong> was provisionally grouped into{' '}
                      <strong>{currentNetwork.name}</strong> before a local Leader took control. You can confirm this
                      membership or step out of the network at any time.
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={handleConfirmProvisional}
                  disabled={busyAction === 'confirm-provisional'}
                  className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shrink-0"
                >
                  {busyAction === 'confirm-provisional' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Confirm Membership
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Active Network Details & Equal-Partner Rename Card */}
          <Card className="border-t-4 border-t-teal-600 shadow-md">
            <CardHeader className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge className="bg-teal-600 text-white text-xs font-bold">Active Network</Badge>
                  <Badge variant="outline" className="text-xs font-semibold">
                    {currentNetwork.memberCommunities.length} / {MAX_NETWORK_COMMUNITIES} Linked Communities
                  </Badge>
                </div>
                <CardTitle className="text-2xl font-black font-headline text-foreground">
                  {currentNetwork.name}
                </CardTitle>
                <CardDescription className="text-sm">
                  {currentNetwork.description ||
                    'Shared collective network connecting local communities across feeds, directory, jobs, and trading boards.'}
                </CardDescription>
                {currentNetwork.lastUpdatedByCommunityName && (
                  <p className="text-[11px] text-muted-foreground pt-1">
                    Last updated by <strong>{currentNetwork.lastUpdatedByCommunityName}</strong> (originally started by{' '}
                    {currentNetwork.founderCommunityName})
                  </p>
                )}
              </div>

              {!isEditingDetails && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditName(currentNetwork.name);
                    setEditDesc(currentNetwork.description || '');
                    setIsEditingDetails(true);
                  }}
                  className="gap-1.5 text-xs font-semibold shrink-0"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit Network Name &amp; Info
                </Button>
              )}
            </CardHeader>

            {isEditingDetails && (
              <CardContent className="pt-0">
                <div className="p-4 rounded-2xl border bg-muted/40 space-y-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold">Network Name (Equal-Partner Editable)</Label>
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="e.g. Spey Valley or City of Inverness"
                      className="bg-background"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold">Short Description</Label>
                    <Textarea
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      rows={2}
                      placeholder="Describe the collective area covered by this network..."
                      className="bg-background"
                    />
                  </div>
                  <div className="flex items-center gap-2 justify-end">
                    <Button variant="ghost" size="sm" onClick={() => setIsEditingDetails(false)}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleSaveDetails}
                      disabled={busyAction === 'edit-details' || editName.trim().length < 3}
                      className="bg-teal-600 hover:bg-teal-700 text-white font-bold"
                    >
                      {busyAction === 'edit-details' && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                      Save Network Details
                    </Button>
                  </div>
                </div>
              </CardContent>
            )}

            <CardContent className="space-y-4">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2.5 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-teal-600" />
                  Member Communities ({currentNetwork.memberCommunities.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {currentNetwork.memberCommunities.map((member) => {
                    const isMe = member.id === activeCommunityId;
                    return (
                      <div
                        key={member.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                          isMe
                            ? 'bg-teal-50/80 border-teal-300 dark:bg-teal-950/40 dark:border-teal-700'
                            : 'bg-card'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-sm truncate flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                            <span className="truncate">{member.name}</span>
                          </div>
                          {member.region && (
                            <p className="text-[11px] text-muted-foreground truncate pl-5">{member.region}</p>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          {isMe && (
                            <Badge className="bg-teal-600 text-white text-[10px]">This Hub</Badge>
                          )}
                          {member.provisionalByAdmin && (
                            <Badge variant="outline" className="text-[10px] border-amber-400 text-amber-700 dark:text-amber-300">
                              Provisional
                            </Badge>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Incoming Join Requests from Other Communities (Any Member Can Approve!) */}
          {currentNetwork.joinRequests.length > 0 && (
            <Card className="border-2 border-amber-400 shadow-md bg-amber-50/30 dark:bg-amber-950/20">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg font-bold flex items-center gap-2 text-amber-900 dark:text-amber-200">
                  <Sparkles className="h-5 w-5 text-amber-500" />
                  Communities Requesting Membership ({currentNetwork.joinRequests.length})
                </CardTitle>
                <CardDescription>
                  As an equal-partner member of <strong>{currentNetwork.name}</strong>, you can approve or decline
                  membership requests from neighbouring communities.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {currentNetwork.joinRequests.map((req) => (
                  <div
                    key={req.communityId}
                    className="p-3.5 rounded-xl border bg-background flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-amber-600" />
                        {req.communityName}
                        {req.region && (
                          <Badge variant="secondary" className="text-[10px]">
                            {req.region}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Requested to join <strong>{currentNetwork.name}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        onClick={() => handleRespondJoinRequest(req.communityId, req.communityName, true)}
                        disabled={busyAction === `req-${req.communityId}`}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1"
                      >
                        {busyAction === `req-${req.communityId}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Approve Membership
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleRespondJoinRequest(req.communityId, req.communityName, false)}
                        disabled={busyAction === `req-${req.communityId}`}
                        className="text-xs gap-1 text-destructive border-destructive/30 hover:bg-destructive/10"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Decline
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Invite Neighbouring Communities Card */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <Send className="h-5 w-5 text-teal-600" />
                Invite Neighbouring Communities to &ldquo;{currentNetwork.name}&rdquo;
              </CardTitle>
              <CardDescription>
                Invite any community not already in a group. Nothing is shared and no notice appears on their hub until
                their Community Leader accepts the invitation. Communities already in a group are locked from
                invitation.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {currentNetwork.pendingInvites.length > 0 && (
                <div className="p-3.5 rounded-xl border bg-muted/40 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Pending Outgoing Invitations ({currentNetwork.pendingInvites.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {currentNetwork.pendingInvites.map((inv) => (
                      <Badge
                        key={inv.communityId}
                        variant="secondary"
                        className="px-2.5 py-1 text-xs font-semibold gap-2"
                      >
                        <span>
                          {inv.communityName} <span className="opacity-70">(invited by {inv.invitedByCommunityName})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCancelPending(currentNetwork.id, inv.communityId, 'invite')}
                          className="text-destructive hover:underline text-[11px] font-bold"
                        >
                          Cancel
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={neighbourSearchQuery}
                  onChange={(e) => setNeighbourSearchQuery(e.target.value)}
                  placeholder="Search communities by town or region (e.g. Aviemore, Cromdale, Inverness)..."
                  className="pl-9"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
                {filteredNeighbours.length === 0 ? (
                  <p className="text-sm text-muted-foreground col-span-full py-6 text-center">
                    No matching unlinked communities found.
                  </p>
                ) : (
                  filteredNeighbours.map((comm) => {
                    const isBusy = busyAction === `invite-${comm.id}`;
                    const isLockedInGroup = Boolean(comm.lockedNetworkName);
                    return (
                      <div
                        key={comm.id}
                        className={`p-3 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                          isLockedInGroup
                            ? 'bg-muted/35 border-border/60 opacity-75'
                            : 'bg-card hover:border-teal-400/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-sm truncate flex items-center gap-1.5 flex-wrap">
                            <span className="truncate">{comm.name}</span>
                            {comm.sameRegion && !isLockedInGroup && (
                              <Badge className="bg-teal-500/15 text-teal-800 dark:text-teal-200 border-teal-400/30 text-[10px]">
                                Nearby
                              </Badge>
                            )}
                            {isLockedInGroup && (
                              <Badge variant="secondary" className="text-[10px] gap-1 font-semibold">
                                <Lock className="h-2.5 w-2.5" />
                                In {comm.lockedNetworkName}
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {[comm.region, comm.state].filter(Boolean).join(', ') || 'UK'} &bull;{' '}
                            {comm.leaderCount > 0 ? `${comm.leaderCount} Leader(s)` : 'Awaiting Leader'}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isLockedInGroup ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled
                              className="h-8 text-xs font-semibold gap-1 opacity-70 cursor-not-allowed"
                              title={`Locked — already a member of "${comm.lockedNetworkName}"`}
                            >
                              <Lock className="h-3 w-3" />
                              Locked
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => handleInviteOrLink(comm.id, comm.name, false)}
                              className="h-8 text-xs font-semibold gap-1 border-teal-500/40 text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950/40"
                            >
                              {isBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                              Invite
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </CardContent>

            <CardFooter className="border-t pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-muted/20">
              <p className="text-xs text-muted-foreground">
                Need to step out of <strong>{currentNetwork.name}</strong>? Leaving is instant and keeps all of{' '}
                <strong>{communityInfo?.name}</strong>&apos;s posts, businesses, and funds intact.
              </p>
              {!confirmLeaveOpen ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmLeaveOpen(true)}
                  className="text-xs text-destructive border-destructive/30 hover:bg-destructive/10 shrink-0 gap-1.5"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Leave Network
                </Button>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  <Button variant="ghost" size="sm" onClick={() => setConfirmLeaveOpen(false)} className="text-xs">
                    Cancel
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={handleLeaveNetwork}
                    disabled={busyAction === 'leave'}
                    className="text-xs font-bold"
                  >
                    {busyAction === 'leave' && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                    Confirm Leave
                  </Button>
                </div>
              )}
            </CardFooter>
          </Card>
        </div>
      ) : (
        /* ===================================================================== */
        /* CASE B: NOT YET IN A COMMUNITY NETWORK                                */
        /* ===================================================================== */
        <div className="space-y-6">
          {/* 1. Incoming Invitations to This Community */}
          {incomingInvites.length > 0 && (
            <Card className="border-2 border-emerald-500 shadow-md bg-emerald-50/40 dark:bg-emerald-950/25">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg font-bold flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
                  <Sparkles className="h-5 w-5 text-emerald-600" />
                  You Have Been Invited to Join a Community Network!
                </CardTitle>
                <CardDescription>
                  Accepting links <strong>{communityInfo?.name}</strong> into the collective network view while keeping
                  your Back Office and finances 100% separate.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {incomingInvites.map(({ network, invite }) => (
                  <div
                    key={network.id}
                    className="p-4 rounded-2xl border bg-background flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-base text-foreground">{network.name}</span>
                        <Badge variant="outline" className="text-[11px]">
                          {network.memberCommunities.length} Member Communities
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Invited by <strong>{invite.invitedByCommunityName}</strong> &bull; Members:{' '}
                        {network.memberCommunities.map((m) => m.name).join(', ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        onClick={() => handleRespondToInvite(network.id, network.name, true)}
                        disabled={busyAction === `respond-invite-${network.id}`}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5"
                      >
                        {busyAction === `respond-invite-${network.id}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Accept &amp; Join
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleRespondToInvite(network.id, network.name, false)}
                        disabled={busyAction === `respond-invite-${network.id}`}
                        className="text-xs"
                      >
                        Decline
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* 2. Search & Request Membership in Existing Networks */}
            <Card className="lg:col-span-7 border-t-4 border-t-teal-600 shadow-sm">
              <CardHeader>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <CardTitle className="text-lg font-bold flex items-center gap-2">
                    <Search className="h-5 w-5 text-teal-600" />
                    Search Existing Community Networks
                  </CardTitle>
                  <Badge variant="outline" className="text-xs font-semibold">
                    {allNetworks.length} Active {allNetworks.length === 1 ? 'Network' : 'Networks'}
                  </Badge>
                </div>
                <CardDescription>
                  Find an existing named network that another community has already started (like <em>Spey Valley</em>{' '}
                  or <em>City of Inverness</em>) and request membership. To create a new group and invite communities,
                  use <strong>Start a New Community Network</strong> on the right first.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={networkSearchQuery}
                    onChange={(e) => setNetworkSearchQuery(e.target.value)}
                    placeholder="Search by network name or member town..."
                    className="pl-9"
                  />
                </div>

                {outgoingRequests.length > 0 && (
                  <div className="p-3 rounded-xl border border-amber-300 bg-amber-50/60 dark:bg-amber-950/30 space-y-2">
                    <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                      Your Pending Membership Requests:
                    </p>
                    {outgoingRequests.map(({ network }) => (
                      <div key={network.id} className="flex items-center justify-between text-xs">
                        <span>
                          Awaiting approval from any member of <strong>{network.name}</strong>
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            activeCommunityId && handleCancelPending(network.id, activeCommunityId, 'request')
                          }
                          className="h-7 text-xs text-destructive"
                        >
                          Withdraw
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {filteredBrowseNetworks.length === 0 ? (
                    <div className="text-center py-8 px-4 border rounded-2xl bg-muted/20 space-y-2.5">
                      <Network className="h-8 w-8 text-muted-foreground mx-auto" />
                      {allNetworks.length === 0 ? (
                        <>
                          <p className="text-sm font-semibold">No Community Networks Have Been Created Yet</p>
                          <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
                            There are currently <strong>0</strong> named Community Networks in the database. Create your
                            first one using <strong>Start a New Community Network</strong> on the right (for example,{' '}
                            <em>&ldquo;Spey Valley&rdquo;</em>) — as soon as it is created, the{' '}
                            <strong>Invite &amp; Link Neighbouring Communities</strong> search box will open so you can
                            add communities into it!
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-sm font-semibold">
                            No Existing Network Matches &ldquo;{networkSearchQuery.trim()}&rdquo;
                          </p>
                          <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
                            {availableCommunities.some((c) =>
                              c.name.toLowerCase().includes(networkSearchQuery.trim().toLowerCase())
                            )
                              ? `"${networkSearchQuery.trim()}" is an individual community that hasn't joined a network yet. Start a New Community Network on the right first, then invite or link them!`
                              : 'Try another network name, or start a new named Community Network using the form on the right.'}
                          </p>
                        </>
                      )}
                    </div>
                  ) : (
                    filteredBrowseNetworks.map((net) => {
                      const alreadyRequested = net.joinRequests.some((r) => r.communityId === activeCommunityId);
                      const isFull = net.memberCommunityIds.length >= MAX_NETWORK_COMMUNITIES;
                      const isBusy = busyAction === `join-${net.id}`;

                      return (
                        <div key={net.id} className="p-4 rounded-2xl border bg-card space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="font-bold text-base">{net.name}</h3>
                              {net.description && (
                                <p className="text-xs text-muted-foreground mt-0.5">{net.description}</p>
                              )}
                            </div>
                            <Badge variant="outline" className="text-[11px] shrink-0">
                              {net.memberCommunities.length} / {MAX_NETWORK_COMMUNITIES} Hubs
                            </Badge>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {net.memberCommunities.map((m) => (
                              <Badge key={m.id} variant="secondary" className="text-[10px] font-medium gap-1">
                                <MapPin className="h-2.5 w-2.5 text-teal-600" />
                                {m.name}
                              </Badge>
                            ))}
                          </div>

                          <div className="pt-1 flex items-center justify-end gap-2">
                            {alreadyRequested ? (
                              <Badge className="bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-400/40">
                                Request Pending Approval
                              </Badge>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isFull || isBusy}
                                onClick={() => handleRequestJoin(net.id, net.name, false)}
                                className="h-8 text-xs font-semibold gap-1.5"
                              >
                                {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                                Request Membership
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </CardContent>
            </Card>

            {/* 3. Create a New Named Community Network */}
            <Card className="lg:col-span-5 border-t-4 border-t-cyan-600 shadow-sm">
              <form onSubmit={handleCreateNetwork}>
                <CardHeader>
                  <CardTitle className="text-lg font-bold flex items-center gap-2">
                    <PlusCircle className="h-5 w-5 text-cyan-600" />
                    Start a New Community Network
                  </CardTitle>
                  <CardDescription>
                    Set up a new named collective group starting with <strong>{communityInfo?.name}</strong>, then
                    invite neighbouring communities to join.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="net-name" className="text-xs font-bold">
                      Community Network Name *
                    </Label>
                    <Input
                      id="net-name"
                      value={newNetworkName}
                      onChange={(e) => setNewNetworkName(e.target.value)}
                      placeholder="e.g. Spey Valley or City of Inverness"
                      required
                      minLength={3}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Choose a clear geographic name that neighbours can search for (editable later by any member
                      community).
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="net-desc" className="text-xs font-bold">
                      Collective Group Description (Optional)
                    </Label>
                    <Textarea
                      id="net-desc"
                      value={newNetworkDesc}
                      onChange={(e) => setNewNetworkDesc(e.target.value)}
                      rows={3}
                      placeholder="e.g. Connecting the towns and villages of the Spey Valley across events, local businesses, jobs, and community boards."
                    />
                  </div>
                </CardContent>
                <CardFooter>
                  <Button
                    type="submit"
                    disabled={busyAction === 'create' || newNetworkName.trim().length < 3}
                    className="w-full font-bold bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white gap-2"
                  >
                    {busyAction === 'create' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Network className="h-4 w-4" />
                    )}
                    Create Community Network
                  </Button>
                </CardFooter>
              </form>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
