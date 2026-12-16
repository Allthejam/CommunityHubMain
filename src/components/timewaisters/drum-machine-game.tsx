'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Play, Square, Trash2, Drum } from 'lucide-react';
import { cn } from '@/lib/utils';

type DrumId = 'kick' | 'snare' | 'hihat' | 'clap' | 'tom' | 'cowbell';

interface DrumTrack {
  id: DrumId;
  label: string;
  color: string;
  activeBg: string;
}

const DRUM_TRACKS: DrumTrack[] = [
  { id: 'kick', label: 'Kick', color: 'from-rose-500 to-red-600', activeBg: 'bg-rose-500' },
  { id: 'snare', label: 'Snare', color: 'from-amber-500 to-orange-600', activeBg: 'bg-amber-500' },
  { id: 'hihat', label: 'Hi-Hat', color: 'from-sky-500 to-cyan-600', activeBg: 'bg-sky-500' },
  { id: 'clap', label: 'Clap', color: 'from-purple-500 to-fuchsia-600', activeBg: 'bg-purple-500' },
  { id: 'tom', label: 'Tom', color: 'from-emerald-500 to-teal-600', activeBg: 'bg-emerald-500' },
  { id: 'cowbell', label: 'Cowbell', color: 'from-indigo-500 to-blue-600', activeBg: 'bg-indigo-500' },
];

type PatternGrid = Record<DrumId, boolean[]>;

const emptyPattern = (): PatternGrid => ({
  kick: Array(16).fill(false),
  snare: Array(16).fill(false),
  hihat: Array(16).fill(false),
  clap: Array(16).fill(false),
  tom: Array(16).fill(false),
  cowbell: Array(16).fill(false),
});

const makeRow = (indices: number[]) =>
  Array.from({ length: 16 }, (_, i) => indices.includes(i));

const PRESETS: Record<string, { name: string; bpm: number; grid: PatternGrid }> = {
  rock: {
    name: 'Classic Rock',
    bpm: 112,
    grid: {
      kick: makeRow([0, 6, 8, 10]),
      snare: makeRow([4, 12]),
      hihat: makeRow([0, 2, 4, 6, 8, 10, 12, 14]),
      clap: makeRow([]),
      tom: makeRow([14, 15]),
      cowbell: makeRow([]),
    },
  },
  dance: {
    name: 'Club Dance',
    bpm: 126,
    grid: {
      kick: makeRow([0, 4, 8, 12]),
      snare: makeRow([]),
      hihat: makeRow([2, 6, 10, 14]),
      clap: makeRow([4, 12]),
      tom: makeRow([15]),
      cowbell: makeRow([0, 6, 12]),
    },
  },
  hiphop: {
    name: 'Hip-Hop',
    bpm: 92,
    grid: {
      kick: makeRow([0, 3, 8, 10]),
      snare: makeRow([4, 12]),
      hihat: makeRow([0, 2, 4, 6, 7, 8, 10, 12, 14, 15]),
      clap: makeRow([4, 12]),
      tom: makeRow([]),
      cowbell: makeRow([]),
    },
  },
  march: {
    name: 'Highland March',
    bpm: 104,
    grid: {
      kick: makeRow([0, 4, 8, 12]),
      snare: makeRow([0, 2, 3, 4, 6, 8, 10, 11, 12, 14, 15]),
      hihat: makeRow([]),
      clap: makeRow([]),
      tom: makeRow([4, 12]),
      cowbell: makeRow([0, 8]),
    },
  },
};

