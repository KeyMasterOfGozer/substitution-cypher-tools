/**
 * Live word-match counts: whenever the text, the key or the loaded
 * dictionary changes, the worker re-matches every distinct cipher word.
 */
import { create } from 'zustand';
import type { ParsedCiphertext } from '../core/cipher.ts';
import { EMPTY_KEY, type Key } from '../core/key.ts';
import { shapeOfWord, type MatchResult, type WordShape } from '../core/patterns.ts';
import { matchWords } from '../dictionary/client.ts';
import { useDictionary } from './dictionary.ts';
import { usePuzzle } from './store.ts';

/** How many matching words to fetch per cipher word for the list. */
export const MATCH_LIST_LIMIT = 200;

interface MatchesState {
  /** Results by WordShape id, for the dictionary in `dictionaryId`. */
  results: Record<string, MatchResult>;
  /** The guesses `results` are for (they arrive a moment after the puzzle's key changes). */
  forKey: Key;
  dictionaryId: string | null;
  /** Time the last match pass took in the worker. */
  ms: number | null;
  error: string | null;
  /** Position key ("line:word") of the word whose match list is open. */
  openWord: string | null;
  setOpenWord: (key: string | null) => void;
}

export const useMatches = create<MatchesState>()((set) => ({
  results: {},
  forKey: EMPTY_KEY,
  dictionaryId: null,
  ms: null,
  error: null,
  openWord: null,
  setOpenWord: (openWord) => set({ openWord }),
}));

/** Distinct matchable cipher words in the text. */
export function distinctShapes(parsed: ParsedCiphertext): WordShape[] {
  const byId = new Map<string, WordShape>();
  for (const line of parsed.lines) {
    for (const word of line.words) {
      const shape = shapeOfWord(word.cells);
      if (shape && !byId.has(shape.id)) byId.set(shape.id, shape);
    }
  }
  return [...byId.values()];
}

let token = 0;
let scheduled = false;

async function run() {
  scheduled = false;
  const current = ++token;
  const dictionary = useDictionary.getState();
  const readyId = dictionary.status.state === 'ready' ? dictionary.status.result.id : null;
  if (!readyId) {
    useMatches.setState({ results: {}, dictionaryId: null, ms: null, error: null, openWord: null });
    return;
  }
  const { parsed, key } = usePuzzle.getState();
  const shapes = distinctShapes(parsed);
  if (shapes.length === 0) {
    useMatches.setState({ results: {}, dictionaryId: readyId, ms: 0, error: null });
    return;
  }
  try {
    const { results, ms } = await matchWords(readyId, shapes, key, MATCH_LIST_LIMIT);
    if (current === token) useMatches.setState({ results, forKey: key, dictionaryId: readyId, ms, error: null });
  } catch (error) {
    if (current === token) useMatches.setState({ error: error instanceof Error ? error.message : String(error) });
  }
}

/** Coalesces bursts of changes into one match pass. */
function schedule() {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => void run());
}

let started = false;

/** Starts keeping match results up to date. Safe to call more than once. */
export function startMatching() {
  if (started) return;
  started = true;
  usePuzzle.subscribe((state, prev) => {
    if (state.parsed !== prev.parsed || state.key !== prev.key) schedule();
  });
  useDictionary.subscribe((state, prev) => {
    if (state.status !== prev.status) schedule();
  });
  schedule();
}
