'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ClipboardList,
  Plus,
  Printer,
  CheckCircle2,
  XCircle,
  Trash2,
  Loader2,
  Download,
  ExternalLink,
  Calendar,
  Users,
  BarChart3,
  Clock,
  Globe,
  Sparkles,
  Eye,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import {
  type CommunitySurvey,
  formatSurveyDate,
  getDaysRemaining,
  getSurveyLifecycleStatus,
} from '@/lib/types/surveys';
import {
  listLeaderSurveysAction,
  listRegionalSurveysAction,
  reviewSurveyAction,
  deleteSurveyAction,
  getSurveyResponsesAction,
} from '@/lib/actions/surveyActions';
import { SurveyPosterModal } from '@/components/surveys/survey-poster-modal';
import { CreateSurveyDialog } from '@/components/surveys/create-survey-dialog';

interface SurveysBackofficeManagerProps {
  scope: 'community' | 'regional';
  uid: string;
  communityId?: string;
  communityName?: string;
  regionalNetworkId?: string;
  regionalNetworkName?: string;
  targetCommunityIds?: string[];
}

export function SurveysBackofficeManager({
  scope,
  uid,
  communityId,
  communityName,
  regionalNetworkId,
  regionalNetworkName,
  targetCommunityIds,
}: SurveysBackofficeManagerProps) {
  const { toast } = useToast();
  const [surveys, setSurveys] = React.useState<CommunitySurvey[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [tab, setTab] = React.useState<'pending' | 'active' | 'closed' | 'all'>('all');
  const [createOpen, setCreateOpen] = React.useState(false);
  const [posterSurvey, setPosterSurvey] = React.useState<CommunitySurvey | null>(null);

  const [declineTarget, setDeclineTarget] = React.useState<CommunitySurvey | null>(null);
  const [declineReason, setDeclineReason] = React.useState('');
  const [actioningId, setActioningId] = React.useState<string | null>(null);

  const [resultsSurvey, setResultsSurvey] = React.useState<CommunitySurvey | null>(null);
  const [responses, setResponses] = React.useState<Array<{ id: string; submittedAt: string; answers: Record<string, any> }>>([]);
  const [loadingResults, setLoadingResults] = React.useState(false);

  const loadSurveys = React.useCallback(async () => {
    if (!uid) return;
    if (scope === 'community' && !communityId) return;
    if (scope === 'regional' && !regionalNetworkId) return;

    setLoading(true);
    const res =
      scope === 'regional'
        ? await listRegionalSurveysAction({ regionalNetworkId: regionalNetworkId!, uid })
        : await listLeaderSurveysAction({ communityId: communityId!, uid });

    if (res.success) {
      setSurveys(res.surveys);
      if (res.surveys.some((s) => s.approvalStatus === 'pending')) {
        setTab((prev) => (prev === 'all' ? 'pending' : prev));
      }
    } else if (res.error) {
      toast({ variant: 'destructive', title: 'Could not load surveys', description: res.error });
    }
    setLoading(false);
  }, [scope, uid, communityId, regionalNetworkId, toast]);

  React.useEffect(() => {
    loadSurveys();
  }, [loadSurveys]);

  const stats = React.useMemo(() => {
    let pending = 0;
    let live = 0;
    let totalEngagement = 0;
    let totalPosters = 0;
    surveys.forEach((s) => {
      const st = getSurveyLifecycleStatus(s);
      if (st === 'pending') pending += 1;
      if (st === 'live') live += 1;
      totalEngagement += (s.clicksCount || 0) + (s.responsesCount || 0);
      totalPosters += s.posterDownloadsCount || 0;
    });
    return { pending, live, totalEngagement, totalPosters };
  }, [surveys]);

  const filtered = React.useMemo(() => {
    return surveys.filter((s) => {
      const st = getSurveyLifecycleStatus(s);
      if (tab === 'pending') return st === 'pending';
      if (tab === 'active') return st === 'live' || st === 'scheduled';
      if (tab === 'closed') return st === 'closed' || st === 'declined';
      return true;
    });
  }, [surveys, tab]);

  const handleApprove = async (survey: CommunitySurvey) => {
    setActioningId(survey.id);
    const res = await reviewSurveyAction({
      surveyId: survey.id,
      uid,
      decision: 'approved',
    });
    setActioningId(null);
    if (res.success) {
      toast({
        title: 'Survey Approved & Published',
        description: `"${survey.title}" is now approved for ${survey.startDate} to ${survey.endDate}.`,
      });
      loadSurveys();
    } else {
      toast({ variant: 'destructive', title: 'Approval failed', description: res.error });
    }
  };

  const handleConfirmDecline = async () => {
    if (!declineTarget) return;
    setActioningId(declineTarget.id);
    const res = await reviewSurveyAction({
      surveyId: declineTarget.id,
      uid,
      decision: 'declined',
      declineReason,
    });
    setActioningId(null);
    if (res.success) {
      toast({ title: 'Survey Declined', description: 'The submitter has been notified.' });
      setDeclineTarget(null);
      setDeclineReason('');
      loadSurveys();
    } else {
      toast({ variant: 'destructive', title: 'Error', description: res.error });
    }
  };

  const handleDelete = async (survey: CommunitySurvey) => {
    setActioningId(survey.id);
    const res = await deleteSurveyAction({ surveyId: survey.id, uid });
    setActioningId(null);
    if (res.success) {
      toast({ title: 'Survey Deleted' });
      loadSurveys();
    } else {
      toast({ variant: 'destructive', title: 'Delete failed', description: res.error });
    }
  };

  const handleOpenResults = async (survey: CommunitySurvey) => {
    setResultsSurvey(survey);
    setLoadingResults(true);
    const res = await getSurveyResponsesAction({ surveyId: survey.id, uid });
    setLoadingResults(false);
    if (res.success) {
      setResponses(res.responses);
    } else {
      setResponses([]);
      toast({ variant: 'destructive', title: 'Could not load responses', description: res.error });
    }
  };

  const handleExportCsv = () => {
    if (!resultsSurvey) return;
    const questions = resultsSurvey.questions || [];
    const headers = ['Submitted At', ...questions.map((q) => q.prompt)];
    const escapeCsv = (val: any) => {
      const s = Array.isArray(val) ? val.join('; ') : String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = [
      headers.map(escapeCsv).join(','),
      ...responses.map((r) =>
        [r.submittedAt, ...questions.map((q) => r.answers?.[q.id] ?? '')].map(escapeCsv).join(',')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${resultsSurvey.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-responses.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="container mx-auto max-w-6xl py-6 px-4 space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl overflow-hidden border-2 border-teal-300/80 dark:border-teal-700/60 shadow-md bg-gradient-to-r from-teal-600 via-sky-600 to-indigo-600 text-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <Badge className="bg-white/20 text-white border-white/30 text-[10px] font-bold uppercase tracking-wider">
              <Sparkles className="h-3 w-3 mr-1" />
              {scope === 'regional' ? 'Regional Consultation Manager' : 'Leader Back Office'}
            </Badge>
            <h1 className="text-2xl sm:text-3xl font-black flex items-center gap-2.5">
              <ClipboardList className="h-7 w-7 text-teal-100 shrink-0" />
              {scope === 'regional' ? 'Regional Surveys & Consultations' : 'Surveys & Consultations'}
            </h1>
            <p className="text-sm text-sky-50 leading-relaxed">
              {scope === 'regional'
                ? 'Publish consultations once and share them across every encompassed community in your region — complete with printable A4 QR window posters.'
                : 'Review member-submitted surveys, publish official council or community consultations immediately, track participation, and print A4 QR posters.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" className="bg-white/15 border-white/30 text-white hover:bg-white/25">
              <Link href="/surveys">
                <Eye className="h-4 w-4 mr-1.5" /> Public Surveys Page
              </Link>
            </Button>
            <Button
              onClick={() => setCreateOpen(true)}
              className="bg-white text-teal-800 hover:bg-teal-50 font-bold shadow-md gap-1.5"
            >
              <Plus className="h-4 w-4" /> Publish New Survey
            </Button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-t-4 border-t-amber-500">
          <CardHeader className="pb-1 pt-4">
            <CardDescription className="text-xs font-semibold">Pending Approval</CardDescription>
            <CardTitle className="text-2xl font-black text-amber-600">{stats.pending}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-t-4 border-t-emerald-500">
          <CardHeader className="pb-1 pt-4">
            <CardDescription className="text-xs font-semibold">Live Right Now</CardDescription>
            <CardTitle className="text-2xl font-black text-emerald-600">{stats.live}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-t-4 border-t-sky-500">
          <CardHeader className="pb-1 pt-4">
            <CardDescription className="text-xs font-semibold">Clicks &amp; Responses</CardDescription>
            <CardTitle className="text-2xl font-black text-sky-600">{stats.totalEngagement}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-t-4 border-t-indigo-500">
          <CardHeader className="pb-1 pt-4">
            <CardDescription className="text-xs font-semibold">Poster Downloads</CardDescription>
            <CardTitle className="text-2xl font-black text-indigo-600">{stats.totalPosters}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Filter Tabs */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
        <TabsList>
          <TabsTrigger value="pending" className="gap-1.5">
            Pending Approval
            {stats.pending > 0 && (
              <Badge className="bg-amber-500 text-slate-950 h-5 px-1.5 text-[10px]">{stats.pending}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="active">Live &amp; Scheduled</TabsTrigger>
          <TabsTrigger value="closed">Closed / Declined</TabsTrigger>
          <TabsTrigger value="all">All ({surveys.length})</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Surveys List */}
      {loading ? (
        <div className="flex items-center justify-center py-14">
          <Loader2 className="h-7 w-7 animate-spin text-teal-600" />
        </div>
      ) : filtered.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center space-y-2">
            <ClipboardList className="h-8 w-8 text-muted-foreground mx-auto" />
            <p className="font-bold text-sm">No surveys in this tab</p>
            <p className="text-xs text-muted-foreground">
              Click &ldquo;Publish New Survey&rdquo; to launch a consultation with a printable A4 QR poster.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((survey) => {
            const st = getSurveyLifecycleStatus(survey);
            const daysLeft = getDaysRemaining(survey.endDate);
            const isRegionalReadOnly = scope === 'community' && survey.scope === 'regional';

            return (
              <Card
                key={survey.id}
                className={`border-l-4 ${
                  st === 'pending'
                    ? 'border-l-amber-500'
                    : st === 'live'
                      ? 'border-l-emerald-500'
                      : st === 'scheduled'
                        ? 'border-l-sky-500'
                        : 'border-l-slate-400'
                }`}
              >
                <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {st === 'pending' && (
                        <Badge className="bg-amber-500 text-slate-950 text-[10px] font-bold">
                          Awaiting Approval
                        </Badge>
                      )}
                      {st === 'live' && (
                        <Badge className="bg-emerald-600 text-white text-[10px] font-bold">
                          Live ({daysLeft <= 0 ? 'Closes Today' : `${daysLeft}d left`})
                        </Badge>
                      )}
                      {st === 'scheduled' && (
                        <Badge className="bg-sky-600 text-white text-[10px] font-bold">
                          Scheduled ({formatSurveyDate(survey.startDate)})
                        </Badge>
                      )}
                      {st === 'closed' && <Badge variant="secondary" className="text-[10px]">Closed</Badge>}
                      {st === 'declined' && <Badge variant="destructive" className="text-[10px]">Declined</Badge>}

                      <Badge variant="outline" className="text-[10px]">
                        {survey.mode === 'external' ? 'External Link' : `Built-in (${survey.questions?.length || 0} Qs)`}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">{survey.category}</Badge>
                      {survey.scope === 'regional' && (
                        <Badge className="bg-indigo-600 text-white text-[10px]">
                          <Globe className="h-3 w-3 mr-1" /> Regional
                        </Badge>
                      )}
                    </div>

                    <h3 className="font-bold text-base text-foreground">{survey.title}</h3>
                    <p className="text-xs text-muted-foreground line-clamp-2">{survey.description}</p>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground pt-1">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3" /> Organiser: <strong className="text-foreground">{survey.organiserName}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" /> {formatSurveyDate(survey.startDate)} → {formatSurveyDate(survey.endDate)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> Submitted by {survey.submittedByName}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-300">
                        <BarChart3 className="h-3 w-3" />
                        {survey.mode === 'external'
                          ? `${survey.clicksCount} clicks`
                          : `${survey.responsesCount} responses`}
                        {' • '}
                        {survey.posterDownloadsCount} poster downloads
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {st === 'pending' && !isRegionalReadOnly && (
                      <>
                        <Button
                          size="sm"
                          disabled={actioningId === survey.id}
                          onClick={() => handleApprove(survey)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1 text-xs"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Publish
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={actioningId === survey.id}
                          onClick={() => {
                            setDeclineTarget(survey);
                            setDeclineReason('');
                          }}
                          className="text-rose-600 border-rose-200 hover:bg-rose-50 gap-1 text-xs"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Decline
                        </Button>
                      </>
                    )}

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPosterSurvey(survey)}
                      className="text-xs gap-1.5"
                    >
                      <Printer className="h-3.5 w-3.5 text-teal-600" /> Poster / QR
                    </Button>

                    {survey.mode === 'native' && !isRegionalReadOnly && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenResults(survey)}
                        className="text-xs gap-1.5"
                      >
                        <BarChart3 className="h-3.5 w-3.5 text-indigo-600" /> Results ({survey.responsesCount})
                      </Button>
                    )}

                    {survey.mode === 'external' && survey.externalUrl && (
                      <Button
                        size="sm"
                        variant="ghost"
                        asChild
                        className="text-xs gap-1"
                      >
                        <a href={survey.externalUrl} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="h-3.5 w-3.5" /> Link
                        </a>
                      </Button>
                    )}

                    {!isRegionalReadOnly && (
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={actioningId === survey.id}
                        onClick={() => handleDelete(survey)}
                        className="h-8 w-8 text-muted-foreground hover:text-rose-600"
                        title="Delete survey"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Decline Modal */}
      <Dialog open={Boolean(declineTarget)} onOpenChange={(o) => !o && setDeclineTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Decline Survey Submission</DialogTitle>
            <DialogDescription>
              Optionally include a brief reason so {declineTarget?.submittedByName} knows why it was declined.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="decline-reason">Reason (Optional)</Label>
            <Input
              id="decline-reason"
              placeholder="e.g. Link is broken or outside our community area"
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeclineTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleConfirmDecline} disabled={Boolean(actioningId)}>
              Decline Survey
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Native Results Modal */}
      <Dialog open={Boolean(resultsSurvey)} onOpenChange={(o) => !o && setResultsSurvey(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-indigo-600" />
              Survey Results — {resultsSurvey?.title}
            </DialogTitle>
            <DialogDescription>
              {responses.length} total anonymous response{responses.length === 1 ? '' : 's'} collected.
            </DialogDescription>
          </DialogHeader>

          {loadingResults ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          ) : responses.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No responses submitted yet.</p>
          ) : (
            <div className="space-y-4">
              {(resultsSurvey?.questions || []).map((q, idx) => {
                const counts = new Map<string, number>();
                const textReplies: string[] = [];
                responses.forEach((r) => {
                  const v = r.answers?.[q.id];
                  if (v === undefined || v === null || v === '') return;
                  if (q.type === 'text') {
                    textReplies.push(String(v));
                  } else if (Array.isArray(v)) {
                    v.forEach((item) => counts.set(String(item), (counts.get(String(item)) || 0) + 1));
                  } else {
                    counts.set(String(v), (counts.get(String(v)) || 0) + 1);
                  }
                });
                return (
                  <div key={q.id} className="rounded-xl border p-3.5 space-y-2 text-xs">
                    <p className="font-bold text-sm">
                      {idx + 1}. {q.prompt}
                    </p>
                    {q.type === 'text' ? (
                      <ul className="space-y-1 max-h-40 overflow-y-auto list-disc pl-5 text-muted-foreground">
                        {textReplies.map((t, i) => (
                          <li key={i}>{t}</li>
                        ))}
                      </ul>
                    ) : (
                      <div className="space-y-1.5">
                        {Array.from(counts.entries())
                          .sort((a, b) => b[1] - a[1])
                          .map(([label, count]) => {
                            const pct = Math.round((count / Math.max(1, responses.length)) * 100);
                            return (
                              <div key={label} className="space-y-0.5">
                                <div className="flex justify-between font-medium">
                                  <span>{q.type === 'rating' ? `${label} / 5 Stars` : label}</span>
                                  <span>
                                    {count} ({pct}%)
                                  </span>
                                </div>
                                <div className="h-2 rounded-full bg-muted overflow-hidden">
                                  <div
                                    className="h-full bg-indigo-600 rounded-full"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setResultsSurvey(null)}>Close</Button>
            {responses.length > 0 && (
              <Button onClick={handleExportCsv} className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5">
                <Download className="h-4 w-4" /> Export CSV
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Poster Modal */}
      <SurveyPosterModal
        survey={posterSurvey}
        open={Boolean(posterSurvey)}
        onOpenChange={(o) => !o && setPosterSurvey(null)}
      />

      {/* Create Survey Modal (Auto-Approved) */}
      <CreateSurveyDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        uid={uid}
        scope={scope}
        communityId={communityId}
        communityName={communityName}
        regionalNetworkId={regionalNetworkId}
        regionalNetworkName={regionalNetworkName}
        targetCommunityIds={targetCommunityIds}
        autoApproves={true}
        onCreated={loadSurveys}
      />
    </div>
  );
}
