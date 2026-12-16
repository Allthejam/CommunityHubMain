'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Play, Square, Sparkles, Volume2, Music } from 'lucide-react';
import { cn } from '@/lib/utils';

type VoiceType = 'piano' | 'epiano' | 'organ' | 'synth';

interface PianoKey {
  note: string;
  freq: number;
  isBlack: boolean;
  keyBind?: string;
  // Position index among white keys (0..14) for placing black keys cleanly
  whiteIndex: number;
}

const PIANO_KEYS: PianoKey[] = [
  { note: 'C4', freq: 261.63, isBlack: false, keyBind: 'A', whiteIndex: 0 },
  { note: 'C#4', freq: 277.18, isBlack: true, keyBind: 'W', whiteIndex: 0 },
  { note: 'D4', freq: 293.66, isBlack: false, keyBind: 'S', whiteIndex: 1 },
  { note: 'D#4', freq: 311.13, isBlack: true, keyBind: 'E', whiteIndex: 1 },
  { note: 'E4', freq: 329.63, isBlack: false, keyBind: 'D', whiteIndex: 2 },
  { note: 'F4', freq: 349.23, isBlack: false, keyBind: 'F', whiteIndex: 3 },
  { note: 'F#4', freq: 369.99, isBlack: true, keyBind: 'T', whiteIndex: 3 },
  { note: 'G4', freq: 392.00, isBlack: false, keyBind: 'G', whiteIndex: 4 },
  { note: 'G#4', freq: 415.30, isBlack: true, keyBind: 'Y', whiteIndex: 4 },
  { note: 'A4', freq: 440.00, isBlack: false, keyBind: 'H', whiteIndex: 5 },
  { note: 'A#4', freq: 466.16, isBlack: true, keyBind: 'U', whiteIndex: 5 },
  { note: 'B4', freq: 493.88, isBlack: false, keyBind: 'J', whiteIndex: 6 },
  { note: 'C5', freq: 523.25, isBlack: false, keyBind: 'K', whiteIndex: 7 },
  { note: 'C#5', freq: 554.37, isBlack: true, keyBind: 'O', whiteIndex: 7 },
  { note: 'D5', freq: 587.33, isBlack: false, keyBind: 'L', whiteIndex: 8 },
  { note: 'D#5', freq: 622.25, isBlack: true, keyBind: 'P', whiteIndex: 8 },
  { note: 'E5', freq: 659.25, isBlack: false, whiteIndex: 9 },
  { note: 'F5', freq: 698.46, isBlack: false, whiteIndex: 10 },
  { note: 'F#5', freq: 739.99, isBlack: true, whiteIndex: 10 },
  { note: 'G5', freq: 783.99, isBlack: false, whiteIndex: 11 },
  { note: 'G#5', freq: 830.61, isBlack: true, whiteIndex: 11 },
  { note: 'A5', freq: 880.00, isBlack: false, whiteIndex: 12 },
  { note: 'A#5', freq: 932.33, isBlack: true, whiteIndex: 12 },
  { note: 'B5', freq: 987.77, isBlack: false, whiteIndex: 13 },
  { note: 'C6', freq: 1046.50, isBlack: false, whiteIndex: 14 },
];

const WHITE_KEYS = PIANO_KEYS.filter((k) => !k.isBlack);
const BLACK_KEYS = PIANO_KEYS.filter((k) => k.isBlack);

const PIANO_TUNES: Record<string, { title: string; steps: Array<{ note: string; ms: number }> }> = {
  ode: {
    title: 'Ode to Joy',
    steps: [
      { note: 'E4', ms: 340 }, { note: 'E4', ms: 340 }, { note: 'F4', ms: 340 }, { note: 'G4', ms: 340 },
      { note: 'G4', ms: 340 }, { note: 'F4', ms: 340 }, { note: 'E4', ms: 340 }, { note: 'D4', ms: 340 },
      { note: 'C4', ms: 340 }, { note: 'C4', ms: 340 }, { note: 'D4', ms: 340 }, { note: 'E4', ms: 340 },
      { note: 'E4', ms: 500 }, { note: 'D4', ms: 200 }, { note: 'D4', ms: 620 },
    ],
  },
  auld: {
    title: 'Auld Lang Syne',
    steps: [
      { note: 'G4', ms: 340 }, { note: 'C5', ms: 500 }, { note: 'C5', ms: 220 }, { note: 'C5', ms: 340 },
      { note: 'E5', ms: 340 }, { note: 'D5', ms: 500 }, { note: 'C5', ms: 220 }, { note: 'D5', ms: 340 },
      { note: 'E5', ms: 340 }, { note: 'C5', ms: 500 }, { note: 'C5', ms: 220 }, { note: 'E5', ms: 340 },
      { note: 'G5', ms: 340 }, { note: 'A5', ms: 720 },
    ],
  },
  loch: {
    title: 'Loch Lomond',
    steps: [
      { note: 'C4', ms: 320 }, { note: 'F4', ms: 460 }, { note: 'F4', ms: 240 }, { note: 'G4', ms: 360 },
      { note: 'A4', ms: 460 }, { note: 'A4', ms: 240 }, { note: 'G4', ms: 360 }, { note: 'F4', ms: 360 },
      { note: 'D4', ms: 460 }, { note: 'C4', ms: 320 }, { note: 'C4', ms: 320 }, { note: 'F4', ms: 620 },
    ],
  },
};

