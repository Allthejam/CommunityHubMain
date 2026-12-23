'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  Mic,
  Headphones,
  Sparkles,
  Search,
  HelpCircle,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Store,
  Users,
  Briefcase,
  ShieldAlert,
  Globe,
  Lock,
  Upload,
  Wand2,
  Trash2,
  Loader2,
  Settings2,
  Share2,
  BookOpen,
  Compass,
  Radio,
} from 'lucide-react';
import { doc } from 'firebase/firestore';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { Logo } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  PODCAST_EPISODE_META,
  PODCAST_CHAPTERS,
  QA_CATEGORIES,
  MASTER_QA_ITEMS,
  type PodcastChapter,
  type QaCategoryKey,
} from '@/lib/why-not-podcast-data';
import {
  getPodcastChaptersAudioAction,
  generatePodcastChapterAudioAction,
  uploadCustomPodcastChapterAudioAction,
  deletePodcastChapterAudioAction,
} from '@/lib/actions/podcastActions';

type SavedChapterAudio = {
  audioUrl: string;
  updatedAt?: string;
  source?: string;
  hostVoice?: string;
  founderVoice?: string;
};

const HOST_VOICE_OPTIONS = [
  { value: 'Aoede', label: 'Aoede (Warm, Sharp Host)' },
  { value: 'Puck', label: 'Puck (Energetic Interviewer)' },
  { value: 'Kore', label: 'Kore (Clear Broadcast Host)' },
  { value: 'Leda', label: 'Leda (Conversational Presenter)' },
];

const FOUNDER_VOICE_OPTIONS = [
  { value: 'Charon', label: 'Charon (Grounded, Deep Founder)' },
  { value: 'Orus', label: 'Orus (Direct, Confident Founder)' },
  { value: 'Fenrir', label: 'Fenrir (Warm, Earnest Founder)' },
  { value: 'Zephyr', label: 'Zephyr (Calm, Articulate Founder)' },
];

