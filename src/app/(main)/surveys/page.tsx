'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { doc } from 'firebase/firestore';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ClipboardList,
  Plus,
  Printer,
  ExternalLink,
  Share2,
  Clock,
  ShieldCheck,
  Calendar,
  Users,
  Globe,
  CheckCircle2,
  Loader2,
  Search,
  Star,
  Mail,
  Sparkles,
  FileCheck2,
} from 'lucide-react';
import {
  type CommunitySurvey,
  SURVEY_CATEGORIES,
  formatSurveyDate,
  getDaysRemaining,
  getSurveyLifecycleStatus,
} from '@/lib/types/surveys';
import {
  listPublicSurveysAction,
  recordSurveyMetricAction,
  submitNativeSurveyResponseAction,
} from '@/lib/actions/surveyActions';
import { SurveyPosterModal } from '@/components/surveys/survey-poster-modal';
import { CreateSurveyDialog } from '@/components/surveys/create-survey-dialog';

function SurveysPageInner() {
  const searchParams = useSearchParams();
  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const userProfileRef = useMemoFirebase(
    () => (user?.uid && firestore ? doc(firestore, 'users', user.uid) : null),
    [user?.uid, firestore]
  );
  const { data: userProfile } = useDoc<any>(userProfileRef);

  const activeCommunityId =
    searchParams?.get('community') ||
    (typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityId') : null) ||
    userProfile?.primaryHomeCommunityId ||
    userProfile?.homeCommunityId ||
    userProfile?.communityId ||
    '';

  const communityRef = useMemoFirebase(
    () => (activeCommunityId && firestore ? doc(firestore, 'communities', activeCommunityId) : null),
    [activeCommunityId, firestore]
  );
  const { data: communityDoc } = useDoc<any>(communityRef);

  const isLeaderForCommunity = React.useMemo(() => {
    if (!userProfile) return false;
    const role = String(userProfile.role || '').toLowerCase();
    const acct = String(userProfile.accountType || '').toLowerCase();
    if (['admin', 'administrator', 'superadmin', 'owner'].includes(role) || ['admin', 'administrator', 'superadmin', 'owner'].includes(acct) || userProfile.isAdmin === true) {
      return true;
    }
    if (!activeCommunityId) return false;
    const commRole = String(userProfile.communityRoles?.[activeCommunityId]?.role || '').toLowerCase();
    return (
      ['president', 'leader', 'vice-president', 'admin', 'moderator'].includes(commRole) ||
      userProfile.communityRoles?.[activeCommunityId]?.permissions?.hasBackOfficeAccess === true
    );
  }, [userProfile, activeCommunityId]);

  const [surveys, setSurveys] = React.useState<CommunitySurvey[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [tab, setTab] = React.useState<'live' | 'scheduled' | 'closed' | 'mine'>('live');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all');
  const [searchQuery, setSearchQuery] = React.useState('');

  const [posterSurvey, setPosterSurvey] = React.useState<CommunitySurvey | null>(null);
  const [detailSurvey, setDetailSurvey] = React.useState<CommunitySurvey | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);

  // Native survey answers state
  const [answers, setAnswers] = React.useState<Record<string, string | string[] | number>>({});
  const [submittingResponse, setSubmittingResponse] = React.useState(false);

  const loadSurveys = React.useCallback(async () => {
    setLoading(true);
    const res = await listPublicSurveysAction({
      communityId: activeCommunityId || undefined,
      viewerUid: user?.uid,
    });
    if (res.success) {
      setSurveys(res.surveys);
    }
    setLoading(false);
  }, [activeCommunityId, user?.uid]);

  React.useEffect(() => {
    loadSurveys();
  }, [loadSurveys]);

  // Open specific survey when linked via ?id=... (e.g. from QR poster or Home card)
  const linkedSurveyId = searchParams?.get('id');
  React.useEffect(() => {
    if (!linkedSurveyId || surveys.length === 0) return;
    const found = surveys.find((s) => s.id === linkedSurveyId);
    if (found) {
      setDetailSurvey(found);
      setAnswers({});
    }
  }, [linkedSurveyId, surveys]);

  const filteredSurveys = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return surveys.filter((s) => {
      const status = getSurveyLifecycleStatus(s);
      if (tab === 'mine') {
        if (!user?.uid || s.submittedByUid !== user.uid) return false;
      } else {
        if (s.approvalStatus !== 'approved') return false;
        if (status !== tab) return false;
      }
      if (categoryFilter !== 'all' && s.category !== categoryFilter) return false;
      if (q) {
        const hay = `${s.title} ${s.subtitle || ''} ${s.description} ${s.organiserName} ${s.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [surveys, tab, categoryFilter, searchQuery, user?.uid]);

  const counts = React.useMemo(() => {
    let live = 0;
    let scheduled = 0;
    let closed = 0;
    let mine = 0;
    surveys.forEach((s) => {
      if (user?.uid && s.submittedByUid === user.uid) mine += 1;
      if (s.approvalStatus !== 'approved') return;
      const st = getSurveyLifecycleStatus(s);
      if (st === 'live') live += 1;
      else if (st === 'scheduled') scheduled += 1;
      else if (st === 'closed') closed += 1;
    });
    return { live, scheduled, closed, mine };
  }, [surveys, user?.uid]);

  const handleShare = async (survey: CommunitySurvey) => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://www.my-community-hub.co.uk';
    const shareUrl = `${origin}/surveys?id=${encodeURIComponent(survey.id)}`;
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: survey.title,
          text: `${survey.title} — ${survey.audience}. Closes ${formatSurveyDate(survey.endDate)}.`,
          url: shareUrl,
        });
      } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        toast({ title: 'Link Copied', description: 'Survey link copied — share it across your networks!' });
      }
    } catch {
      // User cancelled share dialog
    }
  };

  const handleOpenExternal = (survey: CommunitySurvey) => {
    if (!survey.externalUrl) return;
    recordSurveyMetricAction({ surveyId: survey.id, metric: 'click' }).catch(() => {});
    window.open(survey.externalUrl, '_blank', 'noopener,noreferrer');
  };

  const handleSubmitNative = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailSurvey) return;
    setSubmittingResponse(true);
    const res = await submitNativeSurveyResponseAction({
      surveyId: detailSurvey.id,
      uid: user?.uid,
      answers,
    });
    setSubmittingResponse(false);
    if (res.success) {
      toast({
        title: 'Thank you for taking part!',
        description: 'Your survey response has been recorded.',
      });
      setDetailSurvey(null);
      setAnswers({});
      loadSurveys();
    } else {
      toast({ variant: 'destructive', title: 'Submission Error', description: res.error });
    }
  };

  return (
    <div className="container mx-auto max-w-6xl py-6 px-4 space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl overflow-hidden border-2 border-teal-300/80 dark:border-teal-700/60 shadow-md bg-gradient-to-r from-teal-600 via-sky-600 to-indigo-600 text-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <Badge className="bg-white/20 text-white border-white/30 text-[10px] font-bold uppercase tracking-wider">
              <Sparkles className="h-3 w-3 mr-1" /> Community &amp; Regional Consultations
            </Badge>
            <h1 className="text-2xl sm:text-3xl font-black flex items-center gap-2.5">
              <ClipboardList className="h-7 w-7 text-teal-100 shrink-0" />
              Surveys &amp; Consultations
            </h1>
            <p className="text-sm text-sky-50 leading-relaxed">
              Have your say on local and regional consultations — and download print-ready A4 QR posters to share in shop windows, village halls, and community noticeboards.
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-2">
            {user?.uid ? (
              <Button
                onClick={() => setCreateOpen(true)}
                className="bg-white text-teal-800 hover:bg-teal-50 font-bold shadow-md gap-1.5"
              >
                <Plus className="h-4 w-4" />
                {isLeaderForCommunity ? 'Publish a Survey' : 'Submit a Survey'}
              </Button>
            ) : (
              <Badge className="bg-black/25 text-white border-white/20">
                Sign in to submit a survey
              </Badge>
            )}
            <p className="text-[11px] text-sky-100">
              All surveys run for a fixed window and auto-close on their end date.
            </p>
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
          <TabsList className="flex flex-wrap h-auto">
            <TabsTrigger value="live">Live Now ({counts.live})</TabsTrigger>
            <TabsTrigger value="scheduled">Upcoming ({counts.scheduled})</TabsTrigger>
            <TabsTrigger value="closed">Closed ({counts.closed})</TabsTrigger>
            {user?.uid && counts.mine > 0 && (
              <TabsTrigger value="mine">My Submissions ({counts.mine})</TabsTrigger>
            )}
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 sm:w-56">
            <Search className="h-4 w-4 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Search surveys..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 h-9 text-xs"
            />
          </div>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-44 h-9 text-xs">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {SURVEY_CATEGORIES.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Survey Cards Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-7 w-7 animate-spin text-teal-600" />
        </div>
      ) : filteredSurveys.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-14 text-center space-y-3">
            <ClipboardList className="h-10 w-10 text-teal-600/60 mx-auto" />
            <h3 className="text-lg font-bold">No surveys found in this view</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              {tab === 'live'
                ? 'There are no active surveys right now. Local groups, councils, or residents can submit one anytime.'
                : 'Try switching tabs or clearing your search filter.'}
            </p>
            {user?.uid && (
              <Button onClick={() => setCreateOpen(true)} className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5">
                <Plus className="h-4 w-4" /> Submit a Survey
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {filteredSurveys.map((survey) => {
            const status = getSurveyLifecycleStatus(survey);
            const daysLeft = getDaysRemaining(survey.endDate);
            const alreadyResponded = Boolean(user?.uid && survey.respondedUids?.includes(user.uid));

            return (
              <Card
                key={survey.id}
                className="flex flex-col overflow-hidden border-t-4 border-t-teal-600 shadow-sm hover:shadow-md transition-shadow"
              >
                <CardHeader className="pb-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        className={
                          survey.scope === 'regional'
                            ? 'bg-indigo-600 text-white text-[10px]'
                            : 'bg-teal-600 text-white text-[10px]'
                        }
                      >
                        {survey.scope === 'regional' ? (
                          <>
                            <Globe className="h-3 w-3 mr-1" />
                            {survey.regionalNetworkName || 'Regional'}
                          </>
                        ) : (
                          survey.communityName || 'Local Community'
                        )}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {survey.category}
                      </Badge>
                      {survey.approvalStatus === 'pending' && (
                        <Badge className="bg-amber-500 text-slate-950 text-[10px]">Pending Leader Approval</Badge>
                      )}
                      {survey.approvalStatus === 'declined' && (
                        <Badge variant="destructive" className="text-[10px]">Declined</Badge>
                      )}
                    </div>

                    {status === 'live' && (
                      <Badge
                        variant="secondary"
                        className={`text-[10px] font-bold ${
                          daysLeft <= 5
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                        }`}
                      >
                        {daysLeft <= 0 ? 'Closes Today' : `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`}
                      </Badge>
                    )}
                    {status === 'closed' && (
                      <Badge variant="secondary" className="text-[10px]">Closed</Badge>
                    )}
                    {status === 'scheduled' && (
                      <Badge variant="secondary" className="text-[10px]">
                        Opens {formatSurveyDate(survey.startDate)}
                      </Badge>
                    )}
                  </div>

                  <CardTitle className="text-lg font-extrabold leading-snug">{survey.title}</CardTitle>
                  {survey.subtitle && (
                    <CardDescription className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                      {survey.subtitle}
                    </CardDescription>
                  )}
                </CardHeader>

                <CardContent className="flex-1 space-y-3 text-xs">
                  {survey.posterImageUrl && (
                    <div
                      onClick={() => setPosterSurvey(survey)}
                      className="cursor-pointer rounded-xl border overflow-hidden bg-muted/30 max-h-48 flex items-center justify-center group relative"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={survey.posterImageUrl}
                        alt={survey.title}
                        className="w-full h-48 object-contain bg-muted/40 group-hover:scale-[1.02] transition-transform"
                      />
                      <span className="absolute bottom-2 right-2 bg-black/70 text-white text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1">
                        <Printer className="h-3 w-3" /> View / Download Poster
                      </span>
                    </div>
                  )}

                  <p className="text-muted-foreground leading-relaxed line-clamp-3">{survey.description}</p>

                  <div className="rounded-lg bg-muted/40 p-2.5 space-y-1.5 text-[11px]">
                    <p className="flex items-center gap-1.5 font-semibold text-foreground">
                      <Users className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                      {survey.audience}
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {survey.estimatedMinutes}
                      </span>
                      {survey.isAnonymous && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                          <ShieldCheck className="h-3 w-3" /> Anonymous
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" /> Closes {formatSurveyDate(survey.endDate)}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Organised by <strong className="text-foreground">{survey.organiserName}</strong>
                    </p>
                  </div>

                  {survey.approvalStatus === 'declined' && survey.declineReason && (
                    <div className="rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 p-2.5 text-rose-800 dark:text-rose-200">
                      <strong>Leader note:</strong> {survey.declineReason}
                    </div>
                  )}
                </CardContent>

                <CardFooter className="pt-2 border-t flex flex-wrap gap-2 justify-between items-center">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => {
                        setDetailSurvey(survey);
                        setAnswers({});
                      }}
                      className="bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs gap-1.5"
                    >
                      {alreadyResponded ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Completed (View)
                        </>
                      ) : status === 'live' ? (
                        <>
                          <FileCheck2 className="h-3.5 w-3.5" /> Take Part
                        </>
                      ) : (
                        'View Details'
                      )}
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPosterSurvey(survey)}
                      className="text-xs font-semibold gap-1.5"
                    >
                      <Printer className="h-3.5 w-3.5 text-teal-600" /> Poster / QR
                    </Button>
                  </div>

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleShare(survey)}
                    className="text-xs gap-1 text-muted-foreground"
                  >
                    <Share2 className="h-3.5 w-3.5" /> Share
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Interactive Survey Detail / Take-Part Dialog */}
      <Dialog open={Boolean(detailSurvey)} onOpenChange={(o) => !o && setDetailSurvey(null)}>
        {detailSurvey && (
          <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
            <DialogHeader>
              <div className="flex flex-wrap gap-1.5 mb-1">
                <Badge className={detailSurvey.scope === 'regional' ? 'bg-indigo-600 text-white' : 'bg-teal-600 text-white'}>
                  {detailSurvey.scope === 'regional'
                    ? detailSurvey.regionalNetworkName || 'Regional'
                    : detailSurvey.communityName || 'Local Community'}
                </Badge>
                <Badge variant="outline">{detailSurvey.category}</Badge>
                {detailSurvey.isAnonymous && (
                  <Badge variant="secondary" className="text-emerald-700 dark:text-emerald-300">
                    <ShieldCheck className="h-3 w-3 mr-1" /> Anonymous
                  </Badge>
                )}
              </div>
              <DialogTitle className="text-xl font-black leading-snug">{detailSurvey.title}</DialogTitle>
              <DialogDescription className="text-xs">
                Organised by <strong>{detailSurvey.organiserName}</strong> • Takes {detailSurvey.estimatedMinutes} • Runs{' '}
                {formatSurveyDate(detailSurvey.startDate)} to {formatSurveyDate(detailSurvey.endDate)}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 text-sm">
              <p className="text-muted-foreground whitespace-pre-line leading-relaxed">
                {detailSurvey.description}
              </p>

              {detailSurvey.keyPoints && detailSurvey.keyPoints.length > 0 && (
                <div className="rounded-xl border bg-muted/30 p-4 space-y-2">
                  <p className="font-bold text-xs uppercase tracking-wider text-teal-700 dark:text-teal-300">
                    What this survey is seeking to understand
                  </p>
                  <ul className="list-disc pl-5 space-y-1 text-xs text-foreground">
                    {detailSurvey.keyPoints.map((pt, idx) => (
                      <li key={idx}>{pt}</li>
                    ))}
                  </ul>
                </div>
              )}

              {detailSurvey.organiserContact && (
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-teal-600" />
                  Further information: <strong className="text-foreground">{detailSurvey.organiserContact}</strong>
                </p>
              )}

              {/* External vs Native Interactive Form */}
              {detailSurvey.mode === 'external' ? (
                <div className="rounded-xl border-2 border-teal-200 dark:border-teal-800 bg-teal-50/40 dark:bg-teal-950/20 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 text-xs">
                    <p className="font-bold text-foreground">Official Online Survey</p>
                    <p className="text-muted-foreground">
                      Opens the organiser&apos;s survey form in a new tab.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPosterSurvey(detailSurvey)}
                      className="gap-1.5"
                    >
                      <Printer className="h-4 w-4 text-teal-600" /> Download Poster
                    </Button>
                    {getSurveyLifecycleStatus(detailSurvey) === 'live' && detailSurvey.externalUrl && (
                      <Button
                        size="sm"
                        onClick={() => handleOpenExternal(detailSurvey)}
                        className="bg-teal-600 hover:bg-teal-700 text-white font-bold gap-1.5"
                      >
                        Take Survey Online <ExternalLink className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ) : getSurveyLifecycleStatus(detailSurvey) !== 'live' ? (
                <div className="rounded-xl border bg-muted/40 p-4 text-xs text-center text-muted-foreground">
                  This survey is currently <strong>{getSurveyLifecycleStatus(detailSurvey)}</strong> and is not accepting responses.
                </div>
              ) : user?.uid && detailSurvey.respondedUids?.includes(user.uid) ? (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 text-xs flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  You have already submitted your response to this survey. Thank you!
                </div>
              ) : (
                <form onSubmit={handleSubmitNative} className="space-y-4 rounded-xl border p-4 bg-muted/20">
                  <p className="font-bold text-xs uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    Complete Survey Below
                  </p>
                  {(detailSurvey.questions || []).map((q, idx) => (
                    <div key={q.id} className="space-y-2 rounded-lg border bg-background p-3.5">
                      <Label className="font-bold text-xs block">
                        {idx + 1}. {q.prompt} {q.required && <span className="text-rose-600">*</span>}
                      </Label>

                      {q.type === 'single_choice' && (
                        <RadioGroup
                          value={String(answers[q.id] || '')}
                          onValueChange={(v) => setAnswers((prev) => ({ ...prev, [q.id]: v }))}
                          className="space-y-1.5"
                        >
                          {(q.options || []).map((opt) => (
                            <div key={opt} className="flex items-center space-x-2">
                              <RadioGroupItem value={opt} id={`${q.id}-${opt}`} />
                              <Label htmlFor={`${q.id}-${opt}`} className="text-xs font-normal cursor-pointer">
                                {opt}
                              </Label>
                            </div>
                          ))}
                        </RadioGroup>
                      )}

                      {q.type === 'multi_choice' && (
                        <div className="space-y-1.5">
                          {(q.options || []).map((opt) => {
                            const selected = Array.isArray(answers[q.id])
                              ? (answers[q.id] as string[]).includes(opt)
                              : false;
                            return (
                              <div key={opt} className="flex items-center space-x-2">
                                <Checkbox
                                  id={`${q.id}-${opt}`}
                                  checked={selected}
                                  onCheckedChange={(checked) => {
                                    setAnswers((prev) => {
                                      const cur = Array.isArray(prev[q.id]) ? [...(prev[q.id] as string[])] : [];
                                      if (checked) cur.push(opt);
                                      else {
                                        const i = cur.indexOf(opt);
                                        if (i >= 0) cur.splice(i, 1);
                                      }
                                      return { ...prev, [q.id]: cur };
                                    });
                                  }}
                                />
                                <Label htmlFor={`${q.id}-${opt}`} className="text-xs font-normal cursor-pointer">
                                  {opt}
                                </Label>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {q.type === 'rating' && (
                        <div className="flex items-center gap-1.5">
                          {[1, 2, 3, 4, 5].map((num) => {
                            const active = Number(answers[q.id] || 0) >= num;
                            return (
                              <button
                                key={num}
                                type="button"
                                onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: num }))}
                                className="p-1"
                                aria-label={`Rate ${num} out of 5`}
                              >
                                <Star
                                  className={`h-6 w-6 ${
                                    active ? 'fill-amber-400 text-amber-500' : 'text-muted-foreground'
                                  }`}
                                />
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {q.type === 'text' && (
                        <Textarea
                          rows={2}
                          placeholder="Type your response..."
                          value={String(answers[q.id] || '')}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                        />
                      )}
                    </div>
                  ))}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPosterSurvey(detailSurvey)}
                      className="gap-1.5"
                    >
                      <Printer className="h-4 w-4 text-teal-600" /> Download Poster
                    </Button>
                    <Button
                      type="submit"
                      disabled={submittingResponse}
                      className="bg-teal-600 hover:bg-teal-700 text-white font-bold gap-1.5"
                    >
                      {submittingResponse && <Loader2 className="h-4 w-4 animate-spin" />}
                      Submit Survey Response
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </DialogContent>
        )}
      </Dialog>

      {/* Printable Poster Modal */}
      <SurveyPosterModal
        survey={posterSurvey}
        open={Boolean(posterSurvey)}
        onOpenChange={(o) => !o && setPosterSurvey(null)}
      />

      {/* Submit / Publish Survey Modal */}
      {user?.uid && (
        <CreateSurveyDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          uid={user.uid}
          scope="community"
          communityId={activeCommunityId}
          communityName={communityDoc?.name}
          autoApproves={isLeaderForCommunity}
          onCreated={loadSurveys}
        />
      )}
    </div>
  );
}

export default function SurveysPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-7 w-7 animate-spin text-teal-600" />
        </div>
      }
    >
      <SurveysPageInner />
    </React.Suspense>
  );
}
