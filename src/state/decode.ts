/**
 * Automatic decoding: runs the decoder in the dictionary worker for the
 * current text and guesses, and keeps its progress and results.
 */
import { create } from 'zustand';
import { findConflicts, type Key } from '../core/key.ts';
import { decodeWords, type DecodeProgress, type DecodeResult } from '../dictionary/client.ts';
import { useDictionary } from './dictionary.ts';
import { useGame } from './game.ts';
import { distinctShapes } from './matches.ts';
import { usePuzzle } from './store.ts';

export const MAX_CANDIDATE_CHOICES = [25, 50, 100, 250] as const;
const TIME_LIMIT_MS = 30_000;

interface DecodeState {
  open: boolean;
  running: boolean;
  /** Start from the current guesses (otherwise from none). */
  keepGuesses: boolean;
  /** Matches tried per word, most frequent first. */
  maxCandidates: number;
  progress: DecodeProgress | null;
  result: DecodeResult | null;
  error: string | null;
  /** The text and dictionary the result is for; it's hidden once either changes. */
  forText: string | null;
  forDictionary: string | null;
  setKeepGuesses: (value: boolean) => void;
  setMaxCandidates: (value: number) => void;
  /** Opens the panel and starts decoding. */
  start: () => void;
  stop: () => void;
  close: () => void;
}

let cancelRunning: (() => void) | null = null;

/**
 * What the last run started from, and the key objects decoding filled in
 * (the best solution, or one picked with "Use this"). While the guesses are
 * still one of those, "my guesses" means what that run started from, not the
 * decoder's own answer, so decoding again gives the same choices. Any edit
 * makes a new key object, so edited guesses are kept as the user's.
 */
let lastRun: { text: string; start: Key; filled: WeakSet<Key> } | null = null;

/** Replaces the guesses with a decoded solution, remembering it came from decoding. */
export function applySolution(key: Key) {
  const puzzle = usePuzzle.getState();
  puzzle.applyKey(key);
  lastRun?.filled.add(usePuzzle.getState().key);
}

/** Why decoding can't start right now, or null if it can. */
export function decodeBlocker(): string | null {
  if (useGame.getState().enabled) return 'Decode is off in game mode.';
  const dictionary = useDictionary.getState().status;
  if (dictionary.state !== 'ready') return 'Choose a dictionary first (under Configuration, at the top).';
  const { parsed, key } = usePuzzle.getState();
  if (parsed.letterCount === 0) return 'Build a workspace first.';
  if (findConflicts(key).length > 0) return 'Two cipher letters share a guess; fix that first.';
  return null;
}

export const useDecode = create<DecodeState>()((set, get) => ({
  open: false,
  running: false,
  keepGuesses: true,
  maxCandidates: 100,
  progress: null,
  result: null,
  error: null,
  forText: null,
  forDictionary: null,
  setKeepGuesses: (keepGuesses) => set({ keepGuesses }),
  setMaxCandidates: (maxCandidates) => set({ maxCandidates }),

  start: () => {
    cancelRunning?.();
    const blocker = decodeBlocker();
    if (blocker) {
      set({ open: true, running: false, error: blocker, result: null, progress: null });
      return;
    }
    const status = useDictionary.getState().status;
    if (status.state !== 'ready') return;
    const dictionaryId = status.result.id;
    const { parsed, cipherText, key: current } = usePuzzle.getState();
    let startKey: Key = get().keepGuesses ? current : {};
    if (get().keepGuesses && lastRun?.text === cipherText && lastRun.filled.has(current)) startKey = lastRun.start;
    set({
      open: true,
      running: true,
      progress: null,
      result: null,
      error: null,
      forText: cipherText,
      forDictionary: dictionaryId,
    });

    const { result, cancel } = decodeWords(
      dictionaryId,
      distinctShapes(parsed),
      startKey,
      { maxCandidates: get().maxCandidates, timeLimitMs: TIME_LIMIT_MS },
      (progress) => set({ progress }),
    );
    cancelRunning = cancel;
    // Stop if the text or dictionary changes underneath.
    const unsubscribe = [
      usePuzzle.subscribe((s, prev) => s.cipherText !== prev.cipherText && cancel()),
      useDictionary.subscribe((s, prev) => s.status !== prev.status && cancel()),
    ];

    result
      .then((outcome) => {
        if (cancelRunning !== cancel) return; // a newer run took over
        set({ running: false, result: outcome });
        // The answer (or a near one) is on screen now, so this puzzle no longer scores in game mode.
        if (outcome.solutions.length > 0 || outcome.partials.length > 0) useGame.getState().markDecoded(cipherText);
        lastRun = { text: cipherText, start: startKey, filled: new WeakSet() };
        // Fill in the best solution, unless the puzzle changed meanwhile (that stays the user's).
        const puzzle = usePuzzle.getState();
        const best = outcome.solutions[0];
        if (best && puzzle.cipherText === cipherText && puzzle.key === current) applySolution(best.key);
      })
      .catch((error: unknown) => {
        if (cancelRunning !== cancel) return;
        set({ running: false, error: error instanceof Error ? error.message : String(error) });
      })
      .finally(() => {
        unsubscribe.forEach((u) => u());
        if (cancelRunning === cancel) cancelRunning = null;
      });
  },

  stop: () => cancelRunning?.(),

  close: () => {
    // Forget the run first, so its late reply is ignored instead of filling in the puzzle.
    const cancel = cancelRunning;
    cancelRunning = null;
    cancel?.();
    set({ open: false, running: false });
  },
}));

// Game mode has no decoding: turning it on stops a run and closes the panel.
useGame.subscribe((state, prev) => {
  if (state.enabled && !prev.enabled) useDecode.getState().close();
});
