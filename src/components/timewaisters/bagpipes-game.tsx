'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Volume2, VolumeX, Play, Square, Music, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

// Classic 9-note Highland Bagpipe Chanter (A-Mixolydian, concert pitch A = 466.16 Hz / Bb)
interface ChanterNote {
  id: string;
  label: string;
  shortLabel: string;
  keyBind: string;
  freq: number;
}

const CHANTER_NOTES: ChanterNote[] = [
  { id: 'LG', label: 'Low G', shortLabel: 'G', keyBind: 'A', freq: 415.30 },
  { id: 'LA', label: 'Low A', shortLabel: 'A', keyBind: 'S', freq: 466.16 },
  { id: 'B', label: 'B', shortLabel: 'B', keyBind: 'D', freq: 523.25 },
  { id: 'C', label: 'C♯', shortLabel: 'C♯', keyBind: 'F', freq: 587.33 },
  { id: 'D', label: 'D', shortLabel: 'D', keyBind: 'G', freq: 622.25 },
  { id: 'E', label: 'E', shortLabel: 'E', keyBind: 'H', freq: 698.46 },
  { id: 'F', label: 'F♯', shortLabel: 'F♯', keyBind: 'J', freq: 783.99 },
  { id: 'HG', label: 'High G', shortLabel: 'G′', keyBind: 'K', freq: 830.61 },
  { id: 'HA', label: 'High A', shortLabel: 'A′', keyBind: 'L', freq: 932.33 },
];

interface TuneStep {
  noteId: string;
  ms: number;
}

const SCOTTISH_TUNES: Record<string, { title: string; steps: TuneStep[] }> = {
  scotland: {
    title: 'Scotland the Brave',
    steps: [
      { noteId: 'LA', ms: 460 }, { noteId: 'LA', ms: 340 }, { noteId: 'B', ms: 180 },
      { noteId: 'C', ms: 260 }, { noteId: 'LA', ms: 260 }, { noteId: 'C', ms: 260 }, { noteId: 'E', ms: 260 },
      { noteId: 'HA', ms: 460 }, { noteId: 'HA', ms: 340 }, { noteId: 'HA', ms: 180 },
      { noteId: 'HA', ms: 260 }, { noteId: 'F', ms: 260 }, { noteId: 'E', ms: 260 }, { noteId: 'C', ms: 260 },
      { noteId: 'D', ms: 440 }, { noteId: 'F', ms: 340 }, { noteId: 'D', ms: 180 },
      { noteId: 'C', ms: 260 }, { noteId: 'E', ms: 260 }, { noteId: 'C', ms: 260 }, { noteId: 'LA', ms: 260 },
      { noteId: 'B', ms: 440 }, { noteId: 'E', ms: 340 }, { noteId: 'D', ms: 180 },
      { noteId: 'C', ms: 300 }, { noteId: 'B', ms: 300 }, { noteId: 'LA', ms: 560 },
    ],
  },
  amazing: {
    title: 'Amazing Grace',
    steps: [
      { noteId: 'LA', ms: 360 }, { noteId: 'D', ms: 680 }, { noteId: 'F', ms: 220 }, { noteId: 'D', ms: 220 },
      { noteId: 'F', ms: 680 }, { noteId: 'E', ms: 340 }, { noteId: 'D', ms: 680 }, { noteId: 'B', ms: 340 },
      { noteId: 'LA', ms: 680 }, { noteId: 'LA', ms: 340 }, { noteId: 'D', ms: 680 }, { noteId: 'F', ms: 220 }, { noteId: 'D', ms: 220 },
      { noteId: 'F', ms: 680 }, { noteId: 'E', ms: 340 }, { noteId: 'HA', ms: 900 },
    ],
  },
  auld: {
    title: 'Auld Lang Syne',
    steps: [
      { noteId: 'LA', ms: 360 }, { noteId: 'D', ms: 520 }, { noteId: 'D', ms: 240 }, { noteId: 'D', ms: 360 },
      { noteId: 'F', ms: 360 }, { noteId: 'E', ms: 520 }, { noteId: 'D', ms: 240 }, { noteId: 'E', ms: 360 },
      { noteId: 'F', ms: 360 }, { noteId: 'D', ms: 520 }, { noteId: 'D', ms: 240 }, { noteId: 'F', ms: 360 },
      { noteId: 'HA', ms: 360 }, { noteId: 'HA', ms: 720 },
    ],
  },
};