const CATEGORY_ICONS: Record<QaCategoryKey, React.ComponentType<{ className?: string }>> = {
  all: Sparkles,
  residents: Users,
  'travel-networks': Compass,
  businesses: Store,
  leaders: ShieldAlert,
  'regional-enterprise': Globe,
  'privacy-tech': Lock,
};

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function WhyNotPodcastHub() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const userProfileRef = useMemoFirebase(
    () => (user?.uid && db ? doc(db, 'users', user.uid) : null),
    [user?.uid, db]
  );
  const { data: userProfile } = useDoc<any>(userProfileRef);

  const isPlatformAdmin = React.useMemo(() => {
    if (!user) return false;
    const adminEmails = [
      'allan_jamieson@outlook.com',
      'west2uk@hotmail.com',
      'west2uk@hotmail.co.uk',
      'a.jamieson@my-community-hub.co.uk',
      'info@my-community-hub.co.uk',
    ];
    if (user.email && adminEmails.includes(user.email.toLowerCase())) return true;
    const role = String(userProfile?.role || '').toLowerCase();
    const acct = String(userProfile?.accountType || '').toLowerCase();
    return (
      ['admin', 'owner', 'administrator', 'superadmin'].includes(role) ||
      ['admin', 'owner', 'administrator'].includes(acct) ||
      userProfile?.isAdmin === true ||
      userProfile?.permissions?.isAdmin === true
    );
  }, [user, userProfile]);

  // Podcast state
  const [activeChapterIdx, setActiveChapterIdx] = React.useState(0);
  const [activeTurnIdx, setActiveTurnIdx] = React.useState<number>(0);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [playbackSpeed, setPlaybackSpeed] = React.useState<number>(1);
  const [savedAudioMap, setSavedAudioMap] = React.useState<Record<string, SavedChapterAudio>>({});
  const [audioCurrentTime, setAudioCurrentTime] = React.useState(0);
  const [audioDuration, setAudioDuration] = React.useState(0);
  const [usingBrowserSpeech, setUsingBrowserSpeech] = React.useState(false);

  // Admin studio state
  const [studioOpen, setStudioOpen] = React.useState(false);
  const [hostVoice, setHostVoice] = React.useState('Aoede');
  const [founderVoice, setFounderVoice] = React.useState('Charon');
  const [generatingChapterId, setGeneratingChapterId] = React.useState<string | null>(null);
  const [batchGenerating, setBatchGenerating] = React.useState(false);
  const [uploadingChapterId, setUploadingChapterId] = React.useState<string | null>(null);

  // Master Q&A state
  const [qaCategory, setQaCategory] = React.useState<QaCategoryKey>('all');
  const [qaSearch, setQaSearch] = React.useState('');
  const [openQaIds, setOpenQaIds] = React.useState<string[]>([
    'qa-res-free',
    'qa-net-collective',
    'qa-biz-giveback',
  ]);

  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const speechSessionRef = React.useRef<number>(0);
  const turnRefs = React.useRef<Record<string, HTMLDivElement | null>>({});

  const activeChapter: PodcastChapter = PODCAST_CHAPTERS[activeChapterIdx] || PODCAST_CHAPTERS[0];
  const activeSavedAudio = savedAudioMap[activeChapter.id] || null;

  // Load any saved Studio Cloud Audio URLs on mount
  React.useEffect(() => {
    let cancelled = false;
    getPodcastChaptersAudioAction()
      .then((res) => {
        if (!cancelled && res.success && res.chapters) {
          setSavedAudioMap(res.chapters);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Stop speech synthesis cleanly on unmount
  React.useEffect(() => {
    return () => {
      speechSessionRef.current += 1;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopAllPlayback = React.useCallback(() => {
    speechSessionRef.current += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
    setUsingBrowserSpeech(false);
  }, []);

  // Pick two distinct English voices for browser dual-voice fallback
  const pickDualBrowserVoices = React.useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return { host: null, founder: null };
    }
    const allVoices = window.speechSynthesis.getVoices() || [];
    const ukVoices = allVoices.filter((v) => v.lang?.toLowerCase().startsWith('en-gb'));
    const enVoices = ukVoices.length >= 2 ? ukVoices : allVoices.filter((v) => v.lang?.toLowerCase().startsWith('en'));
    const pool = enVoices.length > 0 ? enVoices : allVoices;

    const hostCandidate =
      pool.find((v) => /libby|sonia|hazel|female|serena|kate|martha|samantha|google uk english female/i.test(v.name)) ||
      pool[0] ||
      null;
    const founderCandidate =
      pool.find(
        (v) =>
          v !== hostCandidate &&
          /ryan|george|daniel|male|arthur|oliver|thomas|google uk english male/i.test(v.name)
      ) ||
      pool.find((v) => v !== hostCandidate) ||
      hostCandidate;

    return { host: hostCandidate, founder: founderCandidate };
  }, []);

  const startBrowserSpeechFrom = React.useCallback(
    (chapterIndex: number, turnIndex: number, speed = playbackSpeed) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        toast({
          title: 'Audio Not Supported',
          description: 'Your browser does not support built-in voice playback, but you can read the full interview transcript below.',
          variant: 'destructive',
        });
        return;
      }

      if (audioRef.current) {
        audioRef.current.pause();
      }
      window.speechSynthesis.cancel();
      const sessionId = ++speechSessionRef.current;

      setActiveChapterIdx(chapterIndex);
      setActiveTurnIdx(turnIndex);
      setIsPlaying(true);
      setUsingBrowserSpeech(true);

      const speakStep = (cIdx: number, tIdx: number) => {
        if (speechSessionRef.current !== sessionId) return;
        const chap = PODCAST_CHAPTERS[cIdx];
        if (!chap) {
          setIsPlaying(false);
          setUsingBrowserSpeech(false);
          return;
        }

        // If the next chapter has Studio Cloud Audio saved, seamlessly switch to the studio <audio> element!
        if (tIdx === 0 && cIdx !== chapterIndex && savedAudioMap[chap.id]?.audioUrl) {
          setUsingBrowserSpeech(false);
          setActiveChapterIdx(cIdx);
          setActiveTurnIdx(0);
          setTimeout(() => {
            if (audioRef.current) {
              audioRef.current.playbackRate = speed;
              audioRef.current.play().catch(() => setIsPlaying(false));
            }
          }, 80);
          return;
        }

        const turn = chap.turns[tIdx];
        if (!turn) {
          // Advance to next chapter
          if (cIdx + 1 < PODCAST_CHAPTERS.length) {
            speakStep(cIdx + 1, 0);
          } else {
            setIsPlaying(false);
            setUsingBrowserSpeech(false);
          }
          return;
        }

        setActiveChapterIdx(cIdx);
        setActiveTurnIdx(tIdx);

        const el = turnRefs.current[turn.id];
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }

        const utterance = new SpeechSynthesisUtterance(turn.text);
        const voices = pickDualBrowserVoices();
        const chosenVoice = turn.speaker === 'HOST' ? voices.host : voices.founder;
        if (chosenVoice) {
          utterance.voice = chosenVoice;
        }
        utterance.lang = chosenVoice?.lang || 'en-GB';
        utterance.rate = speed;
        utterance.pitch = turn.speaker === 'HOST' ? 1.06 : 0.94;

        utterance.onend = () => {
          if (speechSessionRef.current !== sessionId) return;
          speakStep(cIdx, tIdx + 1);
        };
        utterance.onerror = () => {
          if (speechSessionRef.current !== sessionId) return;
          setIsPlaying(false);
          setUsingBrowserSpeech(false);
        };

        window.speechSynthesis.speak(utterance);
      };

      speakStep(chapterIndex, turnIndex);
    },
    [pickDualBrowserVoices, playbackSpeed, savedAudioMap, toast]
  );

  const playChapter = React.useCallback(
    (chapterIndex: number, startTurn = 0) => {
      const chap = PODCAST_CHAPTERS[chapterIndex];
      if (!chap) return;

      const studioAudio = savedAudioMap[chap.id];
      if (studioAudio?.audioUrl && startTurn === 0) {
        speechSessionRef.current += 1;
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
        setUsingBrowserSpeech(false);
        setActiveChapterIdx(chapterIndex);
        setActiveTurnIdx(0);
        setIsPlaying(true);

        setTimeout(() => {
          if (audioRef.current) {
            audioRef.current.playbackRate = playbackSpeed;
            audioRef.current.play().catch(() => {
              // Fallback to dual-voice speech if audio autoplay blocked or failed
              startBrowserSpeechFrom(chapterIndex, 0, playbackSpeed);
            });
          }
        }, 60);
      } else {
        startBrowserSpeechFrom(chapterIndex, startTurn, playbackSpeed);
      }
    },
    [playbackSpeed, savedAudioMap, startBrowserSpeechFrom]
  );

  const handleTogglePlayPause = () => {
    if (isPlaying) {
      stopAllPlayback();
    } else {
      if (activeSavedAudio?.audioUrl && audioRef.current && audioCurrentTime > 0 && !usingBrowserSpeech) {
        audioRef.current.playbackRate = playbackSpeed;
        audioRef.current.play().then(() => setIsPlaying(true)).catch(() => playChapter(activeChapterIdx, activeTurnIdx));
      } else {
        playChapter(activeChapterIdx, activeTurnIdx);
      }
    }
  };

  const handleSelectChapter = (idx: number) => {
    const wasPlaying = isPlaying;
    stopAllPlayback();
    setActiveChapterIdx(idx);
    setActiveTurnIdx(0);
    setAudioCurrentTime(0);
    setAudioDuration(0);
    if (wasPlaying) {
      setTimeout(() => playChapter(idx, 0), 60);
    }
  };

  const handleCycleSpeed = () => {
    const speeds = [1, 1.25, 1.5];
    const nextSpeed = speeds[(speeds.indexOf(playbackSpeed) + 1) % speeds.length];
    setPlaybackSpeed(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
    if (isPlaying && usingBrowserSpeech) {
      startBrowserSpeechFrom(activeChapterIdx, activeTurnIdx, nextSpeed);
    }
  };

  // Approximate highlighted dialogue bubble during Studio Cloud Audio playback
  React.useEffect(() => {
    if (!isPlaying || usingBrowserSpeech || audioDuration <= 0) return;
    const totalChars = activeChapter.turns.reduce((acc, t) => acc + t.text.length, 0) || 1;
    const progress = Math.min(1, Math.max(0, audioCurrentTime / audioDuration));
    const targetChar = progress * totalChars;
    let cumulative = 0;
    for (let i = 0; i < activeChapter.turns.length; i++) {
      cumulative += activeChapter.turns[i].text.length;
      if (targetChar <= cumulative) {
        setActiveTurnIdx(i);
        break;
      }
    }
  }, [audioCurrentTime, audioDuration, activeChapter.turns, isPlaying, usingBrowserSpeech]);

  // ── Admin Studio Handlers ──
  const handleGenerateSingleChapter = async (chapterId: string) => {
    if (!user?.uid) return;
    setGeneratingChapterId(chapterId);
    try {
      const res = await generatePodcastChapterAudioAction({
        chapterId,
        userId: user.uid,
        hostVoice,
        founderVoice,
      });
      if (res.success && res.audioUrl) {
        setSavedAudioMap((prev) => ({
          ...prev,
          [chapterId]: {
            audioUrl: res.audioUrl!,
            updatedAt: new Date().toISOString(),
            source: 'gemini-2.5-multi-speaker',
            hostVoice,
            founderVoice,
          },
        }));
        toast({
          title: 'Studio 2-Voice Audio Ready!',
          description: 'Saved permanently to Cloud Storage for instant public streaming.',
        });
      } else {
        toast({
          title: 'Generation Failed',
          description: res.error || 'Could not generate chapter audio.',
          variant: 'destructive',
        });
      }
    } catch (err: any) {
      toast({
        title: 'Error',
        description: err?.message || 'Unexpected error generating audio.',
        variant: 'destructive',
      });
    } finally {
      setGeneratingChapterId(null);
    }
  };

  const handleGenerateAllChapters = async () => {
    if (!user?.uid) return;
    setBatchGenerating(true);
    let successCount = 0;
    for (const chap of PODCAST_CHAPTERS) {
      setGeneratingChapterId(chap.id);
      const res = await generatePodcastChapterAudioAction({
        chapterId: chap.id,
        userId: user.uid,
        hostVoice,
        founderVoice,
      });
      if (res.success && res.audioUrl) {
        successCount += 1;
        setSavedAudioMap((prev) => ({
          ...prev,
          [chap.id]: {
            audioUrl: res.audioUrl!,
            updatedAt: new Date().toISOString(),
            source: 'gemini-2.5-multi-speaker',
            hostVoice,
            founderVoice,
          },
        }));
      } else {
        toast({
          title: `Stopped on ${chap.shortTitle}`,
          description: res.error || 'Generation paused due to an API error.',
          variant: 'destructive',
        });
        break;
      }
    }
    setGeneratingChapterId(null);
    setBatchGenerating(false);
    if (successCount > 0) {
      toast({
        title: `Generated ${successCount}/${PODCAST_CHAPTERS.length} Studio Chapters`,
        description: 'All generated chapters are now live in Cloud Storage for visitors.',
      });
    }
  };

  const handleUploadChapterAudio = (chapterId: string, file: File) => {
    if (!user?.uid) return;
    if (file.size > 25 * 1024 * 1024) {
      toast({
        title: 'File Too Large',
        description: 'Please upload an audio file under 25 MB (MP3 or compressed WAV recommended).',
        variant: 'destructive',
      });
      return;
    }
    setUploadingChapterId(chapterId);
    const reader = new FileReader();
    reader.onerror = () => {
      setUploadingChapterId(null);
      toast({ title: 'Read Error', description: 'Could not read audio file.', variant: 'destructive' });
    };
    reader.onload = async () => {
      try {
        const base64Audio = String(reader.result || '');
        const res = await uploadCustomPodcastChapterAudioAction({
          chapterId,
          userId: user.uid,
          base64Audio,
          fileName: file.name,
        });
        if (res.success && res.audioUrl) {
          setSavedAudioMap((prev) => ({
            ...prev,
            [chapterId]: {
              audioUrl: res.audioUrl!,
              updatedAt: new Date().toISOString(),
              source: 'custom-upload',
            },
          }));
          toast({ title: 'Audio Uploaded!', description: `${file.name} is now live for this chapter.` });
        } else {
          toast({ title: 'Upload Failed', description: res.error, variant: 'destructive' });
        }
      } finally {
        setUploadingChapterId(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteChapterAudio = async (chapterId: string) => {
    if (!user?.uid) return;
    const res = await deletePodcastChapterAudioAction({ chapterId, userId: user.uid });
    if (res.success) {
      setSavedAudioMap((prev) => {
        const copy = { ...prev };
        delete copy[chapterId];
        return copy;
      });
      toast({ title: 'Chapter Audio Cleared', description: 'Reverted to instant dual-voice reader.' });
    }
  };

  const handleSharePage = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : 'https://my-community-hub.co.uk/why-not';
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: 'Why Not Use Community Hub? — Founder Interview & Platform Q&A',
          text: 'Listen to the 2-host interview and explore everything My Community Hub does for UK towns, shops, and councils.',
          url,
        });
      } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        toast({ title: 'Link Copied!', description: 'Share this public Podcast & Q&A page anywhere — no login required.' });
      }
    } catch {
      // User cancelled share sheet
    }
  };

  // Filtered Q&A items
  const filteredQa = React.useMemo(() => {
    const q = qaSearch.trim().toLowerCase();
    return MASTER_QA_ITEMS.filter((item) => {
      if (qaCategory !== 'all' && item.category !== qaCategory) return false;
      if (q) {
        const haystack = `${item.question} ${item.answer} ${(item.highlights || []).join(' ')}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [qaCategory, qaSearch]);

  const allFilteredExpanded =
    filteredQa.length > 0 && filteredQa.every((item) => openQaIds.includes(item.id));

  const toggleExpandAllQa = () => {
    if (allFilteredExpanded) {
      setOpenQaIds([]);
    } else {
      setOpenQaIds(filteredQa.map((i) => i.id));
    }
  };

  const studioReadyCount = PODCAST_CHAPTERS.filter((c) => Boolean(savedAudioMap[c.id]?.audioUrl)).length;

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-muted/20 to-background text-foreground">
      {/* Hidden HTML5 Audio Element for Studio Cloud Audio */}
      {activeSavedAudio?.audioUrl && (
        <audio
          ref={audioRef}
          src={activeSavedAudio.audioUrl}
          preload="metadata"
          onTimeUpdate={(e) => setAudioCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setAudioDuration(e.currentTarget.duration || 0)}
          onPlay={() => setIsPlaying(true)}
          onPause={() => {
            if (!usingBrowserSpeech) setIsPlaying(false);
          }}
          onEnded={() => {
            if (activeChapterIdx + 1 < PODCAST_CHAPTERS.length) {
              playChapter(activeChapterIdx + 1, 0);
            } else {
              setIsPlaying(false);
            }
          }}
        />
      )}

      {/* Sticky Public Header */}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className="container mx-auto max-w-6xl px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href={user ? '/home' : '/'} className="flex items-center gap-2.5 group">
              <Logo className="h-8 w-8 text-primary transition-transform group-hover:scale-105" />
              <div className="leading-tight">
                <span className="font-extrabold tracking-tight text-sm sm:text-base block">
                  Community Hub
                </span>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold uppercase tracking-wider block">
                  Public Podcast &amp; Master Q&amp;A
                </span>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={handleSharePage} className="text-xs gap-1.5 hidden sm:inline-flex">
              <Share2 className="h-3.5 w-3.5" />
              Share
            </Button>
            <Button asChild variant="outline" size="sm" className="text-xs hidden md:inline-flex">
              <Link href="/public-directory">
                <Store className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />
                Public Directory
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="text-xs">
              <Link href={user ? '/home' : '/'}>
                <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                {user ? 'Back to Hub' : 'Sign In'}
              </Link>
            </Button>
            {!user && (
              <Button asChild size="sm" className="text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">
                <Link href="/signup/account-type">Sign Up</Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="container mx-auto max-w-6xl px-4 py-8 sm:py-12 space-y-12">
        {/* ── HERO PODCAST PLAYER CARD ── */}
        <section aria-label="Founder Interview Podcast" className="space-y-6">
          <div className="relative overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white p-6 sm:p-10 shadow-2xl">
            <div className="absolute -top-24 -right-24 w-96 h-96 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-teal-500/15 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 space-y-6">
              {/* Top Badges + Admin Studio Trigger */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/30 text-xs font-bold px-3 py-1 gap-1.5">
                    <Radio className={cn('h-3.5 w-3.5', isPlaying && 'animate-pulse text-emerald-400')} />
                    {PODCAST_EPISODE_META.seriesTitle}
                  </Badge>
                  <Badge variant="outline" className="border-white/20 text-slate-200 text-xs">
                    {PODCAST_EPISODE_META.estimatedRuntime}
                  </Badge>
                  <Badge variant="outline" className="border-teal-400/30 text-teal-200 text-xs">
                    No Login Required
                  </Badge>
                </div>

                {isPlatformAdmin && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setStudioOpen((v) => !v)}
                    className="gap-1.5 text-xs font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    Admin Audio Studio ({studioReadyCount}/{PODCAST_CHAPTERS.length} Studio Ready)
                  </Button>
                )}
              </div>

              {/* Episode Title & Cast */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-8 space-y-3">
                  <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight font-headline leading-tight">
                    Episode 1:{' '}
                    <span className="bg-gradient-to-r from-emerald-300 via-teal-200 to-cyan-300 bg-clip-text text-transparent">
                      {PODCAST_EPISODE_META.episodeTitle}
                    </span>
                  </h1>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl">
                    {PODCAST_EPISODE_META.subtitle}
                  </p>

                  {/* Cast Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-start gap-3">
                      <div className="p-2 rounded-lg bg-sky-500/20 text-sky-300 shrink-0 mt-0.5">
                        <Mic className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
                          The Host (Devil&apos;s Advocate)
                        </div>
                        <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                          {PODCAST_EPISODE_META.hostPersona}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-start gap-3">
                      <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-300 shrink-0 mt-0.5">
                        <Headphones className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                          The Founder (My Community Hub)
                        </div>
                        <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                          {PODCAST_EPISODE_META.founderPersona}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Audio Transport Controls Box */}
                <div className="lg:col-span-4 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-5 space-y-4 shadow-inner">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 truncate">
                      Now Selected • Chapter {activeChapter.number} of {PODCAST_CHAPTERS.length}
                    </span>
                    <Badge className="bg-white/15 text-white border-0 text-[10px]">
                      {activeSavedAudio?.audioUrl ? 'Studio HD Audio' : '2-Voice Instant Audio'}
                    </Badge>
                  </div>

                  <div>
                    <div className="font-bold text-base text-white line-clamp-1">
                      {activeChapter.shortTitle}
                    </div>
                    <div className="text-xs text-slate-300 line-clamp-1 mt-0.5">
                      {activeChapter.subtitle}
                    </div>
                  </div>

                  {/* Progress / Scrubber */}
                  {activeSavedAudio?.audioUrl && !usingBrowserSpeech ? (
                    <div className="space-y-1">
                      <input
                        type="range"
                        min={0}
                        max={audioDuration || 100}
                        step={0.5}
                        value={audioCurrentTime}
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          setAudioCurrentTime(next);
                          if (audioRef.current) {
                            audioRef.current.currentTime = next;
                          }
                        }}
                        className="w-full accent-emerald-400 cursor-pointer h-1.5 rounded-lg"
                        aria-label="Audio progress"
                      />
                      <div className="flex justify-between text-[11px] font-mono text-slate-300">
                        <span>{formatTime(audioCurrentTime)}</span>
                        <span>{audioDuration ? formatTime(audioDuration) : activeChapter.estimatedDuration}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="w-full bg-white/15 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-emerald-400 h-full transition-all duration-300"
                          style={{
                            width: `${Math.round(((activeTurnIdx + 1) / Math.max(1, activeChapter.turns.length)) * 100)}%`,
                          }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-300">
                        <span>
                          Line {activeTurnIdx + 1} of {activeChapter.turns.length}
                        </span>
                        <span>{activeChapter.estimatedDuration}</span>
                      </div>
                    </div>
                  )}

                  {/* Main Buttons */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={activeChapterIdx === 0}
                      onClick={() => handleSelectChapter(Math.max(0, activeChapterIdx - 1))}
                      className="text-white hover:bg-white/15 disabled:opacity-30"
                      title="Previous Chapter"
                    >
                      <SkipBack className="h-5 w-5" />
                    </Button>

                    <Button
                      size="lg"
                      onClick={handleTogglePlayPause}
                      className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl gap-2 shadow-lg"
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="h-5 w-5 fill-current" />
                          Pause Interview
                        </>
                      ) : (
                        <>
                          <Play className="h-5 w-5 fill-current" />
                          Listen Now
                        </>
                      )}
                    </Button>

                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={activeChapterIdx >= PODCAST_CHAPTERS.length - 1}
                      onClick={() => handleSelectChapter(Math.min(PODCAST_CHAPTERS.length - 1, activeChapterIdx + 1))}
                      className="text-white hover:bg-white/15 disabled:opacity-30"
                      title="Next Chapter"
                    >
                      <SkipForward className="h-5 w-5" />
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleCycleSpeed}
                      className="bg-white/10 border-white/20 text-white hover:bg-white/20 font-mono text-xs px-2.5"
                      title="Playback Speed"
                    >
                      {playbackSpeed}x
                    </Button>
                  </div>
                </div>
              </div>

              {/* 7 Jump-to-Chapter Pills */}
              <div className="pt-2 border-t border-white/10 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span className="font-semibold uppercase tracking-wider text-[11px] text-slate-400">
                    Jump Straight to Any Chapter:
                  </span>
                  <span className="text-[11px] text-slate-400 hidden sm:inline">
                    Tip: Click any quote bubble below to jump audio to that exact question
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {PODCAST_CHAPTERS.map((chap, idx) => {
                    const isSelected = idx === activeChapterIdx;
                    const hasStudio = Boolean(savedAudioMap[chap.id]?.audioUrl);
                    return (
                      <button
                        key={chap.id}
                        type="button"
                        onClick={() => handleSelectChapter(idx)}
                        className={cn(
                          'px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 border text-left',
                          isSelected
                            ? 'bg-emerald-400 text-slate-950 border-emerald-300 shadow-md scale-[1.02]'
                            : 'bg-white/5 hover:bg-white/15 text-slate-200 border-white/10'
                        )}
                      >
                        {hasStudio && (
                          <span
                            className={cn(
                              'h-2 w-2 rounded-full shrink-0',
                              isSelected ? 'bg-slate-950' : 'bg-emerald-400'
                            )}
                            title="Studio HD Audio Available"
                          />
                        )}
                        <span>{chap.shortTitle}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* ── ADMIN-ONLY PODCAST AUDIO STUDIO PANEL ── */}
          {isPlatformAdmin && studioOpen && (
            <Card className="border-2 border-amber-500/40 bg-amber-500/5 shadow-lg">
              <CardHeader className="pb-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <Badge className="bg-amber-500 text-slate-950 font-bold text-[10px] mb-1.5">
                      Admin Only — Invisible to Public Visitors
                    </Badge>
                    <CardTitle className="text-xl flex items-center gap-2">
                      <Wand2 className="h-5 w-5 text-amber-600" />
                      2-Speaker Studio Audio Generator &amp; MP3 Uploader
                    </CardTitle>
                    <CardDescription>
                      Generate natural 2-host studio audio once using Gemini 2.5 TTS (or upload your own recorded MP3/WAV). Saved chapters stream straight from Firebase Cloud Storage at zero AI cost per visitor.
                    </CardDescription>
                  </div>

                  <Button
                    onClick={handleGenerateAllChapters}
                    disabled={batchGenerating || Boolean(generatingChapterId)}
                    className="bg-amber-600 hover:bg-amber-700 text-white font-bold gap-2"
                  >
                    {batchGenerating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Generating Studio Chapters...
                      </>
                    ) : (
                      <>
                        <Wand2 className="h-4 w-4" />
                        Generate All 7 Chapters
                      </>
                    )}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-xl bg-background/80 border">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">
                      Host Voice (Interviewer)
                    </label>
                    <Select value={hostVoice} onValueChange={setHostVoice}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {HOST_VOICE_OPTIONS.map((v) => (
                          <SelectItem key={v.value} value={v.value} className="text-xs">
                            {v.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase">
                      Founder Voice (You)
                    </label>
                    <Select value={founderVoice} onValueChange={setFounderVoice}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {FOUNDER_VOICE_OPTIONS.map((v) => (
                          <SelectItem key={v.value} value={v.value} className="text-xs">
                            {v.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {PODCAST_CHAPTERS.map((chap) => {
                    const saved = savedAudioMap[chap.id];
                    const isGen = generatingChapterId === chap.id;
                    const isUp = uploadingChapterId === chap.id;
                    return (
                      <div
                        key={chap.id}
                        className="p-3.5 rounded-xl border bg-background flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm truncate">{chap.shortTitle}</span>
                            {saved?.audioUrl ? (
                              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
                                {saved.source === 'custom-upload' ? 'Custom Audio Live' : 'Studio AI Live'}
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px]">
                                Using Instant Browser Voice
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground truncate mt-0.5">{chap.title}</p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isGen || batchGenerating}
                            onClick={() => handleGenerateSingleChapter(chap.id)}
                            className="h-8 text-xs gap-1"
                          >
                            {isGen ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                            {saved ? 'Re-Generate' : 'AI Audio'}
                          </Button>

                          <label className="cursor-pointer">
                            <input
                              type="file"
                              accept="audio/*"
                              className="hidden"
                              disabled={isUp}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUploadChapterAudio(chap.id, f);
                                e.currentTarget.value = '';
                              }}
                            />
                            <span className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border bg-background hover:bg-muted text-xs font-medium">
                              {isUp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                              Upload
                            </span>
                          </label>

                          {saved?.audioUrl && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-destructive"
                              onClick={() => handleDeleteChapterAudio(chap.id)}
                              title="Remove saved studio audio"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* ── INTERACTIVE FOLLOW-ALONG INTERVIEW TRANSCRIPT ── */}
          <Card className="border-border/70 shadow-md overflow-hidden">
            <CardHeader className="bg-muted/30 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="secondary" className="text-xs font-bold">
                    Chapter {activeChapter.number} of {PODCAST_CHAPTERS.length}
                  </Badge>
                  <Badge variant="outline" className="text-xs text-emerald-700 dark:text-emerald-400 border-emerald-500/30">
                    {activeChapter.audienceBadge}
                  </Badge>
                  <span className="text-xs text-muted-foreground">{activeChapter.estimatedDuration}</span>
                </div>
                <CardTitle className="text-xl sm:text-2xl font-extrabold font-headline">
                  {activeChapter.title}
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  {activeChapter.subtitle}
                </CardDescription>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                {activeChapter.ctas.map((cta) => (
                  <Button key={cta.href + cta.label} asChild size="sm" variant="outline" className="text-xs font-semibold">
                    <Link href={cta.href}>
                      {cta.label}
                      <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                    </Link>
                  </Button>
                ))}
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-8 space-y-4">
              {activeChapter.turns.map((turn, tIdx) => {
                const isHost = turn.speaker === 'HOST';
                const isCurrentTurn = isPlaying && activeTurnIdx === tIdx;

                return (
                  <div
                    key={turn.id}
                    ref={(el) => {
                      turnRefs.current[turn.id] = el;
                    }}
                    onClick={() => startBrowserSpeechFrom(activeChapterIdx, tIdx, playbackSpeed)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        startBrowserSpeechFrom(activeChapterIdx, tIdx, playbackSpeed);
                      }
                    }}
                    className={cn(
                      'group rounded-2xl p-4 sm:p-5 border transition-all cursor-pointer',
                      isHost
                        ? 'bg-muted/40 border-border/70 sm:mr-12 hover:border-sky-500/40'
                        : 'bg-emerald-500/[0.06] border-emerald-500/25 sm:ml-12 hover:border-emerald-500/50',
                      isCurrentTurn &&
                        'ring-2 ring-emerald-500 border-emerald-500 bg-emerald-500/10 shadow-md'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full',
                            isHost
                              ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              : 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                          )}
                        >
                          {isHost ? 'Host' : 'Founder'}
                        </span>
                        {isCurrentTurn && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                            <Volume2 className="h-3.5 w-3.5 animate-pulse" />
                            Speaking...
                          </span>
                        )}
                      </div>

                      <span className="text-[11px] text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                        <Play className="h-3 w-3" />
                        Play from here
                      </span>
                    </div>

                    <p className="text-sm sm:text-base leading-relaxed text-foreground/95">
                      {turn.text}
                    </p>
                  </div>
                );
              })}

              {/* Chapter Footer Navigation */}
              <div className="pt-6 mt-4 border-t flex flex-wrap items-center justify-between gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={activeChapterIdx === 0}
                  onClick={() => handleSelectChapter(Math.max(0, activeChapterIdx - 1))}
                  className="gap-1.5"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Previous Chapter
                </Button>

                <div className="flex flex-wrap items-center gap-2">
                  {activeChapter.ctas.map((cta) => (
                    <Button
                      key={`bottom-${cta.href}-${cta.label}`}
                      asChild
                      size="sm"
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                    >
                      <Link href={cta.href}>
                        {cta.label}
                        <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                      </Link>
                    </Button>
                  ))}
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={activeChapterIdx >= PODCAST_CHAPTERS.length - 1}
                  onClick={() => handleSelectChapter(Math.min(PODCAST_CHAPTERS.length - 1, activeChapterIdx + 1))}
                  className="gap-1.5"
                >
                  Next Chapter
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* ── SEARCHABLE MASTER PLATFORM Q&A ENCYCLOPEDIA ── */}
        <section id="master-qa" aria-label="Complete Platform Q&A Guide" className="space-y-6 scroll-mt-20">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-bold">
              <BookOpen className="h-3.5 w-3.5" />
              <span>Public Platform Knowledgebase • {MASTER_QA_ITEMS.length} Plain-English Answers</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-black tracking-tight font-headline">
              Everything Community Hub Does — Answered
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              From free resident accounts and GPS travel prompts to our 70% local community give-back, 0%-commission mobile till, and Equal-Partner Community Networks — search or filter by role below.
            </p>
          </div>

          {/* Search & Category Filter Bar */}
          <div className="rounded-2xl border bg-card p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={qaSearch}
                  onChange={(e) => setQaSearch(e.target.value)}
                  placeholder="Search any feature or question (e.g. 70% give-back, mobile till, GPS commute, Inverness networks, couriers)..."
                  className="pl-10 h-11 text-sm"
                />
              </div>
              <Button variant="outline" size="sm" onClick={toggleExpandAllQa} className="h-11 px-4 text-xs font-semibold shrink-0">
                {allFilteredExpanded ? 'Collapse All Answers' : 'Expand All Answers'}
              </Button>
            </div>

            <div className="flex flex-wrap gap-2">
              {QA_CATEGORIES.map((cat) => {
                const Icon = CATEGORY_ICONS[cat.key];
                const count =
                  cat.key === 'all'
                    ? MASTER_QA_ITEMS.length
                    : MASTER_QA_ITEMS.filter((i) => i.category === cat.key).length;
                const active = qaCategory === cat.key;

                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setQaCategory(cat.key)}
                    className={cn(
                      'px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border',
                      active
                        ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                        : 'bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground border-border/60'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{cat.label}</span>
                    <span className={cn('text-[10px] px-1.5 py-0.2 rounded-full', active ? 'bg-white/20' : 'bg-background')}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accordion List */}
          {filteredQa.length === 0 ? (
            <Card className="p-10 text-center space-y-2 border-dashed">
              <HelpCircle className="h-10 w-10 text-muted-foreground mx-auto" />
              <h3 className="font-bold text-lg">No matching questions found</h3>
              <p className="text-xs text-muted-foreground">
                Try clearing your search term or switching back to &ldquo;All Topics&rdquo;.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setQaSearch('');
                  setQaCategory('all');
                }}
              >
                Reset Search &amp; Filters
              </Button>
            </Card>
          ) : (
            <Accordion
              type="multiple"
              value={openQaIds}
              onValueChange={setOpenQaIds}
              className="space-y-3"
            >
              {filteredQa.map((item) => {
                const catMeta = QA_CATEGORIES.find((c) => c.key === item.category);
                return (
                  <AccordionItem
                    key={item.id}
                    value={item.id}
                    className="rounded-2xl border bg-card px-5 sm:px-6 shadow-xs data-[state=open]:border-emerald-500/40 data-[state=open]:shadow-md transition-all"
                  >
                    <AccordionTrigger className="py-4 sm:py-5 hover:no-underline text-left gap-4">
                      <div className="space-y-1.5">
                        {catMeta && (
                          <Badge variant="outline" className="text-[10px] font-semibold">
                            {catMeta.label}
                          </Badge>
                        )}
                        <div className="text-base sm:text-lg font-bold leading-snug text-foreground">
                          {item.question}
                        </div>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent className="pb-5 pt-1 space-y-4 text-sm sm:text-base text-muted-foreground leading-relaxed">
                      <p>{item.answer}</p>

                      {item.highlights && item.highlights.length > 0 && (
                        <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                          {item.highlights.map((hl) => (
                            <li
                              key={hl}
                              className="flex items-start gap-2 text-xs font-semibold text-foreground bg-emerald-500/[0.07] border border-emerald-500/20 rounded-xl p-2.5"
                            >
                              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                              <span>{hl}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {item.ctaHref && item.ctaLabel && (
                        <div className="pt-1">
                          <Button asChild size="sm" variant="secondary" className="font-semibold text-xs gap-1.5">
                            <Link href={item.ctaHref}>
                              {item.ctaLabel}
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        </div>
                      )}
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>
          )}
        </section>

        {/* ── 5-MINUTE CHALLENGE CONVERSION FOOTER ── */}
        <section className="rounded-3xl border border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-sky-500/10 p-6 sm:p-10 text-center space-y-5">
          <Badge className="bg-emerald-600 text-white border-0 text-xs font-bold px-3 py-1">
            Take the 5-Minute Test
          </Badge>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight font-headline">
            Honestly — Why Wouldn&apos;t Your Town Have This?
          </h2>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Browse verified independent businesses with zero login, test-drive the Oakridge Show Home sandbox, or calculate how much recurring funding your local Community Council could generate.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button asChild size="lg" className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-2">
              <Link href="/public-directory">
                <Store className="h-4 w-4" />
                Browse Public Directory
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="font-bold gap-2 bg-background">
              <Link href="/showcase">
                <Sparkles className="h-4 w-4 text-emerald-600" />
                Try Oakridge Demo Sandbox
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="font-bold gap-2 bg-background">
              <Link href="/showcase/leader-value">
                <Briefcase className="h-4 w-4 text-amber-600" />
                Council Revenue Calculator
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary" className="font-bold gap-2">
              <Link href="/signup/account-type">
                View All 6 Account Types
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </section>
      </main>
    </div>
  );
}
