'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import {
  RotateCcw,
  Bot,
  Users,
  Crown,
  Flame,
  Feather,
  AlertCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type Player = 'red' | 'white';
type Difficulty = 'easy' | 'hard';

interface Piece {
  player: Player;
  isKing: boolean;
}

type BoardState = (Piece | null)[][];

interface Move {
  fromR: number;
  fromC: number;
  toR: number;
  toC: number;
  jumpedR?: number;
  jumpedC?: number;
}

// A complete turn sequence (1 step for a slide or single jump, 2+ steps for a multi-jump chain)
interface TurnSequence {
  steps: Move[];
  resultBoard: BoardState;
}

function initBoard(): BoardState {
  const b: BoardState = Array(8).fill(null).map(() => Array(8).fill(null));
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      // Dark squares only: (r + c) % 2 === 1
      if ((r + c) % 2 === 1) {
        if (r < 3) {
          b[r][c] = { player: 'white', isKing: false };
        } else if (r > 4) {
          b[r][c] = { player: 'red', isKing: false };
        }
      }
    }
  }
  return b;
}

function getPieceDirections(piece: Piece): [number, number][] {
  const dirs: [number, number][] = [];
  if (piece.player === 'red' || piece.isKing) dirs.push([-1, -1], [-1, 1]);
  if (piece.player === 'white' || piece.isKing) dirs.push([1, -1], [1, 1]);
  return dirs;
}

function getRawMovesForPiece(b: BoardState, r: number, c: number): Move[] {
  const piece = b[r][c];
  if (!piece) return [];
  const moves: Move[] = [];

  for (const [dr, dc] of getPieceDirections(piece)) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;

    if (!b[nr][nc]) {
      moves.push({ fromR: r, fromC: c, toR: nr, toC: nc });
    } else if (b[nr][nc]?.player !== piece.player) {
      const jnr = nr + dr;
      const jnc = nc + dc;
      if (jnr >= 0 && jnr < 8 && jnc >= 0 && jnc < 8 && !b[jnr][jnc]) {
        moves.push({
          fromR: r,
          fromC: c,
          toR: jnr,
          toC: jnc,
          jumpedR: nr,
          jumpedC: nc,
        });
      }
    }
  }
  return moves;
}

function getJumpsForPiece(b: BoardState, r: number, c: number): Move[] {
  return getRawMovesForPiece(b, r, c).filter((m) => m.jumpedR !== undefined);
}

function applySingleMove(move: Move, currentBoard: BoardState): { board: BoardState; crowned: boolean } {
  const nextBoard = currentBoard.map((row) => [...row]);
  const piece = nextBoard[move.fromR][move.fromC]!;
  nextBoard[move.fromR][move.fromC] = null;

  if (move.jumpedR !== undefined && move.jumpedC !== undefined) {
    nextBoard[move.jumpedR][move.jumpedC] = null;
  }

  let isKing = piece.isKing;
  let crowned = false;
  if (!isKing && piece.player === 'red' && move.toR === 0) {
    isKing = true;
    crowned = true;
  }
  if (!isKing && piece.player === 'white' && move.toR === 7) {
    isKing = true;
    crowned = true;
  }

  nextBoard[move.toR][move.toC] = { ...piece, isKing };
  return { board: nextBoard, crowned };
}

// Recursively expand all complete multi-jump sequences starting from a single piece
function expandJumpChains(
  b: BoardState,
  r: number,
  c: number,
  prefix: Move[] = []
): TurnSequence[] {
  const jumps = getJumpsForPiece(b, r, c);
  if (jumps.length === 0) {
    return prefix.length > 0 ? [{ steps: prefix, resultBoard: b }] : [];
  }

  const sequences: TurnSequence[] = [];
  for (const jump of jumps) {
    const { board: nextBoard, crowned } = applySingleMove(jump, b);
    const nextSteps = [...prefix, jump];
    // Standard English Draughts rule: reaching the king row ends the turn
    if (crowned) {
      sequences.push({ steps: nextSteps, resultBoard: nextBoard });
    } else {
      const deeper = expandJumpChains(nextBoard, jump.toR, jump.toC, nextSteps);
      if (deeper.length > 0) {
        sequences.push(...deeper);
      } else {
        sequences.push({ steps: nextSteps, resultBoard: nextBoard });
      }
    }
  }
  return sequences;
}