export function BagpipesGame() {
  const [dronesOn, setDronesOn] = useState(false);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [volume, setVolume] = useState(65);
  const [selectedTune, setSelectedTune] = useState<string>('scotland');
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [guideStepIdx, setGuideStepIdx] = useState<number | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const droneNodesRef = useRef<{ oscs: OscillatorNode[]; gain: GainNode } | null>(null);
  const chanterNodesRef = useRef<{ osc1: OscillatorNode; osc2: OscillatorNode; gain: GainNode } | null>(null);
  const autoTimersRef = useRef<number[]>([]);

  const ensureAudio = useCallback(() => {
    if (typeof window === 'undefined') return null;
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = (volume / 100) * 0.45;
      master.connect(ctx.destination);
      audioCtxRef.current = ctx;
      masterGainRef.current = master;
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, [volume]);

  useEffect(() => {
    if (masterGainRef.current && audioCtxRef.current) {
      masterGainRef.current.gain.setTargetAtTime(
        (volume / 100) * 0.45,
        audioCtxRef.current.currentTime,
        0.04
      );
    }
  }, [volume]);

  const stopChanter = useCallback(() => {
    if (chanterNodesRef.current && audioCtxRef.current) {
      const { osc1, osc2, gain } = chanterNodesRef.current;
      const now = audioCtxRef.current.currentTime;
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0.0001, now, 0.025);
        osc1.stop(now + 0.12);
        osc2.stop(now + 0.12);
      } catch {}
      chanterNodesRef.current = null;
    }
    setActiveNoteId(null);
  }, []);

  const stopDrones = useCallback(() => {
    if (droneNodesRef.current && audioCtxRef.current) {
      const { oscs, gain } = droneNodesRef.current;
      const now = audioCtxRef.current.currentTime;
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0.0001, now, 0.12);
        oscs.forEach((o) => o.stop(now + 0.45));
      } catch {}
      droneNodesRef.current = null;
    }
    setDronesOn(false);
  }, []);

  const startDrones = useCallback(() => {
    const ctx = ensureAudio();
    if (!ctx || !masterGainRef.current) return;
    if (droneNodesRef.current) return;

    const now = ctx.currentTime;
    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.0001, now);
    droneGain.gain.exponentialRampToValueAtTime(0.32, now + 0.45);

    // Warm reedy lowpass filter for bass + twin tenor drones
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 680;
    filter.Q.value = 2.2;

    filter.connect(droneGain);
    droneGain.connect(masterGainRef.current);

    // Bass drone (A2 = 116.54 Hz) + 2 slightly detuned Tenor drones (A3 = 233.08 Hz)
    const freqs = [116.54, 232.6, 233.5];
    const oscs = freqs.map((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sawtooth' : 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.connect(filter);
      osc.start(now);
      return osc;
    });

    droneNodesRef.current = { oscs, gain: droneGain };
    setDronesOn(true);
  }, [ensureAudio]);

  const toggleDrones = () => {
    if (dronesOn) stopDrones();
    else startDrones();
  };

  const playChanterNote = useCallback(
    (note: ChanterNote) => {
      const ctx = ensureAudio();
      if (!ctx || !masterGainRef.current) return;

      // Stop previous chanter tone cleanly
      if (chanterNodesRef.current) {
        const { osc1, osc2, gain } = chanterNodesRef.current;
        const now = ctx.currentTime;
        try {
          gain.gain.cancelScheduledValues(now);
          gain.gain.setTargetAtTime(0.0001, now, 0.015);
          osc1.stop(now + 0.08);
          osc2.stop(now + 0.08);
        } catch {}
      }

      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.42, now + 0.025);

      // Reedy chanter formant filter (nasal midrange resonance)
      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = Math.min(note.freq * 2.1, 2100);
      bandpass.Q.value = 1.6;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 2800;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(note.freq, now);

      const osc2 = ctx.createOscillator();
      osc2.type = 'square';
      osc2.frequency.setValueAtTime(note.freq * 1.003, now);

      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = 0.35;

      osc1.connect(bandpass);
      osc2.connect(osc2Gain);
      osc2Gain.connect(bandpass);
      bandpass.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(masterGainRef.current);

      osc1.start(now);
      osc2.start(now);

      chanterNodesRef.current = { osc1, osc2, gain };
      setActiveNoteId(note.id);

      // Advance guided play if active and matching
      setGuideStepIdx((prev) => {
        if (prev === null) return null;
        const tune = SCOTTISH_TUNES[selectedTune];
        if (!tune) return null;
        if (tune.steps[prev]?.noteId === note.id) {
          return prev + 1 < tune.steps.length ? prev + 1 : 0;
        }
        return prev;
      });
    },
    [ensureAudio, selectedTune]
  );

  const stopAutoPlay = useCallback(() => {
    autoTimersRef.current.forEach((id) => window.clearTimeout(id));
    autoTimersRef.current = [];
    setIsAutoPlaying(false);
    stopChanter();
  }, [stopChanter]);

  const startAutoPlay = () => {
    stopAutoPlay();
    setGuideStepIdx(null);
    if (!dronesOn) startDrones();
    setIsAutoPlaying(true);

    const tune = SCOTTISH_TUNES[selectedTune];
    if (!tune) return;

    let elapsed = 220;
    tune.steps.forEach((step) => {
      const note = CHANTER_NOTES.find((n) => n.id === step.noteId);
      if (!note) return;
      const t = window.setTimeout(() => {
        playChanterNote(note);
      }, elapsed);
      autoTimersRef.current.push(t);
      elapsed += step.ms;
    });

    const endTimer = window.setTimeout(() => {
      stopChanter();
      setIsAutoPlaying(false);
    }, elapsed + 100);
    autoTimersRef.current.push(endTimer);
  };

  // Keyboard support (A-L)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const note = CHANTER_NOTES.find((n) => n.keyBind.toLowerCase() === e.key.toLowerCase());
      if (note) {
        e.preventDefault();
        playChanterNote(note);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const note = CHANTER_NOTES.find((n) => n.keyBind.toLowerCase() === e.key.toLowerCase());
      if (note) {
        stopChanter();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [playChanterNote, stopChanter]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      autoTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const currentGuideNoteId =
    guideStepIdx !== null ? SCOTTISH_TUNES[selectedTune]?.steps[guideStepIdx]?.noteId : null;

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4">
      {/* Tartan-inspired Top Control Banner */}
      <Card className="overflow-hidden border-2 border-emerald-700/40 shadow-md">
        <div className="bg-gradient-to-r from-slate-900 via-emerald-900 to-indigo-950 text-white p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-2xl">
              🏴󠁧󠁢󠁳󠁣󠁴󠁿
            </div>
            <div>
              <h3 className="font-black text-base tracking-tight">Great Highland Bagpipes</h3>
              <p className="text-xs text-emerald-200/90">
                Bass &amp; Tenor Drones + 9-Note Chanter (Keys A–L or Tap)
              </p>
            </div>
          </div>

          <Button
            type="button"
            onClick={toggleDrones}
            className={cn(
              'font-bold text-xs gap-2 shadow-sm',
              dronesOn
                ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            )}
          >
            {dronesOn ? <Volume2 className="h-4 w-4 animate-pulse" /> : <VolumeX className="h-4 w-4" />}
            {dronesOn ? 'Drones Active (Stop)' : 'Inflate Bag (Start Drones)'}
          </Button>
        </div>

        <div className="p-4 bg-card space-y-4">
          {/* Volume & Tune Selector */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 flex-1 min-w-[180px]">
              <Volume2 className="h-4 w-4 text-muted-foreground shrink-0" />
              <span className="text-xs font-semibold text-muted-foreground">Volume</span>
              <div className="w-28 sm:w-36">
                <Slider value={[volume]} min={10} max={100} step={5} onValueChange={(v) => setVolume(v[0])} />
              </div>
              <span className="text-xs font-mono text-muted-foreground">{volume}%</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {Object.entries(SCOTTISH_TUNES).map(([key, tune]) => (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  variant={selectedTune === key ? 'default' : 'outline'}
                  onClick={() => {
                    stopAutoPlay();
                    setSelectedTune(key);
                    if (guideStepIdx !== null) setGuideStepIdx(0);
                  }}
                  className="h-7 text-[11px] font-semibold"
                >
                  {tune.title}
                </Button>
              ))}
            </div>
          </div>

          {/* Play-Along Controls */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t">
            {isAutoPlaying ? (
              <Button type="button" size="sm" variant="destructive" onClick={stopAutoPlay} className="gap-1.5 text-xs font-bold">
                <Square className="h-3.5 w-3.5 fill-current" /> Stop Demo
              </Button>
            ) : (
              <Button type="button" size="sm" onClick={startAutoPlay} className="gap-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white">
                <Play className="h-3.5 w-3.5 fill-current" /> Auto-Play Tune
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant={guideStepIdx !== null ? 'default' : 'outline'}
              onClick={() => {
                stopAutoPlay();
                if (guideStepIdx !== null) {
                  setGuideStepIdx(null);
                } else {
                  if (!dronesOn) startDrones();
                  setGuideStepIdx(0);
                }
              }}
              className="gap-1.5 text-xs font-semibold"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {guideStepIdx !== null ? 'Exit Guided Mode' : 'Learn / Follow Notes'}
            </Button>

            {guideStepIdx !== null && (
              <Badge className="bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-400/50 text-[11px] font-bold">
                Press highlighted note ({guideStepIdx + 1}/{SCOTTISH_TUNES[selectedTune].steps.length})
              </Badge>
            )}
          </div>
        </div>
      </Card>

      {/* Playable 9-Note Chanter */}
      <Card className="p-4 sm:p-5 bg-gradient-to-b from-amber-950/90 to-slate-950 border-2 border-amber-700/40 shadow-xl">
        <div className="flex items-center justify-between mb-3 text-amber-200/90 text-xs">
          <span className="font-bold flex items-center gap-1.5">
            <Music className="h-4 w-4 text-amber-400" />
            Highland Chanter — Hold or Tap Notes
          </span>
          <span className="font-mono text-[11px] opacity-80">
            {activeNoteId ? `Playing: ${CHANTER_NOTES.find((n) => n.id === activeNoteId)?.label}` : 'Ready'}
          </span>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-9 gap-2">
          {CHANTER_NOTES.map((note) => {
            const isActive = activeNoteId === note.id;
            const isGuidedNext = currentGuideNoteId === note.id;
            return (
              <button
                key={note.id}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  playChanterNote(note);
                }}
                onPointerUp={stopChanter}
                onPointerLeave={() => {
                  if (activeNoteId === note.id) stopChanter();
                }}
                className={cn(
                  'select-none touch-none rounded-xl py-4 sm:py-6 px-2 flex flex-col items-center justify-between gap-1.5 border-2 transition-all duration-100',
                  isActive
                    ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 border-white scale-95 shadow-lg'
                    : isGuidedNext
                      ? 'bg-gradient-to-b from-emerald-500 to-teal-600 text-white border-amber-300 ring-2 ring-amber-300 animate-pulse shadow-md'
                      : 'bg-gradient-to-b from-slate-800 to-slate-900 text-amber-100 border-amber-700/50 hover:border-amber-400/80'
                )}
              >
                <span className="text-base sm:text-lg font-black">{note.shortLabel}</span>
                <span className="text-[10px] font-medium opacity-80">{note.label}</span>
                <span className="hidden sm:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/30">
                  {note.keyBind}
                </span>
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