export function DrumMachineGame() {
  const [grid, setGrid] = useState<PatternGrid>(() => PRESETS.rock.grid);
  const [bpm, setBpm] = useState(PRESETS.rock.bpm);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState<number>(-1);
  const [flashingPad, setFlashingPad] = useState<DrumId | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const noiseBufferRef = useRef<AudioBuffer | null>(null);
  const gridRef = useRef<PatternGrid>(grid);

  useEffect(() => {
    gridRef.current = grid;
  }, [grid]);

  const ensureAudio = useCallback(() => {
    if (typeof window === 'undefined') return null;
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      // Pre-generate 0.5s white noise buffer for snare/hihat/clap
      const buf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      noiseBufferRef.current = buf;
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const triggerDrum = useCallback(
    (id: DrumId, flash = false) => {
      const ctx = ensureAudio();
      if (!ctx) return;
      const now = ctx.currentTime;

      if (flash) {
        setFlashingPad(id);
        window.setTimeout(() => setFlashingPad((prev) => (prev === id ? null : prev)), 130);
      }

      if (id === 'kick') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
        gain.gain.setValueAtTime(0.85, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.26);
      } else if (id === 'snare') {
        if (noiseBufferRef.current) {
          const noise = ctx.createBufferSource();
          noise.buffer = noiseBufferRef.current;
          const filter = ctx.createBiquadFilter();
          filter.type = 'highpass';
          filter.frequency.value = 1000;
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.45, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
          noise.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          noise.start(now);
          noise.stop(now + 0.17);
        }
        const osc = ctx.createOscillator();
        const oGain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
        oGain.gain.setValueAtTime(0.4, now);
        oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.connect(oGain);
        oGain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (id === 'hihat') {
        if (noiseBufferRef.current) {
          const noise = ctx.createBufferSource();
          noise.buffer = noiseBufferRef.current;
          const filter = ctx.createBiquadFilter();
          filter.type = 'highpass';
          filter.frequency.value = 6500;
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.28, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
          noise.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          noise.start(now);
          noise.stop(now + 0.07);
        }
      } else if (id === 'clap') {
        if (noiseBufferRef.current) {
          [0, 0.015, 0.03].forEach((offset) => {
            const noise = ctx.createBufferSource();
            noise.buffer = noiseBufferRef.current!;
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.value = 1600;
            filter.Q.value = 1.2;
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.35, now + offset);
            gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.11);
            noise.connect(filter);
            filter.connect(gain);
            gain.connect(ctx.destination);
            noise.start(now + offset);
            noise.stop(now + offset + 0.12);
          });
        }
      } else if (id === 'tom') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(135, now);
        osc.frequency.exponentialRampToValueAtTime(68, now + 0.18);
        gain.gain.setValueAtTime(0.6, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.23);
      } else if (id === 'cowbell') {
        [540, 800].forEach((f) => {
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'square';
          osc.frequency.value = f;
          filter.type = 'bandpass';
          filter.frequency.value = 700;
          gain.gain.setValueAtTime(0.22, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.15);
        });
      }
    },
    [ensureAudio]
  );

  // Sequencer loop
  useEffect(() => {
    if (!isPlaying) {
      setCurrentStep(-1);
      return;
    }
    let step = 0;
    const stepMs = (60 / bpm / 4) * 1000; // 16th notes
    const tick = () => {
      setCurrentStep(step);
      const g = gridRef.current;
      DRUM_TRACKS.forEach((track) => {
        if (g[track.id][step]) {
          triggerDrum(track.id);
        }
      });
      step = (step + 1) % 16;
    };
    tick();
    const id = window.setInterval(tick, stepMs);
    return () => window.clearInterval(id);
  }, [isPlaying, bpm, triggerDrum]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const toggleCell = (id: DrumId, stepIdx: number) => {
    setGrid((prev) => ({
      ...prev,
      [id]: prev[id].map((val, i) => (i === stepIdx ? !val : val)),
    }));
  };

  return (
    <div className="w-full max-w-3xl mx-auto space-y-4">
      {/* Header & Controls */}
      <Card className="overflow-hidden border-2 border-rose-500/30 shadow-md">
        <div className="bg-gradient-to-r from-slate-900 via-rose-900 to-amber-800 text-white p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
              <Drum className="h-5 w-5 text-amber-200" />
            </div>
            <div>
              <h3 className="font-black text-base tracking-tight">Drum Pad &amp; Beat Maker</h3>
              <p className="text-xs text-amber-100/90">Tap Live Pads or Paint a 16-Step Loop</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => setIsPlaying((p) => !p)}
              className={cn(
                'font-bold text-xs gap-1.5',
                isPlaying ? 'bg-rose-500 hover:bg-rose-600 text-white' : 'bg-emerald-500 hover:bg-emerald-600 text-slate-950'
              )}
            >
              {isPlaying ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
              {isPlaying ? 'Stop Loop' : 'Play Beat'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setGrid(emptyPattern())}
              className="bg-white/10 border-white/25 text-white hover:bg-white/20 text-xs gap-1"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </Button>
          </div>
        </div>

        <div className="p-4 bg-card flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-muted-foreground">Tempo</span>
            <div className="w-32">
              <Slider value={[bpm]} min={70} max={160} step={2} onValueChange={(v) => setBpm(v[0])} />
            </div>
            <span className="text-xs font-mono font-bold">{bpm} BPM</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {Object.entries(PRESETS).map(([key, p]) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setGrid(p.grid);
                  setBpm(p.bpm);
                }}
                className="h-7 text-[11px] font-semibold"
              >
                {p.name}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      {/* Live Drum Pads */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {DRUM_TRACKS.map((track) => (
          <button
            key={track.id}
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerDrum(track.id, true);
            }}
            className={cn(
              'select-none touch-none py-4 px-2 rounded-xl bg-gradient-to-br text-white font-black text-xs shadow-md border-2 border-white/20 transition-transform active:scale-95',
              track.color,
              flashingPad === track.id && 'scale-95 ring-2 ring-white brightness-125'
            )}
          >
            {track.label}
          </button>
        ))}
      </div>

      {/* 16-Step Sequencer Grid */}
      <Card className="p-3 sm:p-4 bg-slate-950 border-slate-800 overflow-x-auto">
        <div className="min-w-[540px] space-y-2">
          {DRUM_TRACKS.map((track) => (
            <div key={track.id} className="grid grid-cols-[68px_repeat(16,minmax(0,1fr))] gap-1 items-center">
              <button
                type="button"
                onClick={() => triggerDrum(track.id, true)}
                className="text-left text-[11px] font-bold text-slate-300 hover:text-white truncate pr-1"
              >
                {track.label}
              </button>
              {grid[track.id].map((isOn, stepIdx) => {
                const isCurrent = currentStep === stepIdx;
                const isBeatStart = stepIdx % 4 === 0;
                return (
                  <button
                    key={stepIdx}
                    type="button"
                    onClick={() => toggleCell(track.id, stepIdx)}
                    className={cn(
                      'h-7 rounded-md border transition-all',
                      isOn
                        ? `${track.activeBg} border-white/50 shadow-sm`
                        : isBeatStart
                          ? 'bg-slate-800 border-slate-700 hover:bg-slate-700'
                          : 'bg-slate-900 border-slate-800 hover:bg-slate-800',
                      isCurrent && 'ring-2 ring-amber-300 scale-105'
                    )}
                    aria-label={`${track.label} step ${stepIdx + 1}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
