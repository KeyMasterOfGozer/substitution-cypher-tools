/**
 * Game mode: match counts start hidden, revealing them costs points.
 *
 * Hints are kept per puzzle text and separately from the undo history, so
 * undoing, reloading or turning game mode off and on doesn't refund them.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ParsedCiphertext } from '../core/cipher.ts';
import { scoreGame, type GameScore, type HintLevel, type Hints } from '../core/game.ts';
import type { Key } from '../core/key.ts';
import type { MatchResult } from '../core/patterns.ts';
import { distinctShapes, useMatches } from './matches.ts';
import { usePuzzle } from './store.ts';

export interface Round {
  hints: Hints;
  /** The puzzle was decoded automatically, so the round doesn't score. */
  decoded: boolean;
}

const NEW_ROUND: Round = { hints: {}, decoded: false };

/** How many puzzles' rounds to remember. */
const MAX_ROUNDS = 20;

interface GameState {
  enabled: boolean;
  /** Rounds by ciphertext, most recently changed first. */
  rounds: readonly (readonly [text: string, round: Round])[];
  setEnabled: (enabled: boolean) => void;
  /** Reveals a word's match count (1) or its matching words (2). Never hides anything again. */
  reveal: (shapeId: string, level: HintLevel) => void;
  markDecoded: (text: string) => void;
  /** Keeps the round going when the puzzle's text is corrected. */
  carryRound: (from: string, to: string) => void;
  /** Starts the current puzzle over: no guesses, no hints. Not undoable, or undo would refund the hints. */
  restart: () => void;
}

export function roundFor(rounds: GameState['rounds'], text: string): Round {
  return rounds.find(([t]) => t === text)?.[1] ?? NEW_ROUND;
}

function withRound(rounds: GameState['rounds'], text: string, round: Round): GameState['rounds'] {
  return [[text, round] as const, ...rounds.filter(([t]) => t !== text)].slice(0, MAX_ROUNDS);
}

/** Reads saved rounds defensively: anything malformed is ignored. */
function readRounds(value: unknown): GameState['rounds'] {
  if (!Array.isArray(value)) return [];
  const rounds: [string, Round][] = [];
  for (const entry of value) {
    if (!Array.isArray(entry) || typeof entry[0] !== 'string' || typeof entry[1] !== 'object' || !entry[1]) continue;
    const saved = entry[1] as { hints?: unknown; decoded?: unknown };
    const hints = typeof saved.hints === 'object' && saved.hints ? Object.entries(saved.hints) : [];
    rounds.push([
      entry[0],
      {
        hints: Object.fromEntries(hints.filter(([, level]) => level === 1 || level === 2)) as Hints,
        decoded: saved.decoded === true,
      },
    ]);
  }
  return rounds.slice(0, MAX_ROUNDS);
}

export const useGame = create<GameState>()(
  persist(
    (set) => ({
      enabled: false,
      rounds: [],
      setEnabled: (enabled) => {
        useMatches.getState().setOpenWord(null);
        set({ enabled });
      },
      reveal: (shapeId, level) =>
        set(({ rounds }) => {
          const text = usePuzzle.getState().cipherText;
          const round = roundFor(rounds, text);
          if ((round.hints[shapeId] ?? 0) >= level) return {};
          return { rounds: withRound(rounds, text, { ...round, hints: { ...round.hints, [shapeId]: level } }) };
        }),
      markDecoded: (text) =>
        set(({ rounds }) => ({ rounds: withRound(rounds, text, { ...roundFor(rounds, text), decoded: true }) })),
      carryRound: (from, to) => set(({ rounds }) => ({ rounds: withRound(rounds, to, roundFor(rounds, from)) })),
      restart: () => {
        const { cipherText, restartPuzzle } = usePuzzle.getState();
        restartPuzzle();
        useMatches.getState().setOpenWord(null);
        set(({ rounds }) => ({ rounds: rounds.filter(([t]) => t !== cipherText) }));
      },
    }),
    {
      name: 'substitution-cypher-tools:game',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ enabled: state.enabled, rounds: state.rounds }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as { enabled?: unknown; rounds?: unknown };
        return { ...current, enabled: saved.enabled === true, rounds: readRounds(saved.rounds) };
      },
    },
  ),
);

/** The current puzzle's round. */
export function useRound(): Round {
  const text = usePuzzle((s) => s.cipherText);
  return useGame((s) => roundFor(s.rounds, text));
}

// Every badge asks for the same score, so remember the last one.
let last: {
  parsed: ParsedCiphertext;
  forKey: Key;
  results: Record<string, MatchResult>;
  round: Round;
  score: GameScore;
} | null = null;

/** The current puzzle's score, worked out from the latest match results. */
export function useScore(): GameScore {
  const parsed = usePuzzle((s) => s.parsed);
  // The key the results are for, not the live one, so a word never scores on an out-of-date count.
  const forKey = useMatches((s) => s.forKey);
  const results = useMatches((s) => s.results);
  const round = useRound();
  if (!last || last.parsed !== parsed || last.forKey !== forKey || last.results !== results || last.round !== round) {
    last = { parsed, forKey, results, round, score: scoreGame(parsed, distinctShapes(parsed), forKey, results, round.hints) };
  }
  return last.score;
}
