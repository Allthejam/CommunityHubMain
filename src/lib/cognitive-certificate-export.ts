'use client';

import QRCode from 'qrcode';

export type CognitiveCertificateData = {
  certId: string;
  userId: string;
  userName: string;
  communityId: string;
  communityName: string;
  isPrivate: boolean;
  scaledScore: number;
  percentile: number;
  ukPercentile: number;
  band: string;
  totalCorrect: number;
  accuracyPct: number;
  totalTimeSec: number;
  pillars: {
    fluidReasoning: number;
    visualProcessing: number;
    workingMemory: number;
  };
  thinkerName: string;
  thinkerInitials: string;
  countedTowardTownAverage: boolean;
  dateStr: string;
  createdAt: string;
};

export function getCertificateVerifyUrl(certId: string): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/verify/${encodeURIComponent(certId)}`;
  }
  return `https://my-community-hub.co.uk/verify/${encodeURIComponent(certId)}`;
}

export function getCognitiveChallengeUrl(certId?: string): string {
  const base =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://my-community-hub.co.uk';
  return certId
    ? `${base}/timewaisters?game=cognitive&ref=${encodeURIComponent(certId)}`
    : `${base}/timewaisters?game=cognitive`;
}

export async function renderQrToCanvas(
  canvas: HTMLCanvasElement | null,
  url: string,
  size = 112
): Promise<void> {
  if (!canvas) return;
  try {
    await QRCode.toCanvas(canvas, url, {
      width: size,
      margin: 1,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
  } catch (err) {
    console.warn('QR render error:', err);
  }
}

export async function downloadCognitiveCertificatePng(
  cert: Pick<
    CognitiveCertificateData,
    | 'certId'
    | 'userName'
    | 'communityName'
    | 'scaledScore'
    | 'percentile'
    | 'band'
    | 'pillars'
    | 'dateStr'
  >
): Promise<void> {
  if (typeof document === 'undefined') return;

  const verifyUrl = getCertificateVerifyUrl(cert.certId);
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 240,
    margin: 1,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });

  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 760;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1200, 760);

  // Subtle soft tint
  const grad = ctx.createLinearGradient(0, 0, 1200, 760);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.5, '#ffffff');
  grad.addColorStop(1, '#eef2ff');
  ctx.fillStyle = grad;
  ctx.fillRect(28, 28, 1144, 704);

  // Outer indigo frame
  ctx.strokeStyle = '#4f46e5';
  ctx.lineWidth = 12;
  ctx.strokeRect(28, 28, 1144, 704);

  // Inner double border
  ctx.strokeStyle = '#c7d2fe';
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 48, 1104, 664);

  // Header
  ctx.fillStyle = '#4f46e5';
  ctx.font = '700 20px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MY COMMUNITY HUB  •  OFFICIAL COGNITIVE BENCHMARK', 600, 112);

  ctx.fillStyle = '#0f172a';
  ctx.font = '800 44px Inter, system-ui, sans-serif';
  ctx.fillText('Certificate of Cognitive Assessment', 600, 174);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 18px Inter, system-ui, sans-serif';
  ctx.fillText('AWARDED TO', 600, 232);

  ctx.fillStyle = '#0f172a';
  ctx.font = '800 50px Inter, system-ui, sans-serif';
  ctx.fillText(cert.userName || 'Community Member', 600, 294);

  // Central IQ Badge
  ctx.fillStyle = '#4f46e5';
  ctx.beginPath();
  ctx.roundRect(430, 330, 340, 108, 22);
  ctx.fill();

  ctx.fillStyle = '#c7d2fe';
  ctx.font = '700 16px Inter, system-ui, sans-serif';
  ctx.fillText(`SCALED IQ SCORE  •  ${(cert.band || 'BENCHMARK').toUpperCase()}`, 600, 366);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 48px Inter, system-ui, sans-serif';
  ctx.fillText(String(cert.scaledScore), 600, 420);

  // 3 Pillar Mini Strip
  const pillarText = `Fluid Reasoning: ${cert.pillars.fluidReasoning}/100   •   Visual Processing: ${cert.pillars.visualProcessing}/100   •   Working Memory: ${cert.pillars.workingMemory}/100`;
  ctx.fillStyle = '#475569';
  ctx.font = '600 18px Inter, system-ui, sans-serif';
  ctx.fillText(pillarText, 600, 488);

  // Standing & Community
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 22px Inter, system-ui, sans-serif';
  ctx.fillText(
    `Top ${Math.max(1, 100 - cert.percentile)}% (Better than ${cert.percentile}% of test-takers)  •  Community: ${cert.communityName}`,
    600,
    540
  );

  // Date & ID
  ctx.fillStyle = '#64748b';
  ctx.font = '500 17px Inter, system-ui, sans-serif';
  ctx.fillText(`Issued: ${cert.dateStr}   |   Certificate ID: ${cert.certId}`, 600, 596);

  ctx.fillStyle = '#059669';
  ctx.font = '700 16px Inter, system-ui, sans-serif';
  ctx.fillText(`Scan QR or verify online at my-community-hub.co.uk/verify/${cert.certId}`, 600, 642);

  // Draw scannable QR on bottom-right
  await new Promise<void>((resolve) => {
    const qrImg = new window.Image();
    qrImg.onload = () => {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(1002, 540, 126, 146, 12);
      ctx.fill();
      ctx.stroke();

      ctx.drawImage(qrImg, 1011, 548, 108, 108);
      ctx.fillStyle = '#475569';
      ctx.font = '700 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SCAN TO VERIFY', 1065, 673);
      resolve();
    };
    qrImg.onerror = () => resolve();
    qrImg.src = qrDataUrl;
  });

  const link = document.createElement('a');
  link.download = `My-Community-Hub-IQ-Certificate-${cert.certId}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
