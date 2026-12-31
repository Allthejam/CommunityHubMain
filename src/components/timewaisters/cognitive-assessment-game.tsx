'use client';

import * as React from 'react';
import Link from 'next/link';
import { doc } from 'firebase/firestore';
import {
  Brain,
  Clock,
  PauseCircle,
  ArrowRight,
  Download,
  Copy,
  Share2,
  CheckCircle2,
  Award,
  Lock,
  Globe,
  Sparkles,
  RotateCcw,
  ExternalLink,
  X,
} from 'lucide-react';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { useActiveCommunityId } from '@/hooks/use-active-community-id';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  saveCognitiveAssessmentResultAction,
  getCognitiveLeaderboardAction,
  type CommunityCognitiveStandingRow,
  type SavedCognitiveCertificate,
} from '@/lib/actions/cognitiveAssessmentActions';
import {
  downloadCognitiveCertificatePng,
  getCertificateVerifyUrl,
  getCognitiveChallengeUrl,
  renderQrToCanvas,
} from '@/lib/cognitive-certificate-export';

const SECRET_WORDS = ['THISTLE', 'GRANITE', 'HEATHER', 'COMPASS', 'LANTERN', 'HARBOUR', 'SUMMIT'];
const FLASH_LETTERS = ['K', 'M', 'P', 'R', 'T', 'V', 'W', 'X', 'Z'];

type StageNumber = 1 | 2 | 3;

type QuizOption = {
  label: string;
  html?: string;
  isCorrect: boolean;
};

type QuizQuestion = {
  id: number;
  stage: StageNumber;
  category: 'Fluid Reasoning' | 'Visual Processing' | 'Working Memory';
  prompt: string;
  visualHtml?: string | null;
  isVisualOptions?: boolean;
  flashText?: string;
  flashSeconds?: number;
  options: QuizOption[];
};

type AnswerRecord = {
  id: number;
  stage: StageNumber;
  category: string;
  prompt: string;
  userAnswer: string;
  correctAnswer: string;
  correct: boolean;
  timeSec: number;
};

const STAGE_META: Record<
  StageNumber,
  {
    name: string;
    fullTitle: string;
    badgeClass: string;
    nextTitle: string;
    nextDesc: string;
  }
