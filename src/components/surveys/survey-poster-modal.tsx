'use client';

import * as React from 'react';
import QRCode from 'qrcode';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Download,
  Printer,
  QrCode as QrCodeIcon,
  FileImage,
  Clock,
  ShieldCheck,
  Users,
  Calendar,
  ExternalLink,
} from 'lucide-react';
import {
  type CommunitySurvey,
  type PosterAccentTheme,
  formatSurveyDate,
} from '@/lib/types/surveys';
import { recordSurveyMetricAction } from '@/lib/actions/surveyActions';

const THEME_STYLES: Record<
  PosterAccentTheme,
  {
    headerGrad: string;
    pillBg: string;
    accentText: string;
    ctaBg: string;
    border: string;
    hexPrimary: string;
    hexSecondary: string;
    hexCta: string;
  }
> = {
  teal: {
    headerGrad: 'from-sky-600 via-teal-600 to-cyan-700',
    pillBg: 'bg-teal-50 text-teal-900 border-teal-200',
    accentText: 'text-teal-700',
    ctaBg: 'bg-indigo-900 text-white',
    border: 'border-teal-300',
    hexPrimary: '#0284c7',
    hexSecondary: '#0f766e',
    hexCta: '#312e81',
  },
  indigo: {
    headerGrad: 'from-indigo-600 via-blue-600 to-violet-700',
    pillBg: 'bg-indigo-50 text-indigo-900 border-indigo-200',
    accentText: 'text-indigo-700',
    ctaBg: 'bg-slate-900 text-white',
    border: 'border-indigo-300',
    hexPrimary: '#4f46e5',
    hexSecondary: '#6d28d9',
    hexCta: '#0f172a',
  },
  emerald: {
    headerGrad: 'from-emerald-600 via-green-600 to-teal-700',
    pillBg: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    accentText: 'text-emerald-700',
    ctaBg: 'bg-emerald-900 text-white',
    border: 'border-emerald-300',
    hexPrimary: '#059669',
    hexSecondary: '#0f766e',
    hexCta: '#064e3b',
  },
  amber: {
    headerGrad: 'from-amber-500 via-orange-500 to-rose-600',
    pillBg: 'bg-amber-50 text-amber-950 border-amber-200',
    accentText: 'text-amber-700',
    ctaBg: 'bg-slate-900 text-white',
    border: 'border-amber-300',
    hexPrimary: '#f59e0b',
    hexSecondary: '#ea580c',
    hexCta: '#0f172a',
  },
  rose: {
    headerGrad: 'from-rose-600 via-pink-600 to-purple-700',
    pillBg: 'bg-rose-50 text-rose-950 border-rose-200',
    accentText: 'text-rose-700',
    ctaBg: 'bg-purple-950 text-white',
    border: 'border-rose-300',
    hexPrimary: '#e11d48',
    hexSecondary: '#9333ea',
    hexCta: '#3b0764',
  },
};

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface SurveyPosterModalProps {
  survey: CommunitySurvey | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SurveyPosterModal({ survey, open, onOpenChange }: SurveyPosterModalProps) {
  const [qrDataUrl, setQrDataUrl] = React.useState<string>('');
  const [qrTarget, setQrTarget] = React.useState<'hub' | 'external'>('hub');
  const [activeTab, setActiveTab] = React.useState<string>('generated');

  React.useEffect(() => {
    if (!survey) return;
    setActiveTab(survey.posterImageUrl ? 'official' : 'generated');
    setQrTarget(survey.mode === 'external' && survey.externalUrl ? 'external' : 'hub');
  }, [survey?.id, survey?.posterImageUrl, survey?.mode, survey?.externalUrl]);

  const targetUrl = React.useMemo(() => {
    if (!survey) return '';
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://www.my-community-hub.co.uk';
    if (qrTarget === 'external' && survey.mode === 'external' && survey.externalUrl) {
      return survey.externalUrl;
    }
    return `${origin}/surveys?id=${encodeURIComponent(survey.id)}`;
  }, [survey, qrTarget]);

  React.useEffect(() => {
    if (!targetUrl) return;
    QRCode.toDataURL(targetUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [targetUrl]);

  if (!survey) return null;

  const theme = THEME_STYLES[survey.posterAccentColor || 'teal'] || THEME_STYLES.teal;
  const areaLabel =
    survey.scope === 'regional'
      ? survey.regionalNetworkName || 'Regional Consultation'
      : survey.communityName || 'Local Community';

  const handleDownloadOfficial = () => {
    if (!survey.posterImageUrl) return;
    recordSurveyMetricAction({ surveyId: survey.id, metric: 'poster_download' }).catch(() => {});
    const link = document.createElement('a');
    link.href = survey.posterImageUrl;
    link.download =
      survey.posterFileName ||
      `${survey.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-poster.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintOfficial = () => {
    if (!survey.posterImageUrl) return;
    recordSurveyMetricAction({ surveyId: survey.id, metric: 'poster_download' }).catch(() => {});
    const win = window.open('', '_blank', 'width=900,height=1100');
    if (!win) return;
    win.document.write(`<!doctype html>
<html>
<head>
  <title>${escapeHtml(survey.title)} — Printable Poster</title>
  <style>
    @page { size: A4 portrait; margin: 8mm; }
    body { margin: 0; display: flex; align-items: center; justify-content: center; min-height: 100vh; background: #fff; }
    img { max-width: 100%; max-height: 280mm; object-fit: contain; }
  </style>
</head>
<body>
  <img src="${survey.posterImageUrl}" alt="${escapeHtml(survey.title)}" onload="window.print()" />
</body>
</html>`);
    win.document.close();
  };

  const handlePrintGeneratedA4 = () => {
    recordSurveyMetricAction({ surveyId: survey.id, metric: 'poster_download' }).catch(() => {});
    const win = window.open('', '_blank', 'width=900,height=1200');
    if (!win) return;

    const pointsHtml =
      survey.keyPoints && survey.keyPoints.length > 0
        ? `<div class="points">
            <h3>What this survey covers:</h3>
            <ul>${survey.keyPoints
              .slice(0, 5)
              .map((p) => `<li>${escapeHtml(p)}</li>`)
              .join('')}</ul>
          </div>`
        : '';

    const coverHtml = survey.coverImageUrl
      ? `<div class="cover"><img src="${survey.coverImageUrl}" alt="" /></div>`
      : '';

    win.document.write(`<!doctype html>
<html>
<head>
  <title>${escapeHtml(survey.title)} — A4 Printable Poster</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page {
      width: 190mm;
      min-height: 277mm;
      margin: 0 auto;
      border: 3px solid ${theme.hexPrimary};
      border-radius: 18px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background: #ffffff;
    }
    .header {
      background: linear-gradient(135deg, ${theme.hexPrimary}, ${theme.hexSecondary});
      color: #ffffff;
      padding: 28px 32px 24px;
      text-align: center;
    }
    .badge {
      display: inline-block;
      background: rgba(255,255,255,0.2);
      border: 1px solid rgba(255,255,255,0.35);
      padding: 6px 16px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 14px;
    }
    h1 {
      margin: 0 0 10px;
      font-size: 32px;
      line-height: 1.15;
      font-weight: 900;
    }
    .subtitle {
      margin: 0;
      font-size: 17px;
      opacity: 0.95;
      font-weight: 600;
    }
    .cover {
      width: 100%;
      max-height: 62mm;
      overflow: hidden;
    }
    .cover img {
      width: 100%;
      height: 62mm;
      object-fit: cover;
      display: block;
    }
    .body {
      padding: 24px 32px;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .audience {
      background: #f0fdfa;
      border: 2px solid ${theme.hexPrimary}44;
      border-radius: 14px;
      padding: 14px 18px;
      font-size: 17px;
      font-weight: 800;
      text-align: center;
      color: #0f172a;
    }
    .desc {
      font-size: 15px;
      line-height: 1.55;
      color: #334155;
      margin: 0;
    }
    .points {
      background: #f8fafc;
      border-left: 5px solid ${theme.hexSecondary};
      border-radius: 10px;
      padding: 14px 20px;
    }
    .points h3 {
      margin: 0 0 8px;
      font-size: 15px;
      font-weight: 800;
      color: #0f172a;
    }
    .points ul {
      margin: 0;
      padding-left: 20px;
      font-size: 14px;
      line-height: 1.5;
      color: #334155;
    }
    .points li { margin-bottom: 4px; }
    .meta-strip {
      display: flex;
      justify-content: center;
      flex-wrap: wrap;
      gap: 14px;
      background: #f1f5f9;
      border-radius: 999px;
      padding: 10px 18px;
      font-size: 13px;
      font-weight: 700;
      color: #1e293b;
    }
    .cta-box {
      background: ${theme.hexCta};
      color: #ffffff;
      border-radius: 16px;
      padding: 18px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
    }
    .cta-text h2 {
      margin: 0 0 6px;
      font-size: 22px;
      font-weight: 900;
    }
    .cta-text p {
      margin: 0;
      font-size: 13px;
      opacity: 0.9;
      word-break: break-all;
    }
    .qr-wrap {
      background: #ffffff;
      padding: 8px;
      border-radius: 12px;
      text-align: center;
      flex-shrink: 0;
    }
    .qr-wrap img {
      width: 118px;
      height: 118px;
      display: block;
    }
    .qr-wrap span {
      display: block;
      font-size: 9px;
      font-weight: 800;
      color: #0f172a;
      margin-top: 4px;
      letter-spacing: 0.05em;
    }
    .footer {
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      padding: 12px 32px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      color: #475569;
      font-weight: 600;
    }
  </style>
</head>
<body>
  <div class="page">
    <div>
      <div class="header">
        <div class="badge">${escapeHtml(survey.category)} • ${escapeHtml(areaLabel)}</div>
        <h1>${escapeHtml(survey.title)}</h1>
        ${survey.subtitle ? `<p class="subtitle">${escapeHtml(survey.subtitle)}</p>` : ''}
      </div>
      ${coverHtml}
    </div>
    <div class="body">
      <div class="audience">${escapeHtml(survey.audience)}</div>
      <p class="desc">${escapeHtml(survey.description.slice(0, 480))}${survey.description.length > 480 ? '...' : ''}</p>
      ${pointsHtml}
      <div class="meta-strip">
        <span>⏱ Takes ${escapeHtml(survey.estimatedMinutes)}</span>
        ${survey.isAnonymous ? '<span>🔒 Responses are anonymous</span>' : ''}
        <span>📅 Closes ${escapeHtml(formatSurveyDate(survey.endDate))}</span>
      </div>
      <div class="cta-box">
        <div class="cta-text">
          <h2>Take part: scan the QR code</h2>
          <p>${escapeHtml(targetUrl)}</p>
        </div>
        <div class="qr-wrap">
          ${qrDataUrl ? `<img src="${qrDataUrl}" alt="QR Code" />` : ''}
          <span>SCAN TO TAKE PART</span>
        </div>
      </div>
    </div>
    <div class="footer">
      <span>Organised by ${escapeHtml(survey.organiserName)}${survey.organiserContact ? ` • ${escapeHtml(survey.organiserContact)}` : ''}</span>
      <span>Community Hub • my-community-hub.co.uk</span>
    </div>
  </div>
  <script>setTimeout(() => window.print(), 350);</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-black">
            <Printer className="h-5 w-5 text-teal-600" />
            Download &amp; Print Window Poster
          </DialogTitle>
          <DialogDescription>
            Print and display in shop windows, community noticeboards, school gates, or share online.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="official" disabled={!survey.posterImageUrl} className="gap-1.5">
              <FileImage className="h-4 w-4" />
              Official Poster {survey.posterImageUrl ? '' : '(None)'}
            </TabsTrigger>
            <TabsTrigger value="generated" className="gap-1.5">
              <QrCodeIcon className="h-4 w-4" />
              Auto-Generated A4 QR Poster
            </TabsTrigger>
          </TabsList>

          {survey.posterImageUrl && (
            <TabsContent value="official" className="space-y-4">
              <div className="rounded-xl border bg-muted/30 p-3 flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={survey.posterImageUrl}
                  alt={survey.title}
                  className="max-h-[460px] w-auto rounded-lg shadow-md object-contain"
                />
              </div>
              <div className="flex flex-wrap gap-2 justify-end">
                <Button variant="outline" onClick={handlePrintOfficial} className="gap-1.5">
                  <Printer className="h-4 w-4" /> Print A4 Poster
                </Button>
                <Button onClick={handleDownloadOfficial} className="gap-1.5 bg-teal-600 hover:bg-teal-700 text-white">
                  <Download className="h-4 w-4" /> Download Official Poster
                </Button>
              </div>
            </TabsContent>
          )}

          <TabsContent value="generated" className="space-y-4">
            {survey.mode === 'external' && survey.externalUrl && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs">
                <span className="font-semibold text-muted-foreground">QR Code Destination:</span>
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={qrTarget === 'external' ? 'default' : 'outline'}
                    className="h-7 text-xs"
                    onClick={() => setQrTarget('external')}
                  >
                    <ExternalLink className="h-3 w-3 mr-1" /> Direct Survey Link
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={qrTarget === 'hub' ? 'default' : 'outline'}
                    className="h-7 text-xs"
                    onClick={() => setQrTarget('hub')}
                  >
                    Community Hub Page
                  </Button>
                </div>
              </div>
            )}

            {/* Live A4 Poster Preview */}
            <div className={`rounded-2xl border-2 ${theme.border} overflow-hidden bg-white text-slate-900 shadow-lg`}>
              <div className={`bg-gradient-to-r ${theme.headerGrad} text-white px-6 py-5 text-center space-y-2`}>
                <Badge className="bg-white/20 text-white border-white/30 text-[10px] font-bold uppercase tracking-wider">
                  {survey.category} • {areaLabel}
                </Badge>
                <h3 className="text-xl sm:text-2xl font-black leading-tight">{survey.title}</h3>
                {survey.subtitle && (
                  <p className="text-xs sm:text-sm text-white/90 font-medium">{survey.subtitle}</p>
                )}
              </div>

              {survey.coverImageUrl && (
                <div className="w-full h-36 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={survey.coverImageUrl}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="p-5 space-y-3.5">
                <div className={`rounded-xl border px-4 py-2.5 text-center font-bold text-sm flex items-center justify-center gap-2 ${theme.pillBg}`}>
                  <Users className="h-4 w-4 shrink-0" />
                  <span>{survey.audience}</span>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed line-clamp-4">
                  {survey.description}
                </p>

                {survey.keyPoints && survey.keyPoints.length > 0 && (
                  <ul className="text-xs text-slate-700 space-y-1 list-disc pl-5 bg-slate-50 rounded-xl p-3">
                    {survey.keyPoints.slice(0, 4).map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                )}

                <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] font-bold text-slate-700 bg-slate-100 rounded-full px-4 py-2">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-teal-600" /> {survey.estimatedMinutes}
                  </span>
                  {survey.isAnonymous && (
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Anonymous
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-rose-600" /> Closes {formatSurveyDate(survey.endDate)}
                  </span>
                </div>

                <div className={`rounded-xl p-4 flex items-center justify-between gap-4 ${theme.ctaBg}`}>
                  <div className="space-y-1 min-w-0">
                    <p className="text-base font-black">Take part: scan the QR code</p>
                    <p className="text-[10px] text-white/80 break-all">{targetUrl}</p>
                  </div>
                  <div className="bg-white p-1.5 rounded-lg shrink-0 text-center">
                    {qrDataUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={qrDataUrl} alt="Survey QR Code" className="w-20 h-20 block" />
                    )}
                    <span className="block text-[8px] font-black text-slate-900 tracking-wider mt-0.5">
                      SCAN TO TAKE PART
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 border-t px-5 py-2.5 flex flex-wrap justify-between items-center gap-2 text-[11px] text-slate-600 font-medium">
                <span>Organised by {survey.organiserName}</span>
                <span>Community Hub • my-community-hub.co.uk</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 justify-end">
              <Button
                onClick={handlePrintGeneratedA4}
                className="gap-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold"
              >
                <Printer className="h-4 w-4" /> Print / Save A4 Poster as PDF
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
