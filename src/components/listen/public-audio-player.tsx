'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Download,
  Share2,
  Check,
  Copy,
  Headphones,
  Sparkles,
  ShieldCheck,
  ArrowRight,
  RotateCcw,
  Radio,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { useToast } from '@/hooks/use-toast';

export type PublicAudioTrackData = {
  id: string;
  title: string;
  text: string;
  audioUrl: string;
  targetRole?: string;
  sourceType?: string;
  voice?: string;
  durationLabel?: string;
};

const ROLE_SIGNUP_MAP: Record<
  string,
  { label: string; signupPath: string; highlight: string }
> = {
  leader: {
    label: 'Community Leaders & Town Councils',
    signupPath: '/signup/leader',
    highlight: 'Earn an uncapped 70% local revenue share to fund your town hub — 100% free to register.',
  },
  business: {
    label: 'Local Businesses & High Street Shops',
    signupPath: '/signup/business',
    highlight: '0% commission Virtual High Street storefronts & local directory — 100% free account registration.',
  },
  regional: {
    label: 'Councils, National Parks & Regional Networks',
    signupPath: '/signup/regional',
    highlight: 'Verified multi-town regional broadcasts & ISO-aligned Civil Resilience (CEAP).',
  },
  enterprise: {
    label: 'Enterprise Partners & Multi-Group Sponsors',
    signupPath: '/signup/enterprise',
    highlight: 'Multi-community presence with 70% local community give-back.',
  },
  national: {
    label: 'National & Multi-Region Advertisers',
    signupPath: '/signup/national',
    highlight: 'Fixed-fee sponsorship across UK towns with zero pay-per-click waste.',
  },
  all: {
    label: 'UK Residents, Local Shops & Community Leaders',
    signupPath: '/signup/account-type',
    highlight: '100% Free Registration • 0% Personal Data Harvesting • One Trusted Digital Town Square.',
  },
};

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function PublicAudioPlayer({
  track,
  communityId,
}: {
  track: PublicAudioTrackData;
  communityId?: string | null;
}) {
  const { toast } = useToast();
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  const [isPlaying, setIsPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(0);
  const [playbackRate, setPlaybackRate] = React.useState(1);
  const [isMuted, setIsMuted] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const playableSrc = React.useMemo(() => {
    const raw = track.audioUrl || '';
    if (
      typeof window !== 'undefined' &&
      window.location.hostname === 'localhost' &&
      raw.includes('/api/audio-stream/')
    ) {
      return raw.slice(raw.indexOf('/api/audio-stream/'));
    }
    return raw;
  }, [track.audioUrl]);

  const roleConfig =
    ROLE_SIGNUP_MAP[track.targetRole || 'all'] || ROLE_SIGNUP_MAP.all;

  const signupHref = communityId
    ? `${roleConfig.signupPath}?community=${encodeURIComponent(communityId)}`
    : roleConfig.signupPath;

  const sharePageUrl =
    typeof window !== 'undefined'
      ? window.location.href
      : `https://www.my-community-hub.co.uk/listen/${track.id}${
          communityId ? `?community=${encodeURIComponent(communityId)}` : ''
        }`;

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      try {
        await el.play();
        setIsPlaying(true);
      } catch (err: any) {
        toast({
          title: 'Playback Error',
          description: err?.message || 'Unable to start audio stream.',
          variant: 'destructive',
        });
      }
    }
  };

  const cycleSpeed = () => {
    const speeds = [1, 1.25, 1.5, 2];
    const next = speeds[(speeds.indexOf(playbackRate) + 1) % speeds.length];
    setPlaybackRate(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const handleSeek = (vals: number[]) => {
    const target = vals[0] ?? 0;
    setCurrentTime(target);
    if (audioRef.current) {
      audioRef.current.currentTime = target;
    }
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(sharePageUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
      toast({
        title: 'Listen Link Copied!',
        description: 'Ready to paste into Facebook, LinkedIn, WhatsApp, or email.',
      });
    } catch {
      toast({ title: 'Copy Failed', variant: 'destructive' });
    }
  };

  const shareText = `🎧 Listen: ${track.title} — Discover how My Community Hub connects UK towns with 100% free registration and zero data harvesting.`;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between relative overflow-hidden">
      <div className="absolute -top-40 -left-32 w-96 h-96 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-32 w-96 h-96 bg-sky-500/15 rounded-full blur-3xl pointer-events-none" />

      <audio
        ref={audioRef}
        src={playableSrc}
        preload="metadata"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onEnded={() => setIsPlaying(false)}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
      />

      {/* Top Brand Header */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link href="/showcase" className="flex items-center gap-2.5 group">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-black tracking-tight text-white group-hover:text-emerald-300 transition-colors">
                My Community Hub
              </p>
              <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                Official Audio Overview &amp; Briefing
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link href="/showcase">
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-slate-300 hover:text-white hidden sm:inline-flex"
              >
                Platform Showcase
              </Button>
            </Link>
            <Link href={signupHref}>
              <Button
                size="sm"
                className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs gap-1.5"
              >
                Register Free <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Audio Player Card */}
      <main className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-6 relative z-10">
        <Card className="bg-slate-900/90 border-slate-800 shadow-2xl overflow-hidden">
          <div className="p-6 sm:p-8 bg-gradient-to-br from-emerald-950/80 via-slate-900 to-sky-950/70 border-b border-slate-800">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/40 text-[11px] font-bold">
                <Headphones className="h-3 w-3 mr-1" />
                Audio Overview
              </Badge>
              <Badge
                variant="outline"
                className="border-sky-400/40 text-sky-300 text-[11px]"
              >
                {roleConfig.label}
              </Badge>
              {track.durationLabel && (
                <Badge variant="outline" className="border-slate-700 text-slate-300 text-[11px]">
                  {track.durationLabel}
                </Badge>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight leading-snug">
              {track.title}
            </h1>
            <p className="text-xs sm:text-sm text-emerald-200/90 mt-2 font-medium">
              {roleConfig.highlight}
            </p>
          </div>

          <CardContent className="p-6 sm:p-8 space-y-6">
            {/* Interactive Transport Controls */}
            <div className="p-5 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-4">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={togglePlay}
                  disabled={!playableSrc}
                  className="h-16 w-16 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 flex items-center justify-center shadow-lg shadow-emerald-950/60 transition-transform active:scale-95 shrink-0"
                  aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
                >
                  {isPlaying ? (
                    <Pause className="h-7 w-7 fill-current" />
                  ) : (
                    <Play className="h-7 w-7 fill-current ml-0.5" />
                  )}
                </button>

                <div className="flex-1 min-w-0 space-y-2">
                  <Slider
                    value={[currentTime]}
                    max={duration > 0 ? duration : 100}
                    step={0.5}
                    onValueChange={handleSeek}
                    className="cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                    <span>{formatTime(currentTime)}</span>
                    <span>{duration > 0 ? formatTime(duration) : 'Ready to Stream'}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs bg-slate-900 border-slate-700 text-slate-200 hover:text-white"
                    onClick={() => {
                      if (audioRef.current) {
                        audioRef.current.currentTime = Math.max(0, currentTime - 15);
                      }
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1" /> -15s
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs bg-slate-900 border-slate-700 text-slate-200 hover:text-white font-mono"
                    onClick={cycleSpeed}
                  >
                    {playbackRate}x Speed
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-slate-300 hover:text-white"
                    onClick={() => {
                      const next = !isMuted;
                      setIsMuted(next);
                      if (audioRef.current) audioRef.current.muted = next;
                    }}
                  >
                    {isMuted ? (
                      <VolumeX className="h-4 w-4 text-rose-400" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </Button>
                </div>

                {playableSrc && (
                  <a
                    href={
                      playableSrc.includes('/api/audio-stream/')
                        ? `${playableSrc}${playableSrc.includes('?') ? '&' : '?'}download=1`
                        : playableSrc
                    }
                    download
                  >
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs bg-slate-900 border-slate-700 text-slate-200 hover:text-white gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5" /> Download Audio
                    </Button>
                  </a>
                )}
              </div>
            </div>

            {/* Share Bar */}
            <div className="space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Share2 className="h-3.5 w-3.5 text-sky-400" /> Share This Audio Briefing
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs bg-slate-900 border-slate-700 text-slate-100 hover:bg-slate-800 gap-1.5"
                  onClick={handleCopyShareLink}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy Listen Link
                </Button>

                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
                    sharePageUrl
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs bg-[#1877F2] hover:bg-[#1877F2]/90 text-white font-bold"
                  >
                    Facebook
                  </Button>
                </a>

                <a
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
                    sharePageUrl
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs bg-[#0A66C2] hover:bg-[#0A66C2]/90 text-white font-bold"
                  >
                    LinkedIn
                  </Button>
                </a>

                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                    `${shareText}\n\n${sharePageUrl}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs bg-[#25D366] hover:bg-[#25D366]/90 text-slate-950 font-black"
                  >
                    WhatsApp
                  </Button>
                </a>

                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                    shareText
                  )}&url=${encodeURIComponent(sharePageUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs bg-slate-950 border-slate-700 text-white hover:bg-slate-800 font-bold"
                  >
                    X / Post
                  </Button>
                </a>
              </div>
            </div>

            {/* Summary / Show Notes */}
            {track.text && (
              <div className="p-5 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Episode Overview &amp; Notes
                </p>
                <p className="text-sm text-slate-300 whitespace-pre-line leading-relaxed">
                  {track.text}
                </p>
              </div>
            )}

            {/* Direct Free Registration Callout */}
            <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-500/15 via-sky-500/10 to-indigo-500/15 border border-emerald-400/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-emerald-300 text-xs font-black uppercase tracking-wider">
                  <ShieldCheck className="h-4 w-4" />
                  100% Free Registration • 0% Data Harvesting
                </div>
                <p className="text-sm font-bold text-white">
                  Ready to join your local hub or claim a 70% revenue-share Leadership seat?
                </p>
              </div>
              <Link href={signupHref} className="shrink-0">
                <Button className="w-full sm:w-auto bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black gap-1.5">
                  <Sparkles className="h-4 w-4" />
                  Create Free Account
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </main>

      <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
        My Community Hub — Connecting UK Towns, Independent High Streets &amp; Civic Resilience •{' '}
        <Link href="/why-not" className="text-sky-400 hover:underline">
          Founder Q&amp;A Podcast
        </Link>{' '}
        •{' '}
        <Link href="/showcase" className="text-emerald-400 hover:underline">
          Full Platform Showcase
        </Link>
      </footer>
    </div>
  );
}