> = {
  1: {
    name: 'Fluid Reasoning',
    fullTitle: 'Stage 1 of 3: Fluid Reasoning',
    badgeClass:
      'px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
    nextTitle: 'Stage 2: Visual & Spatial Processing',
    nextDesc:
      '12 procedural shape, rotation, reflection, and matrix puzzles. Take a quick breather and click continue whenever you are ready.',
  },
  2: {
    name: 'Visual Processing',
    fullTitle: 'Stage 2 of 3: Visual Processing',
    badgeClass:
      'px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    nextTitle: 'Stage 3: Working Memory & Mental Agility',
    nextDesc:
      'Recall checks from the start of the test, brief 4-second memory flash cards, mental agility chains, and crisp verbal analogies.',
  },
  3: {
    name: 'Working Memory',
    fullTitle: 'Stage 3 of 3: Working Memory',
    badgeClass:
      'px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    nextTitle: '',
    nextDesc: '',
  },
};

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateDistinctCode(len = 4): string {
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  return shuffle(digits).slice(0, len).join('');
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function ordinalSuffix(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function normalCDF(x: number, mean = 100, sd = 15): number {
  const z = (x - mean) / (sd * Math.sqrt(2));
  const t = 1 / (1 + 0.3275911 * Math.abs(z));
  const a1 = 0.254829592,
    a2 = -0.284496736,
    a3 = 1.421413741,
    a4 = -1.453152027,
    a5 = 1.061405429;
  const erf =
    1 -
    (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) *
      Math.exp(-z * z);
  return 0.5 * (1 + (z < 0 ? -1 : 1) * erf);
}

/* ─── Procedural SVG Helpers for Stage 2 ─── */
function svgArrowTile(angleDeg: number, colour = '#4f46e5') {
  return `<svg viewBox="0 0 80 80" class="w-16 h-16 sm:w-20 sm:h-20"><rect x="4" y="4" width="72" height="72" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/><g transform="rotate(${angleDeg} 40 40)"><path d="M40 16 L54 34 H45 V62 H35 V34 H26 Z" fill="${colour}"/><circle cx="40" cy="54" r="4" fill="#10b981"/></g></svg>`;
}

function svgPointerTile(angleDeg: number) {
  return `<svg viewBox="0 0 80 80" class="w-16 h-16 sm:w-20 sm:h-20"><rect x="4" y="4" width="72" height="72" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/><circle cx="40" cy="40" r="24" fill="none" stroke="#e2e8f0" stroke-width="2"/><g transform="rotate(${angleDeg} 40 40)"><line x1="40" y1="40" x2="40" y2="16" stroke="#0f172a" stroke-width="4" stroke-linecap="round"/><circle cx="40" cy="18" r="5" fill="#4f46e5"/></g><circle cx="40" cy="40" r="4" fill="#0f172a"/></svg>`;
}

function svgShapeCell(shape: 'circle' | 'square' | 'triangle', colour: string, hollow = false) {
  const fill = hollow ? '#ffffff' : colour;
  let inner = '';
  if (shape === 'circle') {
    inner = `<circle cx="30" cy="30" r="15" fill="${fill}" stroke="${colour}" stroke-width="3.5"/>`;
  } else if (shape === 'square') {
    inner = `<rect x="16" y="16" width="28" height="28" rx="4" fill="${fill}" stroke="${colour}" stroke-width="3.5"/>`;
  } else {
    inner = `<polygon points="30,13 46,45 14,45" fill="${fill}" stroke="${colour}" stroke-width="3.5" stroke-linejoin="round"/>`;
  }
  return `<svg viewBox="0 0 60 60" class="w-12 h-12 sm:w-14 sm:h-14"><rect x="2" y="2" width="56" height="56" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>${inner}</svg>`;
}

function svgDotBox(count: number, filled: boolean) {
  const pos: Record<number, number[][]> = {
    1: [[30, 30]],
    2: [[20, 30], [40, 30]],
    3: [[30, 18], [18, 40], [42, 40]],
    4: [[20, 20], [40, 20], [20, 40], [40, 40]],
    5: [[18, 18], [42, 18], [30, 30], [18, 42], [42, 42]],
  };
  const dots = (pos[count] || [])
    .map(
      ([cx, cy]) =>
        `<circle cx="${cx}" cy="${cy}" r="5.5" fill="${filled ? '#4f46e5' : '#ffffff'}" stroke="#4f46e5" stroke-width="2.5"/>`
    )
    .join('');
  return `<svg viewBox="0 0 60 60" class="w-14 h-14 sm:w-16 sm:h-16"><rect x="2" y="2" width="56" height="56" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>${dots}</svg>`;
}

function svgQuadrantDot(quadrantIndex: number) {
  const coords = [[22, 22], [58, 22], [58, 58], [22, 58]];
  const [cx, cy] = coords[quadrantIndex % 4];
  return `<svg viewBox="0 0 80 80" class="w-16 h-16 sm:w-20 sm:h-20"><rect x="4" y="4" width="72" height="72" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/><line x1="40" y1="6" x2="40" y2="74" stroke="#e2e8f0" stroke-width="2"/><line x1="6" y1="40" x2="74" y2="40" stroke="#e2e8f0" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="9" fill="#10b981"/></svg>`;
}

function svgBarsTile(heights: number[]) {
  const bars = heights
    .map((h, i) => {
      const bh = h * 11;
      const y = 64 - bh;
      const x = 15 + i * 19;
      return `<rect x="${x}" y="${y}" width="12" height="${bh}" rx="3" fill="#4f46e5"/>`;
    })
    .join('');
  return `<svg viewBox="0 0 80 80" class="w-16 h-16 sm:w-20 sm:h-20"><rect x="4" y="4" width="72" height="72" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>${bars}</svg>`;
}

function svgAsymmetricL(angleDeg: number, mirrored = false) {
  const scaleX = mirrored ? -1 : 1;
  return `<svg viewBox="0 0 80 80" class="w-16 h-16"><rect x="4" y="4" width="72" height="72" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/><g transform="translate(40 40) rotate(${angleDeg}) scale(${scaleX} 1) translate(-40 -40)"><path d="M26 18 H38 V50 H56 V62 H26 Z" fill="#0f172a"/><circle cx="50" cy="28" r="6" fill="#10b981"/></g></svg>`;
}

function svgMirrorFlag(mirrored = false, flippedV = false) {
  const sx = mirrored ? -1 : 1;
  const sy = flippedV ? -1 : 1;
  return `<svg viewBox="0 0 80 80" class="w-16 h-16"><rect x="4" y="4" width="72" height="72" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/><g transform="translate(40 40) scale(${sx} ${sy}) translate(-40 -40)"><rect x="22" y="16" width="6" height="48" rx="2" fill="#0f172a"/><polygon points="28,16 58,28 28,40" fill="#4f46e5"/><circle cx="48" cy="54" r="6" fill="#f59e0b"/></g></svg>`;
}

function svgDualMarker(topPos: number, botPos: number) {
  const xs = [20, 40, 60];
  return `<svg viewBox="0 0 80 80" class="w-16 h-16 sm:w-20 sm:h-20"><rect x="4" y="4" width="72" height="72" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/><line x1="12" y1="26" x2="68" y2="26" stroke="#e2e8f0" stroke-width="2"/><line x1="12" y1="54" x2="68" y2="54" stroke="#e2e8f0" stroke-width="2"/><circle cx="${xs[topPos]}" cy="26" r="7" fill="#4f46e5"/><rect x="${xs[botPos] - 7}" y="47" width="14" height="14" rx="3" fill="#10b981"/></svg>`;
}

function svgPolygonTile(sides: number) {
  const cx = 40,
    cy = 40,
    r = 22;
  const pts: string[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (Math.PI * 2 * i) / sides - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return `<svg viewBox="0 0 80 80" class="w-16 h-16 sm:w-20 sm:h-20"><rect x="4" y="4" width="72" height="72" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/><polygon points="${pts.join(' ')}" fill="#eef2ff" stroke="#4f46e5" stroke-width="3" stroke-linejoin="round"/></svg>`;
}

function svgPieSlice(quadrants: number[]) {
  const paths: Record<number, string> = {
    0: 'M40,40 L40,16 A24,24 0 0,1 64,40 Z',
    1: 'M40,40 L64,40 A24,24 0 0,1 40,64 Z',
    2: 'M40,40 L40,64 A24,24 0 0,1 16,40 Z',
    3: 'M40,40 L16,40 A24,24 0 0,1 40,16 Z',
  };
  const filled = quadrants.map((q) => `<path d="${paths[q]}" fill="#4f46e5"/>`).join('');
  return `<svg viewBox="0 0 80 80" class="w-16 h-16 sm:w-20 sm:h-20"><rect x="4" y="4" width="72" height="72" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/><circle cx="40" cy="40" r="24" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>${filled}<line x1="40" y1="16" x2="40" y2="64" stroke="#cbd5e1" stroke-width="1.5"/><line x1="16" y1="40" x2="64" y2="40" stroke="#cbd5e1" stroke-width="1.5"/></svg>`;
}

function svgCubeNet() {
  return `<svg viewBox="0 0 220 150" class="w-52 h-36"><rect x="65" y="10" width="40" height="40" rx="4" fill="#eef2ff" stroke="#4f46e5" stroke-width="2"/><text x="85" y="36" text-anchor="middle" font-weight="800" font-size="16" fill="#1e1b4b">A</text><rect x="25" y="50" width="40" height="40" rx="4" fill="#ffffff" stroke="#4f46e5" stroke-width="2"/><text x="45" y="76" text-anchor="middle" font-weight="800" font-size="16" fill="#1e1b4b">B</text><rect x="65" y="50" width="40" height="40" rx="4" fill="#dcfce7" stroke="#10b981" stroke-width="2"/><text x="85" y="76" text-anchor="middle" font-weight="800" font-size="16" fill="#064e3b">C</text><rect x="105" y="50" width="40" height="40" rx="4" fill="#ffffff" stroke="#4f46e5" stroke-width="2"/><text x="125" y="76" text-anchor="middle" font-weight="800" font-size="16" fill="#1e1b4b">D</text><rect x="145" y="50" width="40" height="40" rx="4" fill="#ffffff" stroke="#4f46e5" stroke-width="2"/><text x="165" y="76" text-anchor="middle" font-weight="800" font-size="16" fill="#1e1b4b">E</text><rect x="65" y="90" width="40" height="40" rx="4" fill="#eef2ff" stroke="#4f46e5" stroke-width="2"/><text x="85" y="116" text-anchor="middle" font-weight="800" font-size="16" fill="#1e1b4b">F</text></svg>`;
}

function makeTextOpts(options: string[], correctIdx: number): QuizOption[] {
  return shuffle(
    options.map((label, idx) => ({
      label,
      isCorrect: idx === correctIdx,
    }))
  );
}

function makeVisualOpts(htmlList: string[], labels: string[], correctIdx: number): QuizOption[] {
  return shuffle(
    htmlList.map((html, idx) => ({
      html,
      label: labels[idx],
      isCorrect: idx === correctIdx,
    }))
  );
}

function build36Questions(code: string, word: string): QuizQuestion[] {
  const d1 = Number(code[0]);
  const d2 = code[1];
  const d3 = Number(code[2]);
  const d4 = code[3];
  const sum13 = String(d1 + d3);

  const digitOpts = (correctStr: string): QuizOption[] => {
    const pool = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].filter((d) => d !== correctStr);
    const all = [correctStr, ...shuffle(pool).slice(0, 3)];
    return shuffle(all.map((label) => ({ label, isCorrect: label === correctStr })));
  };

  const numOpts = (correctNum: number): QuizOption[] => {
    const c = String(correctNum);
    const candidates = [correctNum - 2, correctNum - 1, correctNum + 1, correctNum + 2, correctNum + 3]
      .filter((n) => n > 0 && String(n) !== c)
      .map(String);
    const all = [c, ...shuffle(candidates).slice(0, 3)];
    return shuffle(all.map((label) => ({ label, isCorrect: label === c })));
  };

  const wordChoices = [word, ...shuffle(SECRET_WORDS.filter((w) => w !== word)).slice(0, 3)];
  const wordOpts = shuffle(wordChoices.map((label) => ({ label, isCorrect: label === word })));

  // Dynamic 5-character flash sequence for Q29 (e.g. K 7 M 4 P)
  const fLetters = shuffle(FLASH_LETTERS).slice(0, 3);
  const fDigits = generateDistinctCode(2);
  const flash29Chars = [fLetters[0], fDigits[0], fLetters[1], fDigits[1], fLetters[2]];
  const flash29Correct = flash29Chars[2]; // Middle character
  const flash29Pool = [flash29Chars[1], flash29Chars[2], flash29Chars[3], flash29Chars[4]];

  // Dynamic 5-digit flash sequence for Q30
  const flash30Digits = generateDistinctCode(5).split('');
  // Reading backwards, 2nd digit is index 3 (4th from left)
  const flash30Correct = flash30Digits[3];
  const flash30Pool = [flash30Digits[1], flash30Digits[2], flash30Digits[3], flash30Digits[4]];

  return [
    /* ─── STAGE 1: FLUID REASONING & LOGIC (Q1–Q12) ─── */
    {
      id: 1,
      stage: 1,
      category: 'Fluid Reasoning',
      prompt: 'A Highland farmer has 15 sheep. All but 8 die during a harsh winter. How many sheep are left?',
      options: makeTextOpts(['7', '8', '15', '0'], 1),
    },
    {
      id: 2,
      stage: 1,
      category: 'Fluid Reasoning',
      prompt: 'You overtake the person in 3rd place during a local 10k race. What place are you in now?',
      options: makeTextOpts(['1st place', '2nd place', '3rd place', '4th place'], 2),
    },
    {
      id: 3,
      stage: 1,
      category: 'Fluid Reasoning',
      prompt: 'What number comes next in this geometric sequence?  2, 4, 8, 16, ___',
      options: makeTextOpts(['24', '30', '32', '36'], 2),
    },
    {
      id: 4,
      stage: 1,
      category: 'Fluid Reasoning',
      prompt: 'What number comes next in this sequence?  2, 6, 12, 20, 30, ___',
      options: makeTextOpts(['38', '40', '42', '44'], 2),
    },
    {
      id: 5,
      stage: 1,
      category: 'Fluid Reasoning',
      prompt: 'Which number completes this Fibonacci-style sequence?  1, 1, 2, 3, 5, 8, 13, ___',
      options: makeTextOpts(['19', '20', '21', '22'], 2),
    },
    {
      id: 6,
      stage: 1,
      category: 'Fluid Reasoning',
      prompt: 'What number comes next in this alternating sequence?  10, 12, 9, 11, 8, 10, ___',
      options: makeTextOpts(['7', '8', '9', '12'], 0),
    },
    {
      id: 7,
      stage: 1,
      category: 'Fluid Reasoning',
      prompt:
        'All cairns on this ridge are made of granite. Some granite structures are over 200 years old. Which statement MUST be true?',
      options: makeTextOpts(
        [
          'All cairns on this ridge are over 200 years old',
          'No cairns on this ridge are made of sandstone',
          'Every granite structure is a cairn',
          'Some cairns are definitely over 200 years old',
        ],
        1
      ),
    },
    {
      id: 8,
      stage: 1,
      category: 'Fluid Reasoning',
      prompt: 'If 5 bakery ovens bake 5 loaves in 5 minutes, how long does it take 100 ovens to bake 100 loaves?',
      options: makeTextOpts(['1 minute', '5 minutes', '20 minutes', '100 minutes'], 1),
    },
    {
      id: 9,
      stage: 1,
      category: 'Fluid Reasoning',
      prompt:
        'A bat and a ball cost £1.10 in total. The bat costs £1.00 more than the ball. How much does the ball cost?',
      options: makeTextOpts(['10p', '5p', '15p', '1p'], 1),
    },
    {
      id: 10,
      stage: 1,
      category: 'Fluid Reasoning',
      prompt: 'Which number is the odd one out based on its mathematical property?  9, 16, 25, 32, 49',
      options: makeTextOpts(['9', '16', '32', '49'], 2),
    },
    {
      id: 11,
      stage: 1,
      category: 'Fluid Reasoning',
      prompt: 'In a code, SCOT = 19-3-15-20. What letter does the number 13 represent?',
      options: makeTextOpts(['L', 'M', 'N', 'O'], 1),
    },
    {
      id: 12,
      stage: 1,
      category: 'Fluid Reasoning',
      prompt:
        'A loch lily pad doubles in size every day. If it takes 48 days to cover the entire loch, on which day was the loch half covered?',
      options: makeTextOpts(['Day 24', 'Day 36', 'Day 47', 'Day 46'], 2),
    },

    /* ─── STAGE 2: VISUAL & SPATIAL PROCESSING (Q13–Q24) ─── */
    {
      id: 13,
      stage: 2,
      category: 'Visual Processing',
      prompt: 'Which tile continues the 90° clockwise rotation sequence?',
      visualHtml: `<div class="flex items-center gap-2 sm:gap-3 flex-wrap justify-center">${svgArrowTile(0)}<span class="text-slate-400 font-bold">&rarr;</span>${svgArrowTile(90)}<span class="text-slate-400 font-bold">&rarr;</span>${svgArrowTile(180)}<span class="text-slate-400 font-bold">&rarr;</span><div class="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border-2 border-dashed border-indigo-400 bg-indigo-50/50 flex items-center justify-center text-indigo-600 font-extrabold text-xl">?</div></div>`,
      isVisualOptions: true,
      options: makeVisualOpts(
        [svgArrowTile(270), svgArrowTile(0), svgArrowTile(90), svgArrowTile(180)],
        ['270° (Left)', '0° (Up)', '90° (Right)', '180° (Down)'],
        0
      ),
    },
    {
      id: 14,
      stage: 2,
      category: 'Visual Processing',
      prompt: 'This dial rotates 45° clockwise each step. Which tile comes next?',
      visualHtml: `<div class="flex items-center gap-2 sm:gap-3 flex-wrap justify-center">${svgPointerTile(0)}<span class="text-slate-400 font-bold">&rarr;</span>${svgPointerTile(45)}<span class="text-slate-400 font-bold">&rarr;</span>${svgPointerTile(90)}<span class="text-slate-400 font-bold">&rarr;</span><div class="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border-2 border-dashed border-indigo-400 bg-indigo-50/50 flex items-center justify-center text-indigo-600 font-extrabold text-xl">?</div></div>`,
      isVisualOptions: true,
      options: makeVisualOpts(
        [svgPointerTile(180), svgPointerTile(135), svgPointerTile(225), svgPointerTile(315)],
        ['180°', '135°', '225°', '315°'],
        1
      ),
    },
    {
      id: 15,
      stage: 2,
      category: 'Visual Processing',
      prompt:
        'Each row and column contains one circle, one square, and one triangle in three colours. Which cell completes the bottom-right corner?',
      visualHtml: `<div class="grid grid-cols-3 gap-2">${svgShapeCell('circle', '#4f46e5')}${svgShapeCell('square', '#10b981')}${svgShapeCell('triangle', '#f59e0b')}${svgShapeCell('square', '#f59e0b')}${svgShapeCell('triangle', '#4f46e5')}${svgShapeCell('circle', '#10b981')}${svgShapeCell('triangle', '#10b981')}${svgShapeCell('circle', '#f59e0b')}<div class="w-12 h-12 sm:w-14 sm:h-14 rounded-xl border-2 border-dashed border-indigo-400 bg-indigo-50/50 flex items-center justify-center text-indigo-600 font-extrabold text-lg">?</div></div>`,
      isVisualOptions: true,
      options: makeVisualOpts(
        [
          svgShapeCell('square', '#4f46e5'),
          svgShapeCell('square', '#10b981'),
          svgShapeCell('circle', '#4f46e5'),
          svgShapeCell('triangle', '#4f46e5'),
        ],
        ['Indigo Square', 'Emerald Square', 'Indigo Circle', 'Indigo Triangle'],
        0
      ),
    },
    {
      id: 16,
      stage: 2,
      category: 'Visual Processing',
      prompt: 'Which tile continues the dot count and alternating solid/hollow pattern?',
      visualHtml: `<div class="flex items-center gap-2 sm:gap-3 flex-wrap justify-center">${svgDotBox(1, true)}<span class="text-slate-400 font-bold">&rarr;</span>${svgDotBox(2, false)}<span class="text-slate-400 font-bold">&rarr;</span>${svgDotBox(3, true)}<span class="text-slate-400 font-bold">&rarr;</span><div class="w-14 h-14 sm:w-16 sm:h-16 rounded-xl border-2 border-dashed border-indigo-400 bg-indigo-50/50 flex items-center justify-center text-indigo-600 font-extrabold text-lg">?</div></div>`,
      isVisualOptions: true,
      options: makeVisualOpts(
        [svgDotBox(4, true), svgDotBox(4, false), svgDotBox(5, false), svgDotBox(3, false)],
        ['4 Solid Dots', '4 Hollow Dots', '5 Hollow Dots', '3 Hollow Dots'],
        1
      ),
    },
    {
      id: 17,
      stage: 2,
      category: 'Visual Processing',
      prompt: 'The green dot moves clockwise around the four quadrants. Where does it appear next?',
      visualHtml: `<div class="flex items-center gap-2 sm:gap-3 flex-wrap justify-center">${svgQuadrantDot(0)}<span class="text-slate-400 font-bold">&rarr;</span>${svgQuadrantDot(1)}<span class="text-slate-400 font-bold">&rarr;</span>${svgQuadrantDot(2)}<span class="text-slate-400 font-bold">&rarr;</span><div class="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border-2 border-dashed border-indigo-400 bg-indigo-50/50 flex items-center justify-center text-indigo-600 font-extrabold text-xl">?</div></div>`,
      isVisualOptions: true,
      options: makeVisualOpts(
        [svgQuadrantDot(0), svgQuadrantDot(1), svgQuadrantDot(3), svgQuadrantDot(2)],
        ['Top-Left', 'Top-Right', 'Bottom-Left', 'Bottom-Right'],
        2
      ),
    },
    {
      id: 18,
      stage: 2,
      category: 'Visual Processing',
      prompt: 'Three of these tiles are exact rotations of the same shape. Which one is the mirrored odd-one-out?',
      visualHtml: null,
      isVisualOptions: true,
      options: makeVisualOpts(
        [
          svgAsymmetricL(0, false),
          svgAsymmetricL(90, false),
          svgAsymmetricL(180, true),
          svgAsymmetricL(270, false),
        ],
        ['0° Rotation', '90° Rotation', 'Mirrored Tile', '270° Rotation'],
        2
      ),
    },
    {
      id: 19,
      stage: 2,
      category: 'Visual Processing',
      prompt: 'Each bar grows by 1 unit from left to right in sequence. Which tile comes next?',
      visualHtml: `<div class="flex items-center gap-2 sm:gap-3 flex-wrap justify-center">${svgBarsTile([1, 1, 1])}<span class="text-slate-400 font-bold">&rarr;</span>${svgBarsTile([2, 1, 1])}<span class="text-slate-400 font-bold">&rarr;</span>${svgBarsTile([2, 2, 1])}<span class="text-slate-400 font-bold">&rarr;</span><div class="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border-2 border-dashed border-indigo-400 bg-indigo-50/50 flex items-center justify-center text-indigo-600 font-extrabold text-xl">?</div></div>`,
      isVisualOptions: true,
      options: makeVisualOpts(
        [svgBarsTile([3, 2, 1]), svgBarsTile([2, 2, 2]), svgBarsTile([2, 3, 1]), svgBarsTile([3, 3, 2])],
        ['3-2-1 Bars', '2-2-2 Bars', '2-3-1 Bars', '3-3-2 Bars'],
        1
      ),
    },
    {
      id: 20,
      stage: 2,
      category: 'Visual Processing',
      prompt: 'Which tile shows the exact horizontal mirror reflection (left-to-right flip) of the figure below?',
      visualHtml: `<div class="flex items-center gap-4">${svgMirrorFlag(false, false)}<span class="text-xs font-bold uppercase tracking-wider text-slate-400">Mirror &harr;</span></div>`,
      isVisualOptions: true,
      options: makeVisualOpts(
        [
          svgMirrorFlag(false, true),
          svgMirrorFlag(true, false),
          svgMirrorFlag(true, true),
          svgMirrorFlag(false, false),
        ],
        ['Vertical Flip', 'Horizontal Mirror', '180° Flip', 'Original'],
        1
      ),
    },
    {
      id: 21,
      stage: 2,
      category: 'Visual Processing',
      prompt: 'The indigo circle moves right while the emerald square moves left. Which tile continues the movement?',
      visualHtml: `<div class="flex items-center gap-2 sm:gap-3 flex-wrap justify-center">${svgDualMarker(0, 2)}<span class="text-slate-400 font-bold">&rarr;</span>${svgDualMarker(1, 1)}<span class="text-slate-400 font-bold">&rarr;</span><div class="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border-2 border-dashed border-indigo-400 bg-indigo-50/50 flex items-center justify-center text-indigo-600 font-extrabold text-xl">?</div></div>`,
      isVisualOptions: true,
      options: makeVisualOpts(
        [svgDualMarker(2, 0), svgDualMarker(2, 2), svgDualMarker(0, 0), svgDualMarker(1, 0)],
        ['Circle Right / Square Left', 'Both Right', 'Both Left', 'Circle Mid / Square Left'],
        0
      ),
    },
    {
      id: 22,
      stage: 2,
      category: 'Visual Processing',
      prompt: 'Each regular polygon gains one extra side. Which shape comes next in the progression?',
      visualHtml: `<div class="flex items-center gap-2 sm:gap-3 flex-wrap justify-center">${svgPolygonTile(3)}<span class="text-slate-400 font-bold">&rarr;</span>${svgPolygonTile(4)}<span class="text-slate-400 font-bold">&rarr;</span>${svgPolygonTile(5)}<span class="text-slate-400 font-bold">&rarr;</span><div class="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border-2 border-dashed border-indigo-400 bg-indigo-50/50 flex items-center justify-center text-indigo-600 font-extrabold text-xl">?</div></div>`,
      isVisualOptions: true,
      options: makeVisualOpts(
        [svgPolygonTile(5), svgPolygonTile(6), svgPolygonTile(7), svgPolygonTile(8)],
        ['Pentagon (5)', 'Hexagon (6)', 'Heptagon (7)', 'Octagon (8)'],
        1
      ),
    },
    {
      id: 23,
      stage: 2,
      category: 'Visual Processing',
      prompt: 'Shaded quarter-slices are added clockwise one at a time. Which circle completes the sequence?',
      visualHtml: `<div class="flex items-center gap-2 sm:gap-3 flex-wrap justify-center">${svgPieSlice([0])}<span class="text-slate-400 font-bold">&rarr;</span>${svgPieSlice([0, 1])}<span class="text-slate-400 font-bold">&rarr;</span>${svgPieSlice([0, 1, 2])}<span class="text-slate-400 font-bold">&rarr;</span><div class="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border-2 border-dashed border-indigo-400 bg-indigo-50/50 flex items-center justify-center text-indigo-600 font-extrabold text-xl">?</div></div>`,
      isVisualOptions: true,
      options: makeVisualOpts(
        [svgPieSlice([0, 1, 2, 3]), svgPieSlice([0, 2]), svgPieSlice([1, 2, 3]), svgPieSlice([0, 1, 3])],
        ['Full Circle (4/4)', 'Two Opposite', 'Missing Top-Right', 'Missing Bottom-Left'],
        0
      ),
    },
    {
      id: 24,
      stage: 2,
      category: 'Visual Processing',
      prompt: 'When this flat net is folded into a 3D cube, which letter will be directly OPPOSITE face C?',
      visualHtml: svgCubeNet(),
      options: makeTextOpts(['Face A', 'Face B', 'Face D', 'Face E'], 3),
    },

    /* ─── STAGE 3: WORKING MEMORY & MENTAL AGILITY (Q25–Q36) ─── */
    {
      id: 25,
      stage: 3,
      category: 'Working Memory',
      prompt: 'Memory recall: What was the 2nd digit of the 4-digit code shown before Stage 1?',
      options: digitOpts(d2),
    },
    {
      id: 26,
      stage: 3,
      category: 'Working Memory',
      prompt: 'Memory recall: What was the 4th (last) digit of your 4-digit code?',
      options: digitOpts(d4),
    },
    {
      id: 27,
      stage: 3,
      category: 'Working Memory',
      prompt: 'Memory calculation: What is the SUM of the 1st digit and the 3rd digit of your 4-digit code?',
      options: numOpts(Number(sum13)),
    },
    {
      id: 28,
      stage: 3,
      category: 'Working Memory',
      prompt: 'Memory recall: Which secret word were you asked to memorise at the very start of the assessment?',
      options: wordOpts,
    },
    {
      id: 29,
      stage: 3,
      category: 'Working Memory',
      flashText: flash29Chars.join('  '),
      flashSeconds: 4,
      prompt: 'From the 5-character sequence just flashed, what was the MIDDLE character?',
      options: shuffle(
        flash29Pool.map((label) => ({
          label,
          isCorrect: label === flash29Correct,
        }))
      ),
    },
    {
      id: 30,
      stage: 3,
      category: 'Working Memory',
      flashText: flash30Digits.join('  '),
      flashSeconds: 4,
      prompt: 'If you read the 5-digit sequence just flashed BACKWARDS, which digit comes 2nd?',
      options: shuffle(
        flash30Pool.map((label) => ({
          label,
          isCorrect: label === flash30Correct,
        }))
      ),
    },
    {
      id: 31,
      stage: 3,
      category: 'Working Memory',
      prompt: 'Mental chain: Start with 18. Double it, subtract 6, then divide by 3. What number do you get?',
      options: makeTextOpts(['8', '10', '12', '14'], 1),
    },
    {
      id: 32,
      stage: 3,
      category: 'Working Memory',
      prompt:
        'Spell the word "SPEY" backwards, then remove the 2nd letter of that reversed word. What remains?',
      options: makeTextOpts(['YPS', 'YES', 'YEP', 'EPS'], 0),
    },
    {
      id: 33,
      stage: 3,
      category: 'Working Memory',
      prompt: 'Glove is to hand as shoe is to ___',
      options: makeTextOpts(['Sock', 'Foot', 'Lace', 'Walk'], 1),
    },
    {
      id: 34,
      stage: 3,
      category: 'Working Memory',
      prompt: 'Pen is to writer as brush is to ___',
      options: makeTextOpts(['Canvas', 'Paint', 'Painter', 'Frame'], 2),
    },
    {
      id: 35,
      stage: 3,
      category: 'Working Memory',
      prompt: 'Compass is to navigation as barometer is to ___',
      options: makeTextOpts(['Weather', 'Distance', 'Altitude', 'Speed'], 0),
    },
    {
      id: 36,
      stage: 3,
      category: 'Working Memory',
      prompt: 'How many corners (vertices) does a standard 3D cube have?',
      options: makeTextOpts(['6', '8', '10', '12'], 1),
    },
  ];
}

function getThinkerMatch(
  score: number,
  pillars: { fluidReasoning: number; visualProcessing: number; workingMemory: number }
) {
  const entries: [string, number][] = [
    ['Fluid Reasoning', pillars.fluidReasoning],
    ['Visual Processing', pillars.visualProcessing],
    ['Working Memory', pillars.workingMemory],
  ];
  const top = entries.sort((a, b) => b[1] - a[1])[0][0];

  if (score >= 125 && top === 'Fluid Reasoning') {
    return {
      initials: 'JM',
      name: 'James Clerk Maxwell (1831–1879)',
      desc: 'Scottish mathematical physicist who unified electricity, magnetism, and light. Like you, Maxwell excelled at spotting hidden logical structures and turning complex problems into clear, elegant rules.',
    };
  }
  if (top === 'Visual Processing') {
    return {
      initials: 'AL',
      name: 'Ada Lovelace (1815–1852)',
      desc: 'Visionary mathematician who saw how mechanical patterns could weave music, art, and logic. Your strong visual-spatial processing mirrors her knack for picturing intricate systems in her mind.',
    };
  }
  if (top === 'Working Memory') {
    return {
      initials: 'WM',
      name: 'Wolfgang Amadeus Mozart (1756–1791)',
      desc: 'Mozart could hold entire symphonies in working memory and arrange them with remarkable speed. Your ability to retain and manipulate details under pressure echoes his sharp mental synthesis.',
    };
  }
  if (score >= 112) {
    return {
      initials: 'AT',
      name: 'Alan Turing (1912–1954)',
      desc: 'Codebreaker and pioneer of modern computing. Your balanced reasoning and pattern-spotting profile reflects Turing’s methodical approach to cracking unfamiliar puzzles.',
    };
  }
  return {
    initials: 'MS',
    name: 'Mary Somerville (1780–1872)',
    desc: 'Scottish polymath and science writer celebrated for her clarity of thought and persistence. Like Somerville, steady focus and practical problem-solving are your strongest everyday assets.',
  };
}

function BellCurveSvg({ score }: { score: number }) {
  const w = 600,
    h = 190,
    padL = 30,
    padR = 30,
    padT = 26,
    padB = 34;
  const minX = 55,
    maxX = 145,
    mean = 100,
    sd = 15;
  const xToPx = (x: number) => padL + ((x - minX) / (maxX - minX)) * (w - padL - padR);
  const pdf = (x: number) => Math.exp(-0.5 * Math.pow((x - mean) / sd, 2));
  const yToPx = (val: number) => h - padB - val * (h - padT - padB);

  let fullPath = `M ${xToPx(minX)} ${h - padB}`;
  let shadePath = `M ${xToPx(minX)} ${h - padB}`;
  const clamped = Math.max(minX, Math.min(maxX, score));

  for (let x = minX; x <= maxX; x++) {
    const px = xToPx(x),
      py = yToPx(pdf(x));
    fullPath += ` L ${px.toFixed(1)} ${py.toFixed(1)}`;
    if (x <= clamped) shadePath += ` L ${px.toFixed(1)} ${py.toFixed(1)}`;
  }
  fullPath += ` L ${xToPx(maxX)} ${h - padB} Z`;
  shadePath += ` L ${xToPx(clamped).toFixed(1)} ${h - padB} Z`;

  const ux = xToPx(clamped),
    uy = yToPx(pdf(clamped));
  const ticks = [70, 85, 100, 115, 130];

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto block">
      <defs>
        <linearGradient id="mchBellGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.04" />
        </linearGradient>
      </defs>
      <path d={shadePath} fill="url(#mchBellGrad)" />
      <path d={fullPath} fill="none" stroke="#4f46e5" strokeWidth="2.5" />
      <line x1={padL} y1={h - padB} x2={w - padR} y2={h - padB} stroke="#cbd5e1" strokeWidth="1.5" />
      <line
        x1={ux}
        y1={padT - 8}
        x2={ux}
        y2={h - padB}
        stroke="#10b981"
        strokeWidth="2"
        strokeDasharray="5,4"
      />
      <circle cx={ux} cy={uy} r="5" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
      <rect
        x={Math.min(w - 115, Math.max(10, ux - 48))}
        y="2"
        width="96"
        height="22"
        rx="11"
        fill="#0f172a"
      />
      <text
        x={Math.min(w - 67, Math.max(58, ux))}
        y="17"
        textAnchor="middle"
        fontSize="11"
        fontWeight="700"
        fill="#ffffff"
      >
        You: {score}
      </text>
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={xToPx(t)}
            y1={h - padB}
            x2={xToPx(t)}
            y2={h - padB + 5}
            stroke="#94a3b8"
            strokeWidth="1.5"
          />
          <text
            x={xToPx(t)}
            y={h - 10}
            textAnchor="middle"
            fontSize="11"
            fontWeight="600"
            fill="#64748b"
          >
            {t}
          </text>
        </g>
      ))}
    </svg>
  );
}