const VOICE_OPTIONS: Array<{ id: VoiceType; label: string }> = [
  { id: 'piano', label: 'Grand Piano' },
  { id: 'epiano', label: 'Electric Piano' },
  { id: 'organ', label: 'Organ' },
  { id: 'synth', label: 'Retro Synth' },
];

export function PianoGame() {
  const [voice, setVoice] = useState<VoiceType>('piano');
  const [volume, setVolume] = useState(70);
  const [activeNotes, setActiveNotes] = useState<Set<string>>(new Set());
  const [selectedTune, setSelectedTune] = useState<string>('ode');
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [guideStepIdx, setGuideStepIdx] = useState<number | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const autoTimersRef = useRef<number[]>([]);

  const ensureAudio = useCallback(() => {
    if (typeof window === 'undefined') return null;
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const playNote = useCallback(
    (keyObj: PianoKey, durationSec = 0.9) => {
      const ctx = ensureAudio();
      if (!ctx) return;

      const now = ctx.currentTime;
      const gain = ctx.createGain();
      const peak = (volume / 100) * 0.35;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const osc2Gain = ctx.createGain();

      if (voice === 'piano') {
        osc1.type = 'triangle';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(keyObj.freq, now);
        osc2.frequency.setValueAtTime(keyObj.freq * 2, now);
        osc2Gain.gain.value = 0.25;
        filter.frequency.setValueAtTime(2600, now);
        filter.frequency.exponentialRampToValueAtTime(700, now + durationSec);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(peak, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);
      } else if (voice === 'epiano') {
        osc1.type = 'sine';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(keyObj.freq, now);
        osc2.frequency.setValueAtTime(keyObj.freq * 3, now);
        osc2Gain.gain.value = 0.12;
        filter.frequency.value = 3200;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(peak, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec * 1.15);
      } else if (voice === 'organ') {
        osc1.type = 'sawtooth';
        osc2.type = 'square';
        osc1.frequency.setValueAtTime(keyObj.freq, now);
        osc2.frequency.setValueAtTime(keyObj.freq * 2, now);
        osc2Gain.gain.value = 0.22;
        filter.frequency.value = 1800;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(peak * 0.7, now + 0.02);
        gain.gain.setValueAtTime(peak * 0.65, now + durationSec * 0.7);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);
      } else {
        osc1.type = 'sawtooth';
        osc2.type = 'sawtooth';
        osc1.frequency.setValueAtTime(keyObj.freq, now);
        osc2.frequency.setValueAtTime(keyObj.freq * 1.006, now);
        osc2Gain.gain.value = 0.45;
        filter.frequency.setValueAtTime(3400, now);
        filter.frequency.exponentialRampToValueAtTime(900, now + durationSec);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(peak * 0.75, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);
      }

      osc1.connect(filter);
      osc2.connect(osc2Gain);
      osc2Gain.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + durationSec + 0.08);
      osc2.stop(now + durationSec + 0.08);

      setActiveNotes((prev) => {
        const next = new Set(prev);
        next.add(keyObj.note);
        return next;
      });
      window.setTimeout(() => {
        setActiveNotes((prev) => {
          const next = new Set(prev);
          next.delete(keyObj.note);
          return next;
        });
      }, 240);

      // Advance guided play if active
      setGuideStepIdx((prev) => {
        if (prev === null) return null;
        const tune = PIANO_TUNES[selectedTune];
        if (tune && tune.steps[prev]?.note === keyObj.note) {
          return prev + 1 < tune.steps.length ? prev + 1 : 0;
        }
        return prev;
      });
    },
    [ensureAudio, voice, volume, selectedTune]
  );

  const stopAutoPlay = useCallback(() => {
    autoTimersRef.current.forEach((id) => window.clearTimeout(id));
    autoTimersRef.current = [];
    setIsAutoPlaying(false);
  }, []);

  const startAutoPlay = () => {
    stopAutoPlay();
    setGuideStepIdx(null);
    setIsAutoPlaying(true);
    const tune = PIANO_TUNES[selectedTune];
    if (!tune) return;

    let elapsed = 120;
    tune.steps.forEach((step) => {
      const keyObj = PIANO_KEYS.find((k) => k.note === step.note);
      if (!keyObj) return;
      const t = window.setTimeout(() => {
        playNote(keyObj, Math.max(0.45, step.ms / 1000));
      }, elapsed);
      autoTimersRef.current.push(t);
      elapsed += step.ms;
    });

    const endT = window.setTimeout(() => setIsAutoPlaying(false), elapsed + 100);
    autoTimersRef.current.push(endT);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const keyObj = PIANO_KEYS.find((k) => k.keyBind?.toLowerCase() === e.key.toLowerCase());
      if (keyObj) {
        e.preventDefault();
        playNote(keyObj);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playNote]);

  useEffect(() => {
    return () => {
      autoTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const currentGuideNote =
    guideStepIdx !== null ? PIANO_TUNES[selectedTune]?.steps[guideStepIdx]?.note : null;

  return (
    <div className="w-full max-w-3xl mx-auto space-y-4">
      <Card className="overflow-hidden border-2 border-indigo-500/30 shadow-md">
        <div className="bg-gradient-to-r from-slate-900 via-indigo-900 to-sky-800 text-white p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
              <Music className="h-5 w-5 text-sky-200" />
            </div>
            <div>
              <h3 className="font-black text-base tracking-tight">Interactive Piano &amp; Synth</h3>
              <p className="text-xs text-sky-100/85">2-Octave Keyboard (Tap Keys or Press A–L)</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {VOICE_OPTIONS.map((v) => (
              <Button
                key={v.id}
                type="button"
                size="sm"
                variant={voice === v.id ? 'secondary' : 'ghost'}
                onClick={() => setVoice(v.id)}
                className={cn(
                  'h-7 text-[11px] font-bold',
                  voice === v.id ? 'bg-white text-slate-950 hover:bg-white/90' : 'text-white/80 hover:text-white hover:bg-white/15'
                )}
              >
                {v.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="p-4 bg-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Volume2 className="h-4 w-4 text-muted-foreground" />
              <div className="w-28">
                <Slider value={[volume]} min={10} max={100} step={5} onValueChange={(v) => setVolume(v[0])} />
              </div>
              <span className="text-xs font-mono text-muted-foreground">{volume}%</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {Object.entries(PIANO_TUNES).map(([key, tune]) => (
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
                setGuideStepIdx(guideStepIdx !== null ? null : 0);
              }}
              className="gap-1.5 text-xs font-semibold"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {guideStepIdx !== null ? 'Exit Play-Along' : 'Play-Along Guide'}
            </Button>
            {guideStepIdx !== null && (
              <Badge className="bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-400/50 text-[11px] font-bold">
                Next Note: {currentGuideNote} ({guideStepIdx + 1}/{PIANO_TUNES[selectedTune].steps.length})
              </Badge>
            )}
          </div>
        </div>
      </Card>

      {/* Scrollable Piano Keyboard */}
      <Card className="p-3 sm:p-4 bg-slate-950 border-2 border-slate-800 shadow-xl overflow-x-auto">
        <div className="relative flex select-none touch-none min-w-[600px] h-48 sm:h-56">
          {/* White Keys */}
          {WHITE_KEYS.map((k) => {
            const isActive = activeNotes.has(k.note);
            const isGuided = currentGuideNote === k.note;
            return (
              <button
                key={k.note}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  playNote(k);
                }}
                className={cn(
                  'relative flex-1 h-full border border-slate-300 rounded-b-lg flex flex-col justify-end items-center pb-2.5 gap-1 transition-all',
                  isActive
                    ? 'bg-gradient-to-b from-sky-200 to-sky-400 translate-y-0.5 shadow-inner'
                    : isGuided
                      ? 'bg-gradient-to-b from-emerald-100 to-emerald-400 ring-2 ring-amber-400 z-10'
                      : 'bg-gradient-to-b from-white to-slate-100 hover:from-slate-50 hover:to-slate-200'
                )}
              >
                <span className="text-[11px] font-bold text-slate-700">{k.note}</span>
                {k.keyBind && (
                  <span className="hidden sm:inline-block text-[9px] font-mono text-slate-400 px-1 rounded bg-slate-200/70">
                    {k.keyBind}
                  </span>
                )}
              </button>
            );
          })}

          {/* Black Keys */}
          {BLACK_KEYS.map((k) => {
            const isActive = activeNotes.has(k.note);
            const isGuided = currentGuideNote === k.note;
            const leftPercent = ((k.whiteIndex + 0.68) / WHITE_KEYS.length) * 100;
            const widthPercent = (0.64 / WHITE_KEYS.length) * 100;
            return (
              <button
                key={k.note}
                type="button"
                style={{ left: `${leftPercent}%`, width: `${widthPercent}%` }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  playNote(k);
                }}
                className={cn(
                  'absolute top-0 h-[60%] z-20 rounded-b-md border border-slate-950 flex flex-col justify-end items-center pb-1.5 shadow-lg transition-all',
                  isActive
                    ? 'bg-gradient-to-b from-indigo-500 to-indigo-700 translate-y-0.5'
                    : isGuided
                      ? 'bg-gradient-to-b from-amber-400 to-amber-600 ring-2 ring-white'
                      : 'bg-gradient-to-b from-slate-800 to-slate-950 hover:from-slate-700'
                )}
              >
                <span className="text-[9px] font-bold text-slate-300">{k.note.replace(/\d/, '')}</span>
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
