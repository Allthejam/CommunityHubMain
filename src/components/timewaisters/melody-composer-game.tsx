'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Play, Square, Trash2, Shuffle, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

type ComposerTone = 'marimba' | 'musicbox' | 'synth';

interface PitchRow {
  note: string;
  freq: number;
  color: string;
}

// High-to-low C Major Pentatonic (always sounds harmonious!)
const PITCH_ROWS: PitchRow[] = [
  { note: 'E5', freq: 659.25, color: 'bg-rose-500' },
  { note: 'D5', freq: 587.33, color: 'bg-orange-500' },
  { note: 'C5', freq: 523.25, color: 'bg-amber-500' },
  { note: 'A4', freq: 440.00, color: 'bg-emerald-500' },
  { note: 'G4', freq: 392.00, color: 'bg-teal-500' },
  { note: 'E4', freq: 329.63, color: 'bg-sky-500' },
  { note: 'D4', freq: 293.66, color: 'bg-indigo-500' },
  { note: 'C4', freq: 261.63, color: 'bg-purple-500' },
];

const emptyGrid = (): boolean[][] =>
  Array.from({ length: PITCH_ROWS.length }, () => Array(16).fill(false));

const buildPreset = (pairs: Array<[number, number]>): boolean[][] => {
  const g = emptyGrid();
  pairs.forEach(([r, c]) => {
    if (g[r] && c >= 0 && c < 16) g[r][c] = true;
  });
  return g;
};

const STARTER_MELODY = buildPreset([
  [7, 0], [5, 2], [4, 4], [2, 6],
  [3, 8], [4, 10], [5, 12], [7, 14],
  [2, 0], [0, 6], [1, 10], [2, 14],
]);

export function MelodyComposerGame() {
  const [grid, setGrid] = useState<boolean[][]>(() => STARTER_MELODY);
  const [tone, setTone] = useState<ComposerTone>('marimba');
  const [bpm, setBpm] = useState(118);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState<number>(-1);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const gridRef = useRef<boolean[][]>(grid);
  const toneRef = useRef<ComposerTone>(tone);

  useEffect(() => {
    gridRef.current = grid;
  }, [grid]);

  useEffect(() => {
    toneRef.current = tone;
  }, [tone]);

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

  const playPitch = useCallback(
    (freq: number) => {
      const ctx = ensureAudio();
      if (!ctx) return;
      const now = ctx.currentTime;
      const activeTone = toneRef.current;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      if (activeTone === 'marimba') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.28, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.35);
      } else if (activeTone === 'musicbox') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq * 2, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.22, now + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.55);
      } else {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1800, now);
        filter.frequency.exponentialRampToValueAtTime(450, now + 0.35);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.16, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.38);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.42);
        return;
      }

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.6);
    },
    [ensureAudio]
  );

  useEffect(() => {
    if (!isPlaying) {
      setCurrentStep(-1);
      return;
    }
    let step = 0;
    const stepMs = (60 / bpm / 2) * 1000; // 8th notes
    const tick = () => {
      setCurrentStep(step);
      const g = gridRef.current;
      PITCH_ROWS.forEach((row, rIdx) => {
        if (g[rIdx][step]) {
          playPitch(row.freq);
        }
      });
      step = (step + 1) % 16;
    };
    tick();
    const id = window.setInterval(tick, stepMs);
    return () => window.clearInterval(id);
  }, [isPlaying, bpm, playPitch]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const toggleCell = (r: number, c: number) => {
    setGrid((prev) => {
      const next = prev.map((row) => [...row]);
      next[r][c] = !next[r][c];
      if (next[r][c]) {
        playPitch(PITCH_ROWS[r].freq);
      }
      return next;
    });
  };

  const handleRandomize = () => {
    const g = emptyGrid();
    for (let c = 0; c < 16; c++) {
      if (Math.random() < 0.72) {
        const r = Math.floor(Math.random() * PITCH_ROWS.length);
        g[r][c] = true;
      }
    }
    setGrid(g);
  };

  return (
    <div className="w-full max-w-3xl mx-auto space-y-4">
      <Card className="overflow-hidden border-2 border-purple-500/30 shadow-md">
        <div className="bg-gradient-to-r from-slate-900 via-purple-900 to-teal-800 text-white p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
              <Sparkles className="h-5 w-5 text-amber-200" />
            </div>
            <div>
              <h3 className="font-black text-base tracking-tight">Mini Melody Composer</h3>
              <p className="text-xs text-purple-100/90">
                Paint Pentatonic Notes — Every Pattern Sounds Harmonious!
              </p>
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
              {isPlaying ? 'Stop' : 'Play Song'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleRandomize}
              className="bg-white/10 border-white/25 text-white hover:bg-white/20 text-xs gap-1"
            >
              <Shuffle className="h-3.5 w-3.5" /> Random
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setGrid(emptyGrid())}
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
              <Slider value={[bpm]} min={70} max={170} step={4} onValueChange={(v) => setBpm(v[0])} />
            </div>
            <span className="text-xs font-mono font-bold">{bpm} BPM</span>
          </div>

          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'marimba', label: 'Marimba' },
                { id: 'musicbox', label: 'Music Box' },
                { id: 'synth', label: 'Warm Synth' },
              ] as const
            ).map((opt) => (
              <Button
                key={opt.id}
                type="button"
                size="sm"
                variant={tone === opt.id ? 'default' : 'outline'}
                onClick={() => setTone(opt.id)}
                className="h-7 text-[11px] font-semibold"
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      {/* 8 x 16 Rainbow Composer Grid */}
      <Card className="p-3 sm:p-4 bg-slate-950 border-slate-800 overflow-x-auto">
        <div className="min-w-[540px] space-y-1.5">
          {PITCH_ROWS.map((row, rIdx) => (
            <div key={row.note} className="grid grid-cols-[44px_repeat(16,minmax(0,1fr))] gap-1 items-center">
              <button
                type="button"
                onClick={() => playPitch(row.freq)}
                className="text-left text-[11px] font-mono font-bold text-slate-300 hover:text-white"
              >
                {row.note}
              </button>
              {grid[rIdx].map((isOn, cIdx) => {
                const isCurrent = currentStep === cIdx;
                const isBeatStart = cIdx % 4 === 0;
                return (
                  <button
                    key={cIdx}
                    type="button"
                    onClick={() => toggleCell(rIdx, cIdx)}
                    className={cn(
                      'h-7 rounded-md border transition-all',
                      isOn
                        ? `${row.color} border-white/60 shadow-sm`
                        : isBeatStart
                          ? 'bg-slate-800 border-slate-700 hover:bg-slate-700'
                          : 'bg-slate-900 border-slate-800 hover:bg-slate-800',
                      isCurrent && 'ring-2 ring-amber-300 scale-105'
                    )}
                    aria-label={`${row.note} step ${cIdx + 1}`}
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
