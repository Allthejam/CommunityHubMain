import Link from 'next/link';
import type { Metadata } from 'next';
import { CheckCircle2, ShieldAlert, Brain, ArrowRight, Award, MapPin, Calendar } from 'lucide-react';
import { getCertificateForVerificationAction } from '@/lib/actions/cognitiveAssessmentActions';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export const metadata: Metadata = {
  title: 'Verify Cognitive Assessment Certificate | My Community Hub',
  description:
    'Verify an official 36-question Community Cognitive Assessment Certificate issued on My Community Hub.',
};

export default async function VerifyCognitiveCertificatePage({
  params,
}: {
  params: Promise<{ certId: string }>;
}) {
  const { certId } = await params;
  const res = await getCertificateForVerificationAction(certId);
  const cert = res.certificate;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-10 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Top Brand Header */}
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-sm sm:text-base tracking-tight">
                My Community Hub
              </div>
              <div className="text-[11px] text-muted-foreground">
                Official Certificate Verification
              </div>
            </div>
          </Link>

          <Button asChild variant="outline" size="sm">
            <Link href="/timewaisters?game=cognitive">Take the 36-Q Test Free</Link>
          </Button>
        </div>

        {!res.success || !cert ? (
          <div className="rounded-2xl border bg-card p-8 text-center space-y-4 shadow-xs">
            <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
            <h1 className="text-2xl font-extrabold">Certificate Not Found</h1>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              We could not find an official My Community Hub Cognitive Assessment certificate matching
              ID <span className="font-mono font-bold text-foreground">{certId}</span>.
            </p>
            <Button asChild className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold">
              <Link href="/timewaisters?game=cognitive">
                Try the Free 36-Question Assessment <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        ) : (
          <div className="rounded-2xl border bg-card shadow-sm overflow-hidden">
            {/* Verified Banner */}
            <div className="bg-gradient-to-r from-emerald-600 to-teal-700 px-6 py-5 text-white flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-6 h-6 shrink-0" />
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                    Authentic Record Verified
                  </div>
                  <h1 className="text-lg sm:text-xl font-extrabold">
                    Certificate ID: <span className="font-mono">{cert.certId}</span>
                  </h1>
                </div>
              </div>
              <Badge className="bg-white/20 hover:bg-white/25 text-white border-0">
                36-Question Benchmark
              </Badge>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              <div className="border-4 border-double border-indigo-200 dark:border-indigo-800 rounded-2xl p-6 text-center space-y-3 bg-gradient-to-br from-slate-50 via-white to-indigo-50/40 dark:from-slate-900 dark:via-slate-950 dark:to-indigo-950/30">
                <div className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600 dark:text-indigo-400">
                  Certificate of Cognitive Assessment
                </div>
                <div className="text-xs text-muted-foreground uppercase">Awarded To</div>
                <div className="text-2xl sm:text-3xl font-extrabold">{cert.displayRecipient}</div>

                <div className="inline-flex items-baseline gap-2.5 bg-indigo-600 text-white px-5 py-2 rounded-xl">
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-200">
                    Scaled IQ
                  </span>
                  <span className="text-3xl font-extrabold">{cert.scaledScore}</span>
                </div>

                <div className="text-sm font-semibold text-muted-foreground">
                  {cert.band} &bull; Top {Math.max(1, 100 - cert.percentile)}% (Better than{' '}
                  {cert.percentile}% of test-takers)
                </div>

                <div className="flex flex-wrap items-center justify-center gap-4 pt-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                    Community: <strong className="text-foreground">{cert.communityName}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                    Issued: <strong className="text-foreground">{cert.dateStr}</strong>
                  </span>
                </div>
              </div>

              {/* 3-Stage Blueprint */}
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-indigo-600" />
                  Verified 3-Stage Cognitive Blueprint
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="border rounded-xl p-3.5">
                    <div className="text-xs text-muted-foreground font-semibold">
                      Fluid Reasoning
                    </div>
                    <div className="text-xl font-extrabold mt-0.5">
                      {cert.pillars.fluidReasoning}
                      <span className="text-xs text-muted-foreground font-normal">/100</span>
                    </div>
                    <div className="w-full h-1.5 bg-muted rounded-full mt-2 overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 rounded-full"
                        style={{ width: `${cert.pillars.fluidReasoning}%` }}
                      />
                    </div>
                  </div>
                  <div className="border rounded-xl p-3.5">
                    <div className="text-xs text-muted-foreground font-semibold">
                      Visual Processing
                    </div>
                    <div className="text-xl font-extrabold mt-0.5">
                      {cert.pillars.visualProcessing}
                      <span className="text-xs text-muted-foreground font-normal">/100</span>
                    </div>
                    <div className="w-full h-1.5 bg-muted rounded-full mt-2 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${cert.pillars.visualProcessing}%` }}
                      />
                    </div>
                  </div>
                  <div className="border rounded-xl p-3.5">
                    <div className="text-xs text-muted-foreground font-semibold">
                      Working Memory
                    </div>
                    <div className="text-xl font-extrabold mt-0.5">
                      {cert.pillars.workingMemory}
                      <span className="text-xs text-muted-foreground font-normal">/100</span>
                    </div>
                    <div className="w-full h-1.5 bg-muted rounded-full mt-2 overflow-hidden">
                      <div
                        className="h-full bg-amber-500 rounded-full"
                        style={{ width: `${cert.pillars.workingMemory}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Viral CTA */}
              <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base">
                    Want to benchmark your own mind and represent your town?
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    100% free &bull; No paywalls &bull; Help unlock your local community&apos;s live
                    average.
                  </p>
                </div>
                <Button
                  asChild
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold shrink-0"
                >
                  <Link href="/timewaisters?game=cognitive">
                    Take the Test <ArrowRight className="ml-1.5 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