function getAllLegalTurnSequences(b: BoardState, player: Player, forcedCaptures: boolean): TurnSequence[] {
  const jumpSequences: TurnSequence[] = [];
  const slideSequences: TurnSequence[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (b[r][c]?.player !== player) continue;
      const jumps = expandJumpChains(b, r, c);
      if (jumps.length > 0) {
        jumpSequences.push(...jumps);
      }
      if (!forcedCaptures || jumpSequences.length === 0) {
        const slides = getRawMovesForPiece(b, r, c).filter((m) => m.jumpedR === undefined);
        for (const s of slides) {
          const { board: nextBoard } = applySingleMove(s, b);
          slideSequences.push({ steps: [s], resultBoard: nextBoard });
        }
      }
    }
  }

  if (forcedCaptures && jumpSequences.length > 0) {
    return jumpSequences;
  }
  return [...jumpSequences, ...slideSequences];
}

// Heuristic board evaluation from White's (AI) perspective
function evaluateBoard(b: BoardState): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p) continue;
      const base = p.isKing ? 5.5 : 3.0;
      const centerBonus = c >= 2 && c <= 5 && r >= 2 && r <= 5 ? 0.35 : 0;
      const advanceBonus = p.isKing ? 0 : p.player === 'white' ? r * 0.12 : (7 - r) * 0.12;
      const backRowBonus = !p.isKing && ((p.player === 'white' && r === 0) || (p.player === 'red' && r === 7)) ? 0.4 : 0;
      const val = base + centerBonus + advanceBonus + backRowBonus;
      score += p.player === 'white' ? val : -val;
    }
  }
  return score;
}

