'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ClipboardList,
  Printer,
  ArrowRight,
  Calendar,
  Clock,
  Globe,
  ShieldCheck,
  Plus,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  type CommunitySurvey,
  formatSurveyDate,
  getDaysRemaining,
  getSurveyLifecycleStatus,
} from '@/lib/types/surveys';
import { listPublicSurveysAction } from '@/lib/actions/surveyActions';
import { SurveyPosterModal } from '@/components/surveys/survey-poster-modal';

export function HomeSurveysCard({ communityId }: { communityId?: string | null }) {
  const [surveys, setSurveys] = React.useState<CommunitySurvey[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [posterSurvey, setPosterSurvey] = React.useState<CommunitySurvey | null>(null);

  React.useEffect(() => {
    let active = true;
    listPublicSurveysAction({ communityId: communityId || undefined })
      .then((res) => {
        if (!active) return;
        if (res.success) {
          const live = res.surveys.filter(
            (s) => s.approvalStatus === 'approved' && getSurveyLifecycleStatus(s) === 'live'
          );
          setSurveys(live.slice(0, 3));
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [communityId]);

  return (
    <>
      <Card id="section-surveys" className="border-t-4 border-t-teal-600 shadow-sm overflow-hidden">
        <CardHeader className="pb-3 bg-gradient-to-r from-teal-50/80 via-sky-50/50 to-transparent dark:from-teal-950/30 dark:via-sky-950/20">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-teal-600 text-white shadow-xs">
                <ClipboardList className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-base sm:text-lg font-extrabold">
                  Surveys &amp; Consultations
                </CardTitle>
                <CardDescription className="text-xs">
                  Active local &amp; regional consultations with printable window posters
                </CardDescription>
              </div>
            </div>
            <Badge className="bg-teal-600 text-white text-[10px] font-bold">
              {loading ? '...' : `${surveys.length} Live`}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="pt-4 space-y-3">
          {loading ? (
            <div className="h-20 rounded-xl bg-muted/40 animate-pulse" />
          ) : surveys.length === 0 ? (
            <div className="rounded-xl border border-dashed border-teal-300/70 bg-teal-50/30 dark:bg-teal-950/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs">
                <p className="font-bold text-foreground">No active surveys right now</p>
                <p className="text-muted-foreground">
                  Running a council consultation or local community survey? Submit one with a printable QR poster.
                </p>
              </div>
              <Button asChild size="sm" className="bg-teal-600 hover:bg-teal-700 text-white font-bold shrink-0 gap-1">
                <Link href="/surveys">
                  <Plus className="h-3.5 w-3.5" /> Submit a Survey
                </Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {surveys.map((survey) => {
                const daysLeft = getDaysRemaining(survey.endDate);
                return (
                  <div
                    key={survey.id}
                    className="rounded-xl border border-teal-200/80 dark:border-teal-800/50 bg-background p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-teal-400 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {survey.scope === 'regional' && (
                          <Badge className="bg-indigo-600 text-white text-[10px]">
                            <Globe className="h-2.5 w-2.5 mr-1" />
                            {survey.regionalNetworkName || 'Regional'}
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-[10px]">
                          {survey.category}
                        </Badge>
                        <Badge
                          variant="secondary"
                          className={`text-[10px] font-bold ${
                            daysLeft <= 5
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                          }`}
                        >
                          {daysLeft <= 0 ? 'Closes Today' : `${daysLeft}d left`}
                        </Badge>
                      </div>
                      <h4 className="font-bold text-sm text-foreground leading-snug">
                        {survey.title}
                      </h4>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {survey.estimatedMinutes}
                        </span>
                        {survey.isAnonymous && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                            <ShieldCheck className="h-3 w-3" /> Anonymous
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" /> Closes {formatSurveyDate(survey.endDate)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setPosterSurvey(survey)}
                        className="h-8 text-xs font-semibold gap-1"
                      >
                        <Printer className="h-3.5 w-3.5 text-teal-600" /> Poster
                      </Button>
                      <Button
                        asChild
                        size="sm"
                        className="h-8 text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white gap-1"
                      >
                        <Link href={`/surveys?id=${encodeURIComponent(survey.id)}`}>
                          Take Part <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>

        <CardFooter className="pt-2 pb-3 border-t flex justify-between items-center">
          <span className="text-[11px] text-muted-foreground">
            Printable A4 QR posters included for every consultation
          </span>
          <Button asChild variant="link" size="sm" className="text-xs font-bold text-teal-700 dark:text-teal-300 px-0 gap-1">
            <Link href="/surveys">
              All Surveys &amp; Submit <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </CardFooter>
      </Card>

      <SurveyPosterModal
        survey={posterSurvey}
        open={Boolean(posterSurvey)}
        onOpenChange={(o) => !o && setPosterSurvey(null)}
      />
    </>
  );
}