/* ─── 3-Minute Mini-Game Trainer Modal ─── */
function CognitiveTrainerModal({
  trainerType,
  onClose,
}: {
  trainerType: 'sequence' | 'rotation' | 'memory' | null;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [streak, setStreak] = React.useState(0);
  const [seqData, setSeqData] = React.useState<{ seq: number[]; answer: number; opts: number[] } | null>(null);
  const [rotData, setRotData] = React.useState<{ target: number; correct: number; opts: number[]; score: number } | null>(null);
  const [memCards, setMemCards] = React.useState<
    { sym: string; flipped: boolean; matched: boolean }[]
  >([]);
  const [memMoves, setMemMoves] = React.useState(0);
  const [memLocked, setMemLocked] = React.useState(false);

  const rollSequence = React.useCallback(() => {
    const start = Math.floor(Math.random() * 8) + 2;
    const step = Math.floor(Math.random() * 6) + 2;
    const seq = [start, start + step, start + step * 2, start + step * 3];
    const answer = start + step * 4;
    const opts = shuffle([answer, answer + step, answer - 1, answer + 2]);
    setSeqData({ seq, answer, opts });
  }, []);

  const rollRotation = React.useCallback((prevScore = 0) => {
    const target = [0, 90, 180, 270][Math.floor(Math.random() * 4)];
    const correct = (target + 90) % 360;
    setRotData({ target, correct, opts: shuffle([0, 90, 180, 270]), score: prevScore });
  }, []);

  React.useEffect(() => {
    if (trainerType === 'sequence') {
      setStreak(0);
      rollSequence();
    } else if (trainerType === 'rotation') {
      rollRotation(0);
    } else if (trainerType === 'memory') {
      const symbols = ['🌲', '🏔️', '🧭', '🦉', '⚓', '⭐'];
      setMemCards(shuffle([...symbols, ...symbols]).map((sym) => ({ sym, flipped: false, matched: false })));
      setMemMoves(0);
      setMemLocked(false);
    }
  }, [trainerType, rollSequence, rollRotation]);

  if (!trainerType) return null;

  const title =
    trainerType === 'sequence'
      ? 'Number Sprint Trainer'
      : trainerType === 'rotation'
      ? 'Rotation Match Trainer'
      : 'Memory Match Trainer';

  const handleMemClick = (idx: number) => {
    if (memLocked || memCards[idx].flipped || memCards[idx].matched) return;
    const next = memCards.map((c, i) => (i === idx ? { ...c, flipped: true } : c));
    setMemCards(next);
    const openIndices = next
      .map((c, i) => (c.flipped && !c.matched ? i : -1))
      .filter((i) => i !== -1);

    if (openIndices.length === 2) {
      const nextMoves = memMoves + 1;
      setMemMoves(nextMoves);
      const [i1, i2] = openIndices;
      if (next[i1].sym === next[i2].sym) {
        const matchedNext = next.map((c, i) =>
          i === i1 || i === i2 ? { ...c, matched: true } : c
        );
        setMemCards(matchedNext);
        if (matchedNext.every((c) => c.matched)) {
          toast({ title: `Completed Memory Match in ${nextMoves} moves!` });
        }
      } else {
        setMemLocked(true);
        setTimeout(() => {
          setMemCards((curr) =>
            curr.map((c, i) => (i === i1 || i === i2 ? { ...c, flipped: false } : c))
          );
          setMemLocked(false);
        }, 650);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-background rounded-2xl shadow-xl border w-full max-w-md overflow-hidden">
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-emerald-400 font-bold">
              Play &middot; 3 Min Trainer
            </div>
            <h3 className="text-lg font-extrabold">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          {trainerType === 'sequence' && seqData && (
            <div>
              <div className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full inline-block mb-4">
                Current Streak: {streak}
              </div>
              <p className="text-sm text-muted-foreground mb-2">What number comes next?</p>
              <div className="text-2xl font-extrabold font-mono bg-muted/50 border rounded-xl py-4 text-center mb-4">
                {seqData.seq.join(', ')}, <span className="text-indigo-600">?</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {seqData.opts.map((val, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      if (val === seqData.answer) {
                        setStreak((s) => s + 1);
                      } else {
                        setStreak(0);
                        toast({ title: `Close! The answer was ${seqData.answer}.` });
                      }
                      rollSequence();
                    }}
                    className="py-3 rounded-xl border-2 border-border hover:border-indigo-500 font-bold transition"
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>
          )}

          {trainerType === 'rotation' && rotData && (
            <div>
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full">
                  Score: {rotData.score}
                </span>
                <span className="text-xs text-muted-foreground">Rotate 90° clockwise</span>
              </div>
              <div
                className="flex justify-center bg-slate-50 border rounded-xl py-4 mb-4"
                dangerouslySetInnerHTML={{ __html: svgArrowTile(rotData.target) }}
              />
              <div className="grid grid-cols-2 gap-2.5">
                {rotData.opts.map((ang, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      const nextScore = ang === rotData.correct ? rotData.score + 1 : rotData.score;
                      if (ang !== rotData.correct) {
                        toast({ title: 'Not quite — try the next rotation!' });
                      }
                      rollRotation(nextScore);
                    }}
                    className="p-3 rounded-xl border-2 border-border hover:border-indigo-500 flex justify-center bg-white transition"
                    dangerouslySetInnerHTML={{ __html: svgArrowTile(ang) }}
                  />
                ))}
              </div>
            </div>
          )}

          {trainerType === 'memory' && (
            <div>
              <div className="flex justify-between items-center text-xs font-bold text-muted-foreground mb-3">
                <span>
                  Pairs Found:{' '}
                  <span className="text-indigo-600">
                    {memCards.filter((c) => c.matched).length / 2}
                  </span>
                  /6
                </span>
                <span>Moves: {memMoves}</span>
              </div>
              <div className="grid grid-cols-4 gap-2.5">
                {memCards.map((c, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleMemClick(idx)}
                    className={`h-16 rounded-xl text-2xl font-bold flex items-center justify-center shadow-xs transition ${
                      c.flipped || c.matched
                        ? c.matched
                          ? 'bg-emerald-50 border-2 border-emerald-400 text-slate-900'
                          : 'bg-indigo-50 border-2 border-indigo-300 text-slate-900'
                        : 'bg-indigo-600 text-white hover:bg-indigo-700'
                    }`}
                  >
                    {c.flipped || c.matched ? c.sym : '?'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─── Main Native Cognitive Assessment Component ─── */
export function CognitiveAssessmentGame() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();
  const { communityId: activeVisitedOrHomeId, communityName: activeCommunityName } =
    useActiveCommunityId();

  const userProfileRef = useMemoFirebase(
    () => (user && db ? doc(db, 'users', user.uid) : null),
    [user, db]
  );
  const { data: userProfile } = useDoc<any>(userProfileRef);

  const isDemo =
    typeof window !== 'undefined' &&
    (sessionStorage.getItem('isDemoMode') === 'true' ||
      window.location.pathname.startsWith('/demo'));

  const canSeeDemoControls = Boolean(
    isDemo ||
      userProfile?.role === 'admin' ||
      userProfile?.role === 'owner' ||
      userProfile?.accountType === 'owner'
  );

  // Use user's registered home community for official town average integrity
  const homeCommunityId =
    userProfile?.primaryHomeCommunityId ||
    userProfile?.homeCommunityId ||
    userProfile?.communityId ||
    activeVisitedOrHomeId ||
    'general';

  const homeCommunityRef = useMemoFirebase(
    () => (homeCommunityId && homeCommunityId !== 'general' && db ? doc(db, 'communities', homeCommunityId) : null),
    [homeCommunityId, db]
  );
  const { data: homeCommunityDoc } = useDoc<any>(homeCommunityRef);

  const resolvedTownName =
    homeCommunityDoc?.name || userProfile?.communityName || activeCommunityName || 'Local Community';

  const [screen, setScreen] = React.useState<'start' | 'prep' | 'quiz' | 'break' | 'report'>('start');
  const [nameInput, setNameInput] = React.useState('');
  const [isPrivate, setIsPrivate] = React.useState(true);

  React.useEffect(() => {
    if (userProfile?.name && !nameInput) {
      setNameInput(userProfile.name);
    }
  }, [userProfile?.name, nameInput]);

  // Quiz runtime state
  const [memoryCode, setMemoryCode] = React.useState('');
  const [memoryWord, setMemoryWord] = React.useState('');
  const [questions, setQuestions] = React.useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [answers, setAnswers] = React.useState<AnswerRecord[]>([]);
  const [completedStageForBreak, setCompletedStageForBreak] = React.useState<1 | 2>(1);

  // Timers
  const [prepCountdown, setPrepCountdown] = React.useState(6);
  const [activeElapsedSec, setActiveElapsedSec] = React.useState(0);
  const [stageElapsedSec, setStageElapsedSec] = React.useState<Record<StageNumber, number>>({
    1: 0,
    2: 0,
    3: 0,
  });
  const [timerPaused, setTimerPaused] = React.useState(true);
  const [flashCountdown, setFlashCountdown] = React.useState<number | null>(null);
  const questionStartMsRef = React.useRef<number>(Date.now());
  const usedDemoAutoRef = React.useRef<boolean>(false);

  // Report state
  const [savedCert, setSavedCert] = React.useState<SavedCognitiveCertificate | null>(null);
  const [isSavingReport, setIsSavingReport] = React.useState(false);
  const [leaderboardState, setLeaderboardState] = React.useState<{
    unlockThreshold: number;
    networkName: string | null;
    userTownRow: CommunityCognitiveStandingRow | null;
    collectiveRows: CommunityCognitiveStandingRow[];
    nationalRows: CommunityCognitiveStandingRow[];
  }>({
    unlockThreshold: 15,
    networkName: null,
    userTownRow: null,
    collectiveRows: [],
    nationalRows: [],
  });
  const [leaderboardTab, setLeaderboardTab] = React.useState<'collective' | 'national'>('national');
  const [breakdownStageTab, setBreakdownStageTab] = React.useState<StageNumber>(1);
  const [activeTrainer, setActiveTrainer] = React.useState<'sequence' | 'rotation' | 'memory' | null>(null);
  const qrCanvasRef = React.useRef<HTMLCanvasElement | null>(null);

  // Prep 6-second countdown
  React.useEffect(() => {
    if (screen !== 'prep') return;
    setPrepCountdown(6);
    const id = setInterval(() => {
      setPrepCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          setScreen('quiz');
          setTimerPaused(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [screen]);

  // Active quiz stopwatch (paused on break/prep/report)
  React.useEffect(() => {
    if (screen !== 'quiz' || timerPaused) return;
    const id = setInterval(() => {
      setActiveElapsedSec((s) => s + 1);
      setStageElapsedSec((prev) => {
        const q = questions[currentIndex];
        if (!q) return prev;
        return { ...prev, [q.stage]: (prev[q.stage] || 0) + 1 };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [screen, timerPaused, questions, currentIndex]);

  // Handle 4-second active working memory flash panel on Stage 3 questions
  React.useEffect(() => {
    if (screen !== 'quiz') return;
    const q = questions[currentIndex];
    if (!q) return;

    if (q.flashText) {
      const secs = q.flashSeconds || 4;
      setFlashCountdown(secs);
      const id = setInterval(() => {
        setFlashCountdown((prev) => {
          if (prev === null || prev <= 1) {
            clearInterval(id);
            questionStartMsRef.current = Date.now();
            return null;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(id);
    } else {
      setFlashCountdown(null);
      questionStartMsRef.current = Date.now();
    }
  }, [screen, currentIndex, questions]);

  // Render real QR code onto certificate preview canvas when report is ready
  React.useEffect(() => {
    if (screen === 'report' && savedCert && qrCanvasRef.current) {
      renderQrToCanvas(qrCanvasRef.current, getCertificateVerifyUrl(savedCert.certId), 104);
    }
  }, [screen, savedCert]);

  const handleStartAssessment = (e: React.FormEvent) => {
    e.preventDefault();
    const code = generateDistinctCode(4);
    const word = SECRET_WORDS[Math.floor(Math.random() * SECRET_WORDS.length)];
    const built = build36Questions(code, word);
    usedDemoAutoRef.current = false;
    setMemoryCode(code);
    setMemoryWord(word);
    setQuestions(built);
    setCurrentIndex(0);
    setAnswers([]);
    setActiveElapsedSec(0);
    setStageElapsedSec({ 1: 0, 2: 0, 3: 0 });
    setSavedCert(null);
    setScreen('prep');
  };

  const finalizeAndSaveReport = React.useCallback(
    async (finalAnswers: AnswerRecord[], finalElapsedSec: number) => {
      setTimerPaused(true);
      setScreen('report');
      setIsSavingReport(true);

      const totalCorrect = finalAnswers.filter((a) => a.correct).length;
      const totalTimeSec = Math.max(
        1,
        finalElapsedSec || finalAnswers.reduce((s, a) => s + a.timeSec, 0)
      );
      const accuracyPct = Math.round((totalCorrect / 36) * 100);

      const avgSec = totalTimeSec / 36;
      const speedBonus =
        totalCorrect >= 18 ? Math.max(0, Math.min(7, Math.round((20 - avgSec) * 0.45))) : 0;
      const scaledScore = Math.max(
        75,
        Math.min(142, Math.round(75 + (totalCorrect / 36) * 60 + speedBonus))
      );

      const percentile = Math.max(
        1,
        Math.min(99, Math.round(normalCDF(scaledScore, 100, 15) * 100))
      );
      const ukPercentile = Math.max(
        1,
        Math.min(99, Math.round(normalCDF(scaledScore, 102, 15) * 100))
      );

      const stagePillarScore = (st: StageNumber) => {
        const items = finalAnswers.filter((a) => a.stage === st);
        const hits = items.filter((a) => a.correct).length;
        const avgT = items.reduce((s, a) => s + a.timeSec, 0) / Math.max(1, items.length);
        const speedAdj =
          hits > 2 ? Math.max(-3, Math.min(6, Math.round((18 - avgT) * 0.4))) : 0;
        return Math.max(28, Math.min(98, Math.round(24 + (hits / 12) * 68 + speedAdj)));
      };

      const pillars = {
        fluidReasoning: stagePillarScore(1),
        visualProcessing: stagePillarScore(2),
        workingMemory: stagePillarScore(3),
      };

      let band = 'Average Range';
      if (scaledScore >= 130) band = 'Exceptional Range';
      else if (scaledScore >= 115) band = 'Above Average Range';
      else if (scaledScore >= 95) band = 'High-Average Range';

      const thinker = getThinkerMatch(scaledScore, pillars);
      const displayName = nameInput.trim() || userProfile?.name || 'Community Member';

      const saveRes = await saveCognitiveAssessmentResultAction({
        userId: isDemo ? 'demo-personal' : user?.uid || 'guest',
        userName: displayName,
        communityId: homeCommunityId,
        communityName: resolvedTownName,
        isPrivate,
        scaledScore,
        percentile,
        ukPercentile,
        band,
        totalCorrect,
        accuracyPct,
        totalTimeSec,
        pillars,
        thinkerName: thinker.name,
        thinkerInitials: thinker.initials,
        isDemoSimulation: usedDemoAutoRef.current || isDemo,
      });

      if (saveRes.success && saveRes.certificate) {
        setSavedCert(saveRes.certificate);
      }

      const lbRes = await getCognitiveLeaderboardAction({
        communityId: homeCommunityId,
        communityName: resolvedTownName,
      });
      if (lbRes.success) {
        setLeaderboardState({
          unlockThreshold: lbRes.unlockThreshold,
          networkName: lbRes.networkName,
          userTownRow: lbRes.userTownRow,
          collectiveRows: lbRes.collectiveRows,
          nationalRows: lbRes.nationalRows,
        });
        setLeaderboardTab(lbRes.collectiveRows.length > 1 ? 'collective' : 'national');
      }

      setBreakdownStageTab(1);
      setIsSavingReport(false);
    },
    [homeCommunityId, isDemo, isPrivate, nameInput, resolvedTownName, user?.uid, userProfile?.name]
  );

  const handleSelectOption = (q: QuizQuestion, opt: QuizOption) => {
    const timeSec = Math.max(1, Math.round((Date.now() - questionStartMsRef.current) / 1000));
    const correctOpt = q.options.find((o) => o.isCorrect);

    const nextAnswers: AnswerRecord[] = [
      ...answers,
      {
        id: q.id,
        stage: q.stage,
        category: q.category,
        prompt: q.prompt,
        userAnswer: opt.label,
        correctAnswer: correctOpt?.label || '',
        correct: opt.isCorrect,
        timeSec,
      },
    ];
    setAnswers(nextAnswers);

    const nextIdx = currentIndex + 1;
    setCurrentIndex(nextIdx);

    if (nextIdx === 12) {
      setTimerPaused(true);
      setCompletedStageForBreak(1);
      setScreen('break');
    } else if (nextIdx === 24) {
      setTimerPaused(true);
      setCompletedStageForBreak(2);
      setScreen('break');
    } else if (nextIdx < questions.length) {
      // stays on quiz
    } else {
      finalizeAndSaveReport(nextAnswers, activeElapsedSec + timeSec);
    }
  };

  // Admin / Demo skip helpers
  const buildAutoFilledAnswers = (endExclusive: number) => {
    usedDemoAutoRef.current = true;
    const nextAnswers = [...answers];
    let addedSec = 0;
    const nextStageTimes = { ...stageElapsedSec };

    for (let idx = currentIndex; idx < endExclusive && idx < questions.length; idx++) {
      const q = questions[idx];
      const simulateCorrect = Math.random() < 0.78;
      const correctOpt = q.options.find((o) => o.isCorrect) || q.options[0];
      const wrongOpt = q.options.find((o) => !o.isCorrect) || q.options[0];
      const chosen = simulateCorrect ? correctOpt : wrongOpt;
      const simTime = Math.floor(Math.random() * 14) + 6;
      addedSec += simTime;
      nextStageTimes[q.stage] = (nextStageTimes[q.stage] || 0) + simTime;

      nextAnswers.push({
        id: q.id,
        stage: q.stage,
        category: q.category,
        prompt: q.prompt,
        userAnswer: chosen.label,
        correctAnswer: correctOpt.label,
        correct: chosen.isCorrect,
        timeSec: simTime,
      });
    }

    setAnswers(nextAnswers);
    setActiveElapsedSec((prev) => prev + addedSec);
    setStageElapsedSec(nextStageTimes);
    setCurrentIndex(endExclusive);
    return { nextAnswers, totalElapsed: activeElapsedSec + addedSec };
  };

  const handleDemoSkipToBreak = () => {
    if (currentIndex < 12) {
      buildAutoFilledAnswers(12);
      setTimerPaused(true);
      setCompletedStageForBreak(1);
      setScreen('break');
    } else if (currentIndex < 24) {
      buildAutoFilledAnswers(24);
      setTimerPaused(true);
      setCompletedStageForBreak(2);
      setScreen('break');
    } else {
      const { nextAnswers, totalElapsed } = buildAutoFilledAnswers(36);
      finalizeAndSaveReport(nextAnswers, totalElapsed);
    }
  };

  const handleDemoAutoFinish = () => {
    const { nextAnswers, totalElapsed } = buildAutoFilledAnswers(36);
    toast({ title: 'Admin / Demo: Auto-completed all 36 questions' });
    finalizeAndSaveReport(nextAnswers, totalElapsed);
  };

  const copyToClipboard = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: msg });
    } catch {
      toast({ title: 'Copy failed', description: text });
    }
  };

  const currentQuestion = questions[currentIndex];
  const s1Pct = Math.min(100, Math.max(0, ((currentIndex + 1) / 12) * 100));
  const s2Pct = Math.min(100, Math.max(0, ((currentIndex + 1 - 12) / 12) * 100));
  const s3Pct = Math.min(100, Math.max(0, ((currentIndex + 1 - 24) / 12) * 100));

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      {/* Admin / Demo Quick Controls Bar (Hidden for normal residents) */}
      {canSeeDemoControls && (screen === 'quiz' || screen === 'break') && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/60 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-2 text-xs">
          <span className="font-semibold text-amber-900 dark:text-amber-200">
            Admin / Demo Testing Controls (Hidden from regular users)
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={handleDemoSkipToBreak}
            >
              Skip to Break
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-7 text-xs bg-amber-200/80 text-amber-950 hover:bg-amber-300"
              onClick={handleDemoAutoFinish}
            >
              Demo: Auto-Finish
            </Button>
          </div>
        </div>
      )}

      {/* ─── SCREEN 1: SETUP & PRIVACY ─── */}
      {screen === 'start' && (
        <div className="max-w-2xl mx-auto rounded-2xl border bg-card shadow-xs overflow-hidden">
          <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-900 px-6 py-8 sm:px-8 text-white">
            <div className="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur-xs text-indigo-100 text-xs font-semibold px-3 py-1 rounded-full mb-4">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              36 Questions &bull; 3 Stages &bull; Untimed Breaks &bull; 100% Free
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-2">
              Community Cognitive Assessment
            </h2>
            <p className="text-indigo-100 text-sm sm:text-base leading-relaxed">
              Discover your cognitive blueprint across Fluid Reasoning, Visual Processing, and
              Working Memory — earn a verifiable certificate for your profile and help unlock your
              town&apos;s live benchmark.
            </p>
          </div>

          <div className="bg-muted/40 border-b px-6 py-4 sm:px-8">
            <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
              Assessment Structure
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-background border rounded-xl p-3">
                <div className="text-[11px] font-bold text-indigo-600 uppercase">
                  Stage 1 &bull; Q1–Q12
                </div>
                <div className="font-bold text-sm mt-0.5">Fluid Reasoning</div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  Logic, riddles &amp; sequences
                </div>
              </div>
              <div className="bg-background border rounded-xl p-3">
                <div className="text-[11px] font-bold text-emerald-600 uppercase">
                  Stage 2 &bull; Q13–Q24
                </div>
                <div className="font-bold text-sm mt-0.5">Visual Processing</div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  Rotations, grids &amp; symmetry
                </div>
              </div>
              <div className="bg-background border rounded-xl p-3">
                <div className="text-[11px] font-bold text-amber-600 uppercase">
                  Stage 3 &bull; Q25–Q36
                </div>
                <div className="font-bold text-sm mt-0.5">Working Memory</div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  Recall, flash cards &amp; analogies
                </div>
              </div>
            </div>
          </div>

          <form onSubmit={handleStartAssessment} className="p-6 sm:p-8 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold mb-1.5">
                  Name on Certificate
                </label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Your Name"
                  maxLength={40}
                  className="w-full px-4 py-2.5 rounded-xl border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1.5">
                  Registered Home Community
                </label>
                <div className="w-full px-4 py-2.5 rounded-xl border bg-muted/50 text-sm font-semibold flex items-center justify-between">
                  <span className="truncate">{resolvedTownName}</span>
                  <Badge variant="secondary" className="text-[10px] shrink-0 ml-2">
                    Verified Hub
                  </Badge>
                </div>
              </div>
            </div>

            <div className="bg-muted/40 border rounded-xl p-4 flex items-start gap-3">
              <input
                type="checkbox"
                id="mch-iq-privacy"
                checked={isPrivate}
                onChange={(e) => setIsPrivate(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
              <label htmlFor="mch-iq-privacy" className="text-sm cursor-pointer leading-snug">
                <span className="font-semibold block">
                  Keep my certificate private on my profile (only visible to me)
                </span>
                <span className="text-xs text-muted-foreground">
                  Your anonymised score still counts toward {resolvedTownName}&apos;s live average,
                  and you can toggle it public on your Profile page or download the PNG anytime.
                </span>
              </label>
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full font-bold text-base bg-indigo-600 hover:bg-indigo-700 text-white h-12 rounded-xl"
            >
              Begin 36-Question Assessment <ArrowRight className="ml-2 h-5 w-5" />
            </Button>

            <p className="text-center text-xs text-muted-foreground">
              Built for community fun, friendly local rivalry, and daily brain training &mdash; not
              a clinical medical assessment.
            </p>
          </form>
        </div>
      )}

      {/* ─── SCREEN 2: 6-SECOND WORKING MEMORY PREP ─── */}
      {screen === 'prep' && (
        <div className="max-w-xl mx-auto rounded-2xl border bg-card shadow-xs p-6 sm:p-8 text-center">
          <div className="inline-flex items-center gap-2 bg-amber-50 text-amber-800 border border-amber-200 px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider mb-5">
            <Clock className="w-4 h-4" />
            Working Memory Setup
          </div>

          <h2 className="text-2xl font-extrabold mb-2">Memorise These Two Items</h2>
          <p className="text-sm text-muted-foreground mb-6">
            We will test you on this 4-digit code and secret word in Stage 3. Try to hold them in
            your head without writing them down!
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-7">
            <div className="bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-2xl p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300 mb-2">
                4-Digit Code
              </div>
              <div className="text-3xl font-extrabold tracking-[0.22em] text-indigo-950 dark:text-white font-mono">
                {memoryCode.split('').join('-')}
              </div>
            </div>
            <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 mb-2">
                Secret Word
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold tracking-wide text-emerald-950 dark:text-white">
                {memoryWord}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center gap-3">
            <Button
              type="button"
              size="lg"
              onClick={() => {
                setScreen('quiz');
                setTimerPaused(false);
              }}
              className="w-full sm:w-auto px-8 font-bold rounded-xl"
            >
              I&apos;m Ready &mdash; Start Stage 1
            </Button>
            <p className="text-xs text-muted-foreground">
              Starting automatically in{' '}
              <span className="font-bold text-indigo-600">{prepCountdown}</span> seconds...
            </p>
          </div>
        </div>
      )}

      {/* ─── SCREEN 3: 36-QUESTION ENGINE ─── */}
      {screen === 'quiz' && currentQuestion && (
        <div className="max-w-2xl mx-auto space-y-5">
          {/* Progress Header */}
          <div className="rounded-2xl border bg-card shadow-xs p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className={STAGE_META[currentQuestion.stage].badgeClass}>
                {STAGE_META[currentQuestion.stage].fullTitle}
              </span>
              <div className="flex items-center gap-3 text-xs sm:text-sm font-semibold">
                <span className="text-muted-foreground">
                  <strong className="text-foreground">Q{currentIndex + 1} / 36</strong>
                  <span className="mx-1.5">&bull;</span>
                  <span>{(currentIndex % 12) + 1} / 12 in stage</span>
                </span>
                <div className="flex items-center gap-1.5 font-mono bg-muted px-2.5 py-1 rounded-lg">
                  <Clock className="w-3.5 h-3.5 text-indigo-600" />
                  <span>{formatTime(activeElapsedSec)}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                  style={{ width: `${s1Pct}%` }}
                />
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                  style={{ width: `${s2Pct}%` }}
                />
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 rounded-full transition-all duration-300"
                  style={{ width: `${s3Pct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Question Card */}
          <div className="rounded-2xl border bg-card shadow-xs p-6 sm:p-8">
            {flashCountdown !== null && currentQuestion.flashText ? (
              <div className="text-center py-6">
                <div className="inline-flex items-center gap-1.5 bg-amber-50 text-amber-800 border border-amber-200 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-4">
                  Memorise Briefly
                </div>
                <p className="text-sm text-muted-foreground mb-4">
                  Study this sequence carefully:
                </p>
                <div className="text-3xl sm:text-4xl font-extrabold font-mono tracking-[0.22em] text-indigo-950 bg-indigo-50 border border-indigo-200 rounded-2xl py-6 px-4 max-w-md mx-auto mb-5">
                  {currentQuestion.flashText}
                </div>
                <p className="text-xs text-muted-foreground">
                  Hiding in <span className="font-bold text-indigo-600">{flashCountdown}</span>{' '}
                  seconds...
                </p>
              </div>
            ) : (
              <div>
                <h3 className="text-lg sm:text-xl font-bold leading-snug mb-5">
                  {currentQuestion.prompt}
                </h3>

                {currentQuestion.visualHtml && (
                  <div
                    className="mb-6 flex justify-center items-center bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-6 overflow-x-auto"
                    dangerouslySetInnerHTML={{ __html: currentQuestion.visualHtml }}
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {currentQuestion.options.map((opt, idx) =>
                    currentQuestion.isVisualOptions && opt.html ? (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectOption(currentQuestion, opt)}
                        className="p-4 rounded-xl border-2 border-slate-200 hover:border-indigo-500 hover:bg-indigo-50/40 transition flex items-center justify-center cursor-pointer bg-white"
                        dangerouslySetInnerHTML={{ __html: opt.html }}
                      />
                    ) : (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectOption(currentQuestion, opt)}
                        className="p-4 rounded-xl border-2 border-border hover:border-indigo-500 hover:bg-indigo-500/5 transition text-left font-semibold flex items-center gap-3 cursor-pointer bg-background"
                      >
                        <span className="w-7 h-7 rounded-lg bg-muted text-muted-foreground font-bold text-xs flex items-center justify-center shrink-0">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span>{opt.label}</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── SCREEN 4: UNTIMED INTERMISSION BREAK ─── */}
      {screen === 'break' && (
        <div className="max-w-xl mx-auto rounded-2xl border bg-card shadow-xs overflow-hidden">
          <div className="bg-gradient-to-r from-emerald-600 to-teal-700 px-6 py-7 sm:px-8 text-white text-center">
            <div className="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-xs text-white text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full mb-3">
              <PauseCircle className="w-3.5 h-3.5" />
              Timer Paused &mdash; Take a Breather
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Stage {completedStageForBreak} Complete: {STAGE_META[completedStageForBreak].name}
            </h2>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-muted/40 border rounded-xl p-4 text-center">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Questions Answered
                </div>
                <div className="text-2xl font-extrabold mt-1">12 / 12</div>
                <div className="text-xs text-emerald-600 font-semibold mt-0.5">
                  {completedStageForBreak * 12} / 36 overall
                </div>
              </div>
              <div className="bg-muted/40 border rounded-xl p-4 text-center">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Stage Time
                </div>
                <div className="text-2xl font-extrabold text-indigo-600 font-mono mt-1">
                  {formatTime(stageElapsedSec[completedStageForBreak] || 0)}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">Clock paused</div>
              </div>
            </div>

            <div className="bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-xl p-5">
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1">
                Up Next
              </div>
              <h3 className="text-base font-extrabold">
                {STAGE_META[completedStageForBreak].nextTitle}
              </h3>
              <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                {STAGE_META[completedStageForBreak].nextDesc}
              </p>
            </div>

            <Button
              type="button"
              size="lg"
              onClick={() => {
                setScreen('quiz');
                setTimerPaused(false);
              }}
              className="w-full h-12 font-bold text-base bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl"
            >
              Continue to Stage {completedStageForBreak + 1}{' '}
              <ArrowRight className="ml-2 h-5 w-5" />
            </Button>
          </div>
        </div>
      )}

      {/* ─── SCREEN 5: COMPREHENSIVE RETENTION REPORT ─── */}
      {screen === 'report' && (
        <div className="space-y-6 sm:space-y-8">
          {isSavingReport || !savedCert ? (
            <div className="rounded-2xl border bg-card p-12 text-center space-y-3">
              <Brain className="w-10 h-10 text-indigo-600 animate-pulse mx-auto" />
              <h3 className="text-lg font-bold">Calculating Your Cognitive Blueprint...</h3>
              <p className="text-sm text-muted-foreground">
                Generating your verifiable certificate and updating community standings.
              </p>
            </div>
          ) : (
            <>
              {/* Saved to Profile Confirmation Banner */}
              {user && !isDemo && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-emerald-300/60 bg-emerald-50/80 dark:bg-emerald-950/30 px-5 py-3.5">
                  <div className="flex items-center gap-2.5 text-sm">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                    <div>
                      <span className="font-bold text-emerald-950 dark:text-emerald-200">
                        Certificate Saved to Your Profile!
                      </span>{' '}
                      <span className="text-emerald-800 dark:text-emerald-300 text-xs sm:text-sm">
                        ({savedCert.isPrivate ? 'Private — only visible to you' : 'Visible on your public profile'})
                      </span>
                    </div>
                  </div>
                  <Button asChild size="sm" variant="outline" className="shrink-0 bg-white dark:bg-slate-900">
                    <Link href={`/profile/${user.uid}#certificates`}>
                      <Award className="mr-1.5 h-4 w-4 text-indigo-600" />
                      View on My Profile
                    </Link>
                  </Button>
                </div>
              )}

              {/* 1. HERO SCORE CARD & BELL CURVE */}
              <div className="rounded-2xl border bg-card shadow-xs overflow-hidden">
                <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-6 sm:px-8 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-1">
                      My Community Hub &bull; Cognitive Assessment Report
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                      Well done, {savedCert.userName}
                    </h2>
                    <p className="text-xs text-slate-300 mt-1">
                      {savedCert.isPrivate ? 'Personal score kept private' : 'Public certificate enabled'}{' '}
                      &bull;{' '}
                      {savedCert.countedTowardTownAverage
                        ? `Official benchmark counted toward ${savedCert.communityName}`
                        : `Saved to profile (official ${savedCert.communityName} benchmark already recorded)`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 bg-white/10 backdrop-blur-xs border border-white/15 rounded-2xl px-5 py-3 self-start sm:self-auto">
                    <div className="text-right">
                      <div className="text-[11px] uppercase tracking-wider text-indigo-200 font-semibold">
                        Scaled IQ Score
                      </div>
                      <div className="text-4xl font-extrabold text-white leading-none">
                        {savedCert.scaledScore}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-6 sm:p-8">
                  <div className="mb-6">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-sm font-bold">Normal Distribution Curve</h3>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {savedCert.band}
                      </span>
                    </div>
                    <div className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 sm:p-4 overflow-hidden">
                      <BellCurveSvg score={savedCert.scaledScore} />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-muted/40 border rounded-xl p-4">
                      <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        Better Than
                      </div>
                      <div className="text-2xl sm:text-3xl font-extrabold text-indigo-600 mt-1">
                        {savedCert.percentile}%
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        of test-takers on similar cognitive benchmarks.
                      </p>
                    </div>
                    <div className="bg-muted/40 border rounded-xl p-4">
                      <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        In a Room of 100
                      </div>
                      <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 mt-1">
                        {ordinalSuffix(Math.max(1, 100 - savedCert.percentile))}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        You&apos;d likely rank around this spot out of 100 people.
                      </p>
                    </div>
                    <div className="bg-muted/40 border rounded-xl p-4">
                      <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        vs. Average (100)
                      </div>
                      <div className="text-2xl sm:text-3xl font-extrabold mt-1">
                        {savedCert.scaledScore - 100 >= 0
                          ? `+${savedCert.scaledScore - 100}`
                          : savedCert.scaledScore - 100}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Points relative to the population mean of 100.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. GLOBAL, UK & LIVE LOCAL TOWN / COLLECTIVE LEADERBOARD */}
              <div className="rounded-2xl border bg-card shadow-xs p-6 sm:p-8">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
                  <div>
                    <h3 className="text-lg sm:text-xl font-extrabold">
                      Global, UK &amp; Local Community Standing
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Communities unlock their official live IQ average once{' '}
                      {leaderboardState.unlockThreshold} residents complete the benchmark.
                    </p>
                  </div>
                  {leaderboardState.collectiveRows.length > 1 && (
                    <div className="flex items-center gap-1.5 bg-muted p-1 rounded-xl self-start">
                      <button
                        type="button"
                        onClick={() => setLeaderboardTab('collective')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                          leaderboardTab === 'collective'
                            ? 'bg-indigo-600 text-white'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {leaderboardState.networkName || 'Collective Group'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setLeaderboardTab('national')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                          leaderboardTab === 'national'
                            ? 'bg-indigo-600 text-white'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        UK Communities
                      </button>
                    </div>
                  )}
                </div>

                {/* 3-Tier Comparison */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  <div className="border rounded-xl p-4">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs font-bold uppercase text-muted-foreground">
                        Global Percentile
                      </span>
                      <span className="text-xs font-extrabold text-indigo-600">
                        {savedCert.percentile}%
                      </span>
                    </div>
                    <div className="text-sm font-semibold mb-2">
                      {savedCert.scaledScore - 100 >= 0 ? '+' : ''}
                      {savedCert.scaledScore - 100} pts vs. global mean (100)
                    </div>
                    <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-500 rounded-full"
                        style={{ width: `${savedCert.percentile}%` }}
                      />
                    </div>
                  </div>

                  <div className="border rounded-xl p-4">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs font-bold uppercase text-muted-foreground">
                        UK Percentile
                      </span>
                      <span className="text-xs font-extrabold text-indigo-600">
                        {savedCert.ukPercentile}%
                      </span>
                    </div>
                    <div className="text-sm font-semibold mb-2">
                      {savedCert.scaledScore - 102 >= 0 ? '+' : ''}
                      {savedCert.scaledScore - 102} pts vs. UK mean (102)
                    </div>
                    <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 rounded-full"
                        style={{ width: `${savedCert.ukPercentile}%` }}
                      />
                    </div>
                  </div>

                  <div className="border-2 border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 rounded-xl p-4">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs font-bold uppercase text-emerald-800 dark:text-emerald-300 truncate">
                        {savedCert.communityName}
                      </span>
                      <span className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                        {leaderboardState.userTownRow?.unlocked
                          ? leaderboardState.userTownRow.avgScore
                          : `${leaderboardState.userTownRow?.count || 0}/${leaderboardState.unlockThreshold}`}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-300 mb-2">
                      {leaderboardState.userTownRow?.unlocked
                        ? `${
                            savedCert.scaledScore - leaderboardState.userTownRow.avgScore >= 0
                              ? '+'
                              : ''
                          }${(savedCert.scaledScore - leaderboardState.userTownRow.avgScore).toFixed(
                            1
                          )} pts vs. town average`
                        : `Needs ${Math.max(
                            0,
                            leaderboardState.unlockThreshold -
                              (leaderboardState.userTownRow?.count || 0)
                          )} more residents to unlock!`}
                    </div>
                    <div className="w-full h-2 bg-emerald-100 dark:bg-emerald-950 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              ((leaderboardState.userTownRow?.count || 0) /
                                leaderboardState.unlockThreshold) *
                                100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Leaderboard Table */}
                <div className="border rounded-xl overflow-hidden">
                  <div className="bg-muted/50 px-4 py-3 border-b flex items-center justify-between">
                    <h4 className="text-sm font-bold flex items-center gap-1.5">
                      <Globe className="w-4 h-4 text-indigo-600" />
                      {leaderboardTab === 'collective' && leaderboardState.networkName
                        ? `${leaderboardState.networkName} Town vs. Town Standing`
                        : 'Live Community Cognitive Leaderboard'}
                    </h4>
                    <span className="text-xs text-muted-foreground">
                      Min. {leaderboardState.unlockThreshold} tests to unlock
                    </span>
                  </div>
                  <div className="divide-y">
                    {(leaderboardTab === 'collective' && leaderboardState.collectiveRows.length > 0
                      ? leaderboardState.collectiveRows
                      : leaderboardState.nationalRows
                    ).map((row, idx) => {
                      const left = Math.max(0, leaderboardState.unlockThreshold - row.count);
                      const pct = Math.min(
                        100,
                        Math.round((row.count / leaderboardState.unlockThreshold) * 100)
                      );
                      return (
                        <div
                          key={row.communityId}
                          className={`px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                            row.isUserTown ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : ''
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0 ${
                                row.unlocked && idx === 0
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-muted text-muted-foreground'
                              }`}
                            >
                              {row.unlocked ? idx + 1 : <Lock className="w-3 h-3" />}
                            </span>
                            <div>
                              <div className="font-bold text-sm flex items-center gap-2 flex-wrap">
                                <span>{row.communityName}</span>
                                {row.isUserTown && (
                                  <Badge className="bg-emerald-600 text-white text-[10px] py-0">
                                    Your Town
                                  </Badge>
                                )}
                              </div>
                              {row.unlocked ? (
                                <div className="text-xs text-muted-foreground">
                                  {row.count} official resident benchmarks
                                </div>
                              ) : (
                                <div className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                                  {row.count} / {leaderboardState.unlockThreshold} tests completed —
                                  share to unlock ({left} more needed)
                                </div>
                              )}
                            </div>
                          </div>

                          {row.unlocked ? (
                            <div className="text-right">
                              <div className="text-base font-extrabold">{row.avgScore}</div>
                              <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                                Avg IQ
                              </div>
                            </div>
                          ) : (
                            <div className="w-full sm:w-44">
                              <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-amber-500 rounded-full"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 3. COGNITIVE BLUEPRINT + MINI-GAME TRAINERS */}
              <div className="rounded-2xl border bg-card shadow-xs p-6 sm:p-8">
                <div className="mb-6">
                  <h3 className="text-lg sm:text-xl font-extrabold">Your Cognitive Blueprint</h3>
                  <p className="text-sm text-muted-foreground">
                    Mapped directly to Stages 1, 2, and 3 &mdash; with playable 3-minute trainers to
                    sharpen each skill.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {(
                    [
                      {
                        key: 'Fluid Reasoning',
                        val: savedCert.pillars.fluidReasoning,
                        stage: 'Stage 1',
                        trainer: 'sequence' as const,
                        gameName: 'Number Sprint',
                        desc: 'Solves new problems, spots logical rules, and makes sharp decisions under pressure.',
                      },
                      {
                        key: 'Visual Processing',
                        val: savedCert.pillars.visualProcessing,
                        stage: 'Stage 2',
                        trainer: 'rotation' as const,
                        gameName: 'Rotation Match',
                        desc: 'Reads charts, navigates spaces, and spots visual symmetries others miss.',
                      },
                      {
                        key: 'Working Memory',
                        val: savedCert.pillars.workingMemory,
                        stage: 'Stage 3',
                        trainer: 'memory' as const,
                        gameName: 'Memory Match',
                        desc: 'Holds and uses key details in the moment to power focus and mental stamina.',
                      },
                    ] as const
                  ).map((p) => {
                    const pBand =
                      p.val >= 80 ? 'Exceptional' : p.val >= 60 ? 'Strong' : 'Building Momentum';
                    return (
                      <div
                        key={p.key}
                        className="border rounded-2xl p-5 flex flex-col justify-between bg-muted/20"
                      >
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                            {p.stage}
                          </div>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <h4 className="font-extrabold text-base">{p.key}</h4>
                            <Badge variant="outline" className="text-[11px]">
                              {pBand}
                            </Badge>
                          </div>
                          <div className="flex items-baseline gap-1 mb-2">
                            <span className="text-3xl font-extrabold">{p.val}</span>
                            <span className="text-sm font-semibold text-muted-foreground">/100</span>
                          </div>
                          <div className="w-full h-2 bg-muted rounded-full overflow-hidden mb-3">
                            <div
                              className="h-full bg-indigo-600 rounded-full"
                              style={{ width: `${p.val}%` }}
                            />
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed mb-4">
                            {p.desc}
                          </p>
                        </div>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setActiveTrainer(p.trainer)}
                          className="w-full font-bold text-xs border-indigo-200 text-indigo-700 hover:bg-indigo-600 hover:text-white dark:border-indigo-800 dark:text-indigo-300"
                        >
                          <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                          {p.gameName} &middot; Play Trainer
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 4. HISTORICAL THINKER MATCH */}
              {(() => {
                const thinker = getThinkerMatch(savedCert.scaledScore, savedCert.pillars);
                return (
                  <div className="bg-gradient-to-br from-indigo-50 via-white to-emerald-50 dark:from-indigo-950/40 dark:via-slate-900 dark:to-emerald-950/30 rounded-2xl shadow-xs border border-indigo-200 dark:border-indigo-800 p-6 sm:p-8">
                    <div className="flex flex-col sm:flex-row items-start gap-5">
                      <div className="w-16 h-16 rounded-2xl bg-indigo-600 text-white flex items-center justify-center text-2xl font-extrabold shrink-0 shadow-xs">
                        {thinker.initials}
                      </div>
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1">
                          Historical Thinker Match
                        </div>
                        <h3 className="text-xl font-extrabold">{thinker.name}</h3>
                        <p className="text-sm text-muted-foreground leading-relaxed mt-2">
                          {thinker.desc}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 5. VERIFIABLE CERTIFICATE & SHARE */}
              <div className="rounded-2xl border bg-card shadow-xs p-6 sm:p-8">
                <div className="mb-5">
                  <h3 className="text-lg sm:text-xl font-extrabold">
                    Personalised Community Certificate
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Download your high-resolution PNG certificate (with real scannable QR
                    verification) or challenge a neighbour to help unlock {savedCert.communityName}
                    &apos;s average.
                  </p>
                </div>

                <div className="border-4 border-double border-indigo-200 dark:border-indigo-800 bg-gradient-to-br from-slate-50 via-white to-indigo-50/40 dark:from-slate-900 dark:via-slate-950 dark:to-indigo-950/30 rounded-2xl p-6 sm:p-8 mb-6">
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
                    <div className="text-center sm:text-left">
                      <div className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600 dark:text-indigo-400 mb-1">
                        My Community Hub &bull; Official Benchmark
                      </div>
                      <h4 className="text-xl sm:text-2xl font-extrabold mb-3">
                        Certificate of Cognitive Assessment
                      </h4>
                      <p className="text-xs text-muted-foreground uppercase tracking-wider">
                        Awarded to
                      </p>
                      <div className="text-2xl font-extrabold mt-0.5 mb-3">
                        {savedCert.userName}
                      </div>
                      <div className="inline-flex items-baseline gap-2 bg-indigo-600 text-white px-4 py-1.5 rounded-xl mb-3">
                        <span className="text-xs font-semibold uppercase tracking-wider text-indigo-200">
                          IQ Score
                        </span>
                        <span className="text-2xl font-extrabold">{savedCert.scaledScore}</span>
                      </div>
                      <div className="text-xs text-muted-foreground space-y-0.5">
                        <div>
                          Community:{' '}
                          <span className="font-semibold text-foreground">
                            {savedCert.communityName}
                          </span>
                        </div>
                        <div>
                          Issued:{' '}
                          <span className="font-semibold text-foreground">
                            {savedCert.dateStr}
                          </span>
                        </div>
                        <div>
                          Certificate ID:{' '}
                          <span className="font-mono font-semibold text-foreground">
                            {savedCert.certId}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-center bg-white p-3 rounded-xl border border-slate-200 shadow-xs shrink-0">
                      <canvas ref={qrCanvasRef} width={104} height={104} className="rounded" />
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 mt-1.5">
                        Scan to Verify
                      </span>
                    </div>
                  </div>
                </div>

                {/* Challenge a Mate Box */}
                <div className="bg-muted/40 border rounded-xl p-4 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold">
                      Challenge a Neighbour &mdash; Invite Link
                    </div>
                    <div className="text-xs font-mono text-indigo-600 dark:text-indigo-400 truncate mt-0.5">
                      {getCognitiveChallengeUrl(savedCert.certId)}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0"
                    onClick={() => {
                      const url = getCognitiveChallengeUrl(savedCert.certId);
                      const msg = `I just completed the 36-question ${savedCert.communityName} Community Cognitive Assessment on My Community Hub! Think you can beat my score and help lift our town's average? Try it 100% free: ${url}`;
                      copyToClipboard(
                        msg,
                        'Challenge invite copied — paste into WhatsApp or Facebook!'
                      );
                    }}
                  >
                    <Share2 className="w-3.5 h-3.5 mr-1.5" />
                    Copy Challenge Invite
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Button
                    type="button"
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                    onClick={async () => {
                      await downloadCognitiveCertificatePng(savedCert);
                      toast({ title: 'High-res Certificate PNG downloaded!' });
                    }}
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Download PNG
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    className="font-bold"
                    onClick={() =>
                      copyToClipboard(
                        getCertificateVerifyUrl(savedCert.certId),
                        'Verification link copied!'
                      )
                    }
                  >
                    <Copy className="w-4 h-4 mr-2" />
                    Copy Verify Link
                  </Button>

                  <Button asChild variant="secondary" className="font-bold">
                    <Link href={`/verify/${savedCert.certId}`} target="_blank">
                      <ExternalLink className="w-4 h-4 mr-2" />
                      Open Verify Page
                    </Link>
                  </Button>
                </div>
              </div>

              {/* 6. TABBED 36-QUESTION BREAKDOWN */}
              <div className="rounded-2xl border bg-card shadow-xs p-6 sm:p-8">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
                  <div>
                    <h3 className="text-lg sm:text-xl font-extrabold">
                      Your 36-Question Answer Breakdown
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      <strong className="text-foreground">{savedCert.totalCorrect}/36</strong>{' '}
                      Correct &bull;{' '}
                      <strong className="text-foreground">{savedCert.accuracyPct}%</strong> Accuracy
                      &bull; Active Time:{' '}
                      <strong className="text-foreground">
                        {formatTime(savedCert.totalTimeSec)}
                      </strong>
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setScreen('start')}
                    className="font-bold self-start sm:self-auto"
                  >
                    <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                    Retake Test
                  </Button>
                </div>

                <div className="flex flex-wrap gap-2 mb-5 border-b pb-3">
                  {([1, 2, 3] as StageNumber[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setBreakdownStageTab(st)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                        breakdownStageTab === st
                          ? 'bg-indigo-600 text-white'
                          : 'bg-muted text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Stage {st}: {STAGE_META[st].name} (Q{(st - 1) * 12 + 1}–Q{st * 12})
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {answers
                    .filter((a) => a.stage === breakdownStageTab)
                    .map((a) => (
                      <div
                        key={a.id}
                        className="border rounded-xl p-3.5 flex items-start justify-between gap-3 bg-muted/20"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-extrabold">Q{a.id}</span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-background border text-muted-foreground">
                              {a.category}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground line-clamp-2 mb-1.5">
                            {a.prompt}
                          </p>
                          <div className="text-[11px] text-muted-foreground">
                            Your answer:{' '}
                            <span
                              className={`font-semibold ${
                                a.correct ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {a.userAnswer}
                            </span>
                            {!a.correct && (
                              <>
                                {' '}
                                &bull; Correct:{' '}
                                <span className="font-semibold text-foreground">
                                  {a.correctAnswer}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span
                            className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-full ${
                              a.correct
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                            }`}
                          >
                            {a.correct ? 'Correct' : 'Incorrect'}
                          </span>
                          <div className="text-[11px] text-muted-foreground font-mono mt-1">
                            {a.timeSec}s
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      <CognitiveTrainerModal
        trainerType={activeTrainer}
        onClose={() => setActiveTrainer(null)}
      />
    </div>
  );
}