function minimax(
  b: BoardState,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean
): number {
  const player: Player = maximizingWhite ? 'white' : 'red';
  const sequences = getAllLegalTurnSequences(b, player, true);
  if (sequences.length === 0) {
    return maximizingWhite ? -1000 - depth : 1000 + depth;
  }
  if (depth === 0) {
    return evaluateBoard(b);
  }

  if (maximizingWhite) {
    let maxEval = -Infinity;
    for (const seq of sequences) {
      const ev = minimax(seq.resultBoard, depth - 1, alpha, beta, false);
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const seq of sequences) {
      const ev = minimax(seq.resultBoard, depth - 1, alpha, beta, true);
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

export function CheckersGame() {
  const [board, setBoard] = useState<BoardState>(() => initBoard());
  const [turn, setTurn] = useState<Player>('red'); // Red moves first (bottom to top)
  const [isVsAi, setIsVsAi] = useState(true);
  const [difficulty, setDifficulty] = useState<Difficulty>('hard');
  const [selectedPos, setSelectedPos] = useState<[number, number] | null>(null);
  // When in the middle of a mandatory multi-jump chain, lock selection to this piece
  const [chainLockPos, setChainLockPos] = useState<[number, number] | null>(null);
  const [winner, setWinner] = useState<Player | 'tie' | null>(null);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [lastMultiJumpCount, setLastMultiJumpCount] = useState<number>(0);

  const aiTimersRef = useRef<number[]>([]);

  // Scores / stats
  const [scores, setScores] = useState({ red: 0, white: 0 });

  useEffect(() => {
    try {
      const saved = localStorage.getItem('timewaisters_checkers_scores');
      if (saved) setScores(JSON.parse(saved));
    } catch {
      // ignore
    }
    return () => {
      aiTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const clearAiTimers = useCallback(() => {
    aiTimersRef.current.forEach((id) => window.clearTimeout(id));
    aiTimersRef.current = [];
  }, []);

  const isHardRules = difficulty === 'hard';

  // Count pieces
  const pieceCounts = useMemo(() => {
    let red = 0;
    let white = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p?.player === 'red') red++;
        if (p?.player === 'white') white++;
      }
    }
    return { red, white };
  }, [board]);

  // All pieces belonging to current player that currently have a jump available
  const forcedJumpPieceKeys = useMemo(() => {
    const keys = new Set<string>();
    if (winner || (isVsAi && turn === 'white')) return keys;

    if (chainLockPos) {
      keys.add(`${chainLockPos[0]},${chainLockPos[1]}`);
      return keys;
    }

    if (!isHardRules) return keys;

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (board[r][c]?.player === turn && getJumpsForPiece(board, r, c).length > 0) {
          keys.add(`${r},${c}`);
        }
      }
    }
    return keys;
  }, [board, turn, isHardRules, chainLockPos, winner, isVsAi]);

  const mustJumpNow = forcedJumpPieceKeys.size > 0;

  // Available moves for currently selected piece
  const validMovesForSelected = useMemo(() => {
    if (!selectedPos) return [];
    const [r, c] = selectedPos;
    if (chainLockPos) {
      if (chainLockPos[0] !== r || chainLockPos[1] !== c) return [];
      return getJumpsForPiece(board, r, c);
    }
    if (isHardRules && mustJumpNow) {
      return getJumpsForPiece(board, r, c);
    }
    return getRawMovesForPiece(board, r, c);
  }, [selectedPos, board, chainLockPos, isHardRules, mustJumpNow]);

  const updateScore = useCallback((w: Player) => {
    setScores((prev) => {
      const updated = {
        red: w === 'red' ? prev.red + 1 : prev.red,
        white: w === 'white' ? prev.white + 1 : prev.white,
      };
      try {
        localStorage.setItem('timewaisters_checkers_scores', JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  }, []);

  // Check game over
  const checkGameOver = useCallback(
    (b: BoardState, nextTurn: Player) => {
      let redCount = 0;
      let whiteCount = 0;
      let hasValidMove = false;

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = b[r][c];
          if (p?.player === 'red') redCount++;
          if (p?.player === 'white') whiteCount++;
          if (p?.player === nextTurn && !hasValidMove) {
            if (getRawMovesForPiece(b, r, c).length > 0) hasValidMove = true;
          }
        }
      }

      if (redCount === 0 || (!hasValidMove && nextTurn === 'red')) {
        setWinner('white');
        updateScore('white');
        return true;
      }
      if (whiteCount === 0 || (!hasValidMove && nextTurn === 'white')) {
        setWinner('red');
        updateScore('red');
        return true;
      }
      return false;
    },
    [updateScore]
  );

  // Bot AI move (supports animated multi-jumps in Hard mode + Minimax depth 4)
  const triggerAiMove = useCallback(
    (currentBoard: BoardState, activeDifficulty: Difficulty) => {
      clearAiTimers();
      setIsAiThinking(true);

      const thinkTimer = window.setTimeout(() => {
        const useForced = activeDifficulty === 'hard';
        const sequences = getAllLegalTurnSequences(currentBoard, 'white', useForced);

        if (sequences.length === 0) {
          setWinner('red');
          updateScore('red');
          setIsAiThinking(false);
          return;
        }

        let chosen: TurnSequence;
        if (activeDifficulty === 'hard') {
          // Minimax with alpha-beta pruning (depth 4) for smart Hard AI
          let bestScore = -Infinity;
          let bestCandidates: TurnSequence[] = [];
          for (const seq of sequences) {
            const score = minimax(seq.resultBoard, 3, -Infinity, Infinity, false);
            if (score > bestScore + 0.01) {
              bestScore = score;
              bestCandidates = [seq];
            } else if (Math.abs(score - bestScore) <= 0.01) {
              bestCandidates.push(seq);
            }
          }
          chosen = bestCandidates[Math.floor(Math.random() * bestCandidates.length)];
        } else {
          // Easy AI: relaxed single-hop or random move
          const jumpSeqs = sequences.filter((s) => s.steps[0].jumpedR !== undefined);
          if (jumpSeqs.length > 0 && Math.random() < 0.65) {
            // In easy mode, take only the first hop so easy feels forgiving
            const pick = jumpSeqs[Math.floor(Math.random() * jumpSeqs.length)];
            const firstStep = pick.steps[0];
            const { board: b1 } = applySingleMove(firstStep, currentBoard);
            chosen = { steps: [firstStep], resultBoard: b1 };
          } else {
            const slideSeqs = sequences.filter((s) => s.steps[0].jumpedR === undefined);
            const pool = slideSeqs.length > 0 ? slideSeqs : sequences;
            const pick = pool[Math.floor(Math.random() * pool.length)];
            const firstStep = pick.steps[0];
            const { board: b1 } = applySingleMove(firstStep, currentBoard);
            chosen = { steps: [firstStep], resultBoard: b1 };
          }
        }

        // Animate each hop of the chosen sequence (420ms per hop for multi-jumps)
        let workingBoard = currentBoard;
        chosen.steps.forEach((step, idx) => {
          const hopTimer = window.setTimeout(() => {
            const { board: nextB } = applySingleMove(step, workingBoard);
            workingBoard = nextB;
            setBoard(nextB);

            const isFinalHop = idx === chosen.steps.length - 1;
            if (isFinalHop) {
              setIsAiThinking(false);
              if (chosen.steps.length >= 2) {
                setLastMultiJumpCount(chosen.steps.length);
              } else {
                setLastMultiJumpCount(0);
              }
              if (!checkGameOver(nextB, 'red')) {
                setTurn('red');
              }
            }
          }, idx * 420);
          aiTimersRef.current.push(hopTimer);
        });
      }, 450);

      aiTimersRef.current.push(thinkTimer);
    },
    [clearAiTimers, checkGameOver, updateScore]
  );

  // Handle cell click
  const handleCellClick = (r: number, c: number) => {
    if (winner || isAiThinking) return;
    if (isVsAi && turn === 'white') return;

    const clickedPiece = board[r][c];

    // If locked in a multi-jump chain, only allow clicking destinations for that locked piece
    if (chainLockPos) {
      const matchMove = validMovesForSelected.find((m) => m.toR === r && m.toC === c);
      if (!matchMove) return;

      const { board: nextBoard, crowned } = applySingleMove(matchMove, board);
      setBoard(nextBoard);

      const furtherJumps = crowned ? [] : getJumpsForPiece(nextBoard, matchMove.toR, matchMove.toC);
      if (furtherJumps.length > 0) {
        // Must continue jumping!
        setChainLockPos([matchMove.toR, matchMove.toC]);
        setSelectedPos([matchMove.toR, matchMove.toC]);
        return;
      }

      // Chain finished
      setChainLockPos(null);
      setSelectedPos(null);
      setLastMultiJumpCount(0);
      const nextPlayer: Player = turn === 'red' ? 'white' : 'red';
      setTurn(nextPlayer);
      if (!checkGameOver(nextBoard, nextPlayer)) {
        if (isVsAi && nextPlayer === 'white') {
          triggerAiMove(nextBoard, difficulty);
        }
      }
      return;
    }

    // If clicking own piece, select it (in Hard mode with forced jumps, only allow selecting a jumping piece)
    if (clickedPiece && clickedPiece.player === turn) {
      if (isHardRules && mustJumpNow && !forcedJumpPieceKeys.has(`${r},${c}`)) {
        return;
      }
      setSelectedPos([r, c]);
      return;
    }

    // If a piece is already selected, check if clicking a valid destination
    if (selectedPos) {
      const matchMove = validMovesForSelected.find((m) => m.toR === r && m.toC === c);
      if (matchMove) {
        const { board: nextBoard, crowned } = applySingleMove(matchMove, board);
        setBoard(nextBoard);
        setLastMultiJumpCount(0);

        const wasJump = matchMove.jumpedR !== undefined;
        // In Hard mode, if this was a jump and the same piece can jump again (and wasn't just crowned), MUST continue!
        if (isHardRules && wasJump && !crowned) {
          const furtherJumps = getJumpsForPiece(nextBoard, matchMove.toR, matchMove.toC);
          if (furtherJumps.length > 0) {
            setChainLockPos([matchMove.toR, matchMove.toC]);
            setSelectedPos([matchMove.toR, matchMove.toC]);
            return;
          }
        }

        setSelectedPos(null);
        const nextPlayer: Player = turn === 'red' ? 'white' : 'red';
        setTurn(nextPlayer);

        if (!checkGameOver(nextBoard, nextPlayer)) {
          if (isVsAi && nextPlayer === 'white') {
            triggerAiMove(nextBoard, difficulty);
          }
        }
        return;
      }
    }

    setSelectedPos(null);
  };

  const handleReset = useCallback(() => {
    clearAiTimers();
    setBoard(initBoard());
    setTurn('red');
    setSelectedPos(null);
    setChainLockPos(null);
    setWinner(null);
    setIsAiThinking(false);
    setLastMultiJumpCount(0);
  }, [clearAiTimers]);

  return (
    <div className="w-full max-w-md mx-auto flex flex-col items-center">
      {/* Top Header Controls: Mode & Scores */}
      <div className="w-full flex items-center justify-between mb-2 px-1 gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant={isVsAi ? 'default' : 'outline'}
            onClick={() => {
              setIsVsAi(true);
              handleReset();
            }}
            className="h-8 text-xs font-semibold gap-1.5"
          >
            <Bot className="w-3.5 h-3.5" />
            vs AI
          </Button>
          <Button
            size="sm"
            variant={!isVsAi ? 'default' : 'outline'}
            onClick={() => {
              setIsVsAi(false);
              handleReset();
            }}
            className="h-8 text-xs font-semibold gap-1.5"
          >
            <Users className="w-3.5 h-3.5" />
            Pass & Play
          </Button>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold">
          <div className="flex items-center gap-1 bg-rose-500/10 text-rose-600 dark:text-rose-400 px-2 py-1 rounded-full">
            <span>Red: {scores.red}</span>
          </div>
          <div className="flex items-center gap-1 bg-slate-500/10 text-slate-700 dark:text-slate-300 px-2 py-1 rounded-full">
            <span>White: {scores.white}</span>
          </div>
        </div>
      </div>

      {/* Difficulty Selector: Easy vs Hard (Official Rules) */}
      <div className="w-full mb-3 px-1">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-muted/60 border">
          <button
            type="button"
            onClick={() => {
              if (difficulty !== 'easy') {
                setDifficulty('easy');
                handleReset();
              }
            }}
            className={cn(
              'flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-bold transition-all',
              difficulty === 'easy'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Feather className="w-3.5 h-3.5" />
            Easy (Casual)
          </button>
          <button
            type="button"
            onClick={() => {
              if (difficulty !== 'hard') {
                setDifficulty('hard');
                handleReset();
              }
            }}
            className={cn(
              'flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-bold transition-all',
              difficulty === 'hard'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Flame className="w-3.5 h-3.5" />
            Hard (Official Rules)
          </button>
        </div>
        <p className="text-[11px] text-muted-foreground text-center mt-1.5">
          {isHardRules
            ? 'Official Draughts: Forced captures & mandatory multi-jump chains (2+ jumps) + smart AI.'
            : 'Casual Play: Optional jumps, single captures & relaxed AI.'}
        </p>
      </div>

      {/* Turn & Piece Status */}
      <div className="w-full flex items-center justify-between mb-2 px-1 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="text-muted-foreground">Turn:</span>
          <Badge
            variant="outline"
            className={cn(
              'font-bold',
              turn === 'red'
                ? 'bg-rose-500/15 border-rose-500 text-rose-600 dark:text-rose-400'
                : 'bg-slate-200 dark:bg-slate-800 text-foreground'
            )}
          >
            {turn === 'red' ? '🔴 Red (You)' : isVsAi ? '⚪ White (AI Thinking...)' : '⚪ White'}
          </Badge>
        </div>
        <div className="text-muted-foreground font-mono">
          🔴 {pieceCounts.red} vs ⚪ {pieceCounts.white}
        </div>
      </div>

      {/* Mandatory Jump / Multi-Jump Alert Banner */}
      {!winner && (chainLockPos || (isHardRules && mustJumpNow)) && (
        <div className="w-full mb-2.5 px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5 animate-pulse">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          {chainLockPos
            ? 'Multi-Jump! You must keep jumping with this piece.'
            : 'Forced Capture! Select a highlighted piece to jump.'}
        </div>
      )}

      {!winner && lastMultiJumpCount >= 2 && (
        <div className="w-full mb-2.5 px-3 py-1.5 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-800 dark:text-indigo-200 text-xs font-semibold text-center">
          ⚡ AI executed a {lastMultiJumpCount}x multi-jump!
        </div>
      )}

      {/* 8x8 Board Card */}
      <Card className="w-full p-2 sm:p-3 shadow-md border-border/80 flex flex-col items-center">
        <div className="grid grid-cols-8 gap-0.5 border-4 border-amber-950 rounded-lg overflow-hidden bg-amber-950 shadow-inner">
          {board.map((row, r) =>
            row.map((cell, c) => {
              const isDark = (r + c) % 2 === 1;
              const isSelected = selectedPos && selectedPos[0] === r && selectedPos[1] === c;
              const isForcedPiece = forcedJumpPieceKeys.has(`${r},${c}`);
              const isValidDestination = validMovesForSelected.some(
                (m) => m.toR === r && m.toC === c
              );

              return (
                <button
                  key={`${r}-${c}`}
                  disabled={!isDark}
                  onClick={() => handleCellClick(r, c)}
                  className={cn(
                    'w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center relative transition-all duration-150',
                    isDark ? 'bg-amber-900/90' : 'bg-amber-100 dark:bg-amber-200/90 cursor-default',
                    isSelected && 'ring-2 ring-amber-400 z-10',
                    !isSelected && isForcedPiece && 'ring-2 ring-yellow-300/90 bg-amber-800/95'
                  )}
                >
                  {/* Destination indicator dot */}
                  {isValidDestination && (
                    <span className="w-3.5 h-3.5 rounded-full bg-emerald-400/90 shadow-md animate-pulse z-10" />
                  )}

                  {/* Checker piece */}
                  {cell && (
                    <div
                      className={cn(
                        'w-7 h-7 sm:w-8 sm:h-8 rounded-full shadow-md flex items-center justify-center transition-transform active:scale-95 border-2',
                        cell.player === 'red'
                          ? 'bg-gradient-to-b from-rose-500 to-rose-700 border-rose-300 text-white'
                          : 'bg-gradient-to-b from-slate-100 to-slate-300 border-slate-400 text-slate-800',
                        isForcedPiece && 'ring-2 ring-yellow-300 animate-pulse'
                      )}
                    >
                      {cell.isKing && (
                        <Crown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300 fill-current animate-pulse" />
                      )}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      </Card>

      {/* Winner overlay or Reset button */}
      <div className="w-full mt-3 flex flex-col items-center gap-2">
        {winner && (
          <div className="w-full p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-900 dark:text-emerald-200 text-center font-bold text-sm animate-in zoom-in-95">
            🎉 {winner === 'red' ? 'Red Wins the Game!' : 'White Wins the Game!'}
          </div>
        )}

        <Button
          variant="outline"
          onClick={handleReset}
          className="gap-2 text-xs font-semibold h-10 w-full"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Draughts Board
        </Button>
      </div>
    </div>
  );
}
