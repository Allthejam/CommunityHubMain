'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Award,
  Brain,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Trash2,
  ArrowRight,
  MapPin,
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import {
  getUserCognitiveCertificatesAction,
  toggleCognitiveCertificatePrivacyAction,
  deleteCognitiveCertificateAction,
  type SavedCognitiveCertificate,
} from '@/lib/actions/cognitiveAssessmentActions';
import {
  downloadCognitiveCertificatePng,
  getCertificateVerifyUrl,
  renderQrToCanvas,
} from '@/lib/cognitive-certificate-export';

function CertificateQrThumb({ certId }: { certId: string }) {
  const ref = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    if (ref.current) {
      renderQrToCanvas(ref.current, getCertificateVerifyUrl(certId), 76);
    }
  }, [certId]);

  return (
    <div className="flex flex-col items-center bg-white p-2 rounded-xl border border-slate-200 shrink-0">
      <canvas ref={ref} width={76} height={76} className="rounded" />
      <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mt-1">
        Verify QR
      </span>
    </div>
  );
}

export function ProfileCertificatesCard({
  targetUserId,
  viewerUserId,
  isOwner,
}: {
  targetUserId: string;
  viewerUserId?: string | null;
  isOwner: boolean;
}) {
  const { toast } = useToast();
  const [certificates, setCertificates] = React.useState<SavedCognitiveCertificate[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busyCertId, setBusyCertId] = React.useState<string | null>(null);

  const loadCertificates = React.useCallback(async () => {
    if (!targetUserId) return;
    setLoading(true);
    const res = await getUserCognitiveCertificatesAction({
      targetUserId,
      viewerUserId: viewerUserId || null,
    });
    if (res.success) {
      setCertificates(res.certificates);
    }
    setLoading(false);
  }, [targetUserId, viewerUserId]);

  React.useEffect(() => {
    loadCertificates();
  }, [loadCertificates]);

  if (!isOwner && !loading && certificates.length === 0) {
    return null;
  }

  const handleTogglePrivacy = async (cert: SavedCognitiveCertificate) => {
    if (!viewerUserId) return;
    setBusyCertId(cert.certId);
    const nextPrivate = !cert.isPrivate;
    const res = await toggleCognitiveCertificatePrivacyAction({
      certId: cert.certId,
      userId: viewerUserId,
      isPrivate: nextPrivate,
    });
    setBusyCertId(null);
    if (res.success) {
      setCertificates((prev) =>
        prev.map((c) => (c.certId === cert.certId ? { ...c, isPrivate: nextPrivate } : c))
      );
      toast({
        title: nextPrivate ? 'Certificate set to Private' : 'Certificate shown on Public Profile',
        description: nextPrivate
          ? 'Only you can see this certificate on your profile.'
          : 'Visitors viewing your profile can now see this certificate.',
      });
    } else {
      toast({
        title: 'Could not update visibility',
        description: res.error,
        variant: 'destructive',
      });
    }
  };

  const handleDelete = async (certId: string) => {
    if (!viewerUserId) return;
    setBusyCertId(certId);
    const res = await deleteCognitiveCertificateAction({
      certId,
      userId: viewerUserId,
    });
    setBusyCertId(null);
    if (res.success) {
      setCertificates((prev) => prev.filter((c) => c.certId !== certId));
      toast({ title: 'Certificate removed from profile' });
    } else {
      toast({
        title: 'Could not delete certificate',
        description: res.error,
        variant: 'destructive',
      });
    }
  };

  return (
    <Card id="certificates" className="scroll-mt-20">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Award className="h-6 w-6 text-indigo-600" />
            {isOwner ? 'My Certificates & Cognitive Benchmarks' : 'Certificates & Achievements'}
          </CardTitle>
          <CardDescription>
            {isOwner
              ? 'Official certificates earned in Community Hub Brain Teasers. Private by default unless you choose to display them.'
              : 'Verified certificates shared publicly by this member.'}
          </CardDescription>
        </div>

        {isOwner && (
          <Button asChild size="sm" variant="outline" className="shrink-0 font-semibold">
            <Link href="/timewaisters?game=cognitive">
              <Brain className="mr-1.5 h-4 w-4 text-indigo-600" />
              {certificates.length > 0 ? 'Take Assessment Again' : 'Take IQ Assessment'}
            </Link>
          </Button>
        )}
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="flex justify-center items-center h-28">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : certificates.length === 0 ? (
          <div className="rounded-xl border border-dashed bg-muted/20 p-6 text-center space-y-3">
            <Brain className="h-9 w-9 text-indigo-600 mx-auto" />
            <div>
              <p className="font-bold text-sm">No Certificates Earned Yet</p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1">
                Complete the free 36-question Community Cognitive Assessment in Time Wasters to save
                your verifiable IQ certificate here and help unlock your community&apos;s live
                average!
              </p>
            </div>
            <Button asChild size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-white">
              <Link href="/timewaisters?game=cognitive">
                Start 36-Question Assessment <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {certificates.map((cert) => (
              <div
                key={cert.certId}
                className="rounded-2xl border-2 border-indigo-200/70 dark:border-indigo-900/70 bg-gradient-to-br from-slate-50 via-white to-indigo-50/40 dark:from-slate-900 dark:via-slate-950 dark:to-indigo-950/20 p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge className="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold">
                        IQ {cert.scaledScore}
                      </Badge>
                      <Badge variant="secondary" className="text-xs font-semibold">
                        {cert.band} &bull; Top {Math.max(1, 100 - cert.percentile)}%
                      </Badge>
                      {isOwner && (
                        <Badge
                          variant="outline"
                          className={
                            cert.isPrivate
                              ? 'text-[11px] border-amber-300 text-amber-800 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300'
                              : 'text-[11px] border-emerald-300 text-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300'
                          }
                        >
                          {cert.isPrivate ? 'Private (Only You)' : 'Public on Profile'}
                        </Badge>
                      )}
                    </div>

                    <h4 className="font-extrabold text-base sm:text-lg">
                      Certificate of Cognitive Assessment &mdash; {cert.userName}
                    </h4>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                        {cert.communityName}
                      </span>
                      <span>Issued: {cert.dateStr}</span>
                      <span className="font-mono font-semibold text-foreground">{cert.certId}</span>
                    </div>

                    {cert.thinkerName && (
                      <p className="text-xs text-indigo-700 dark:text-indigo-300 font-medium pt-0.5">
                        Thinker Match: {cert.thinkerName}
                      </p>
                    )}
                  </div>

                  <CertificateQrThumb certId={cert.certId} />
                </div>

                {/* 3-Stage Mini Bars */}
                <div className="grid grid-cols-3 gap-2.5 pt-1">
                  <div className="rounded-lg bg-background/80 border p-2.5">
                    <div className="text-[10px] font-semibold text-muted-foreground">
                      Fluid Reasoning
                    </div>
                    <div className="text-sm font-extrabold">{cert.pillars.fluidReasoning}/100</div>
                  </div>
                  <div className="rounded-lg bg-background/80 border p-2.5">
                    <div className="text-[10px] font-semibold text-muted-foreground">
                      Visual Processing
                    </div>
                    <div className="text-sm font-extrabold">{cert.pillars.visualProcessing}/100</div>
                  </div>
                  <div className="rounded-lg bg-background/80 border p-2.5">
                    <div className="text-[10px] font-semibold text-muted-foreground">
                      Working Memory
                    </div>
                    <div className="text-sm font-extrabold">{cert.pillars.workingMemory}/100</div>
                  </div>
                </div>

                {/* Action Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs h-8"
                      onClick={async () => {
                        await downloadCognitiveCertificatePng(cert);
                        toast({ title: 'Certificate PNG downloaded!' });
                      }}
                    >
                      <Download className="w-3.5 h-3.5 mr-1.5" />
                      Download PNG
                    </Button>

                    <Button asChild size="sm" variant="outline" className="text-xs h-8">
                      <Link href={`/verify/${cert.certId}`} target="_blank">
                        <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
                        Verify Page
                      </Link>
                    </Button>
                  </div>

                  {isOwner && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busyCertId === cert.certId}
                        onClick={() => handleTogglePrivacy(cert)}
                        className="text-xs h-8"
                      >
                        {cert.isPrivate ? (
                          <>
                            <Eye className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                            Make Public
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5 mr-1.5 text-amber-600" />
                            Make Private
                          </>
                        )}
                      </Button>

                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={busyCertId === cert.certId}
                        onClick={() => handleDelete(cert.certId)}
                        className="h-8 w-8 text-destructive/70 hover:text-destructive"
                        title="Remove certificate"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
