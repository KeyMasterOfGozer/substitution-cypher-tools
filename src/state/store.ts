import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULT_ALPHABET, addLetters, removeLetter } from '../core/alphabet.ts';
import { parseCiphertext, type ParsedCiphertext } from '../core/cipher.ts';
import { EMPTY_HISTORY, record, redo, undo, type History } from '../core/history.ts';
import {
  EMPTY_KEY,
  clearGuess,
  conflictedCiphers,
  findConflicts,
  keepGuessesFor,
  setGuess,
  type Conflict,
  type Key,
} from '../core/key.ts';

/** What undo/redo restores: the text and the guesses always travel together. */
interface Snapshot {
  cipherText: string;
  key: Key;
}

interface PuzzleState extends Snapshot {
  parsed: ParsedCiphertext;
  /** Plaintext letters guesses are made from (A–Z plus any extras). */
  alphabet: readonly string[];
  /** Plaintext letters guessed for more than one cipher letter (derived from `key`). */
  conflicts: Conflict[];
  /** Cipher letters involved in any conflict (derived from `key`). */
  conflicted: ReadonlySet<string>;
  /** `letterIndex` of the solution box that has focus (or last had it); null when none. */
  focusedIndex: number | null;
  /** Cipher letter of the focused Key entry; null when none. */
  focusedKeyCipher: string | null;
  history: History<Snapshot>;

  /**
   * Builds the workspace from a ciphertext. Guesses for cipher letters that
   * are still in the new text are kept (so fixing a typo loses nothing);
   * use `resetKey` to start a new puzzle clean. Undoable.
   */
  loadCipherText: (text: string) => void;
  /** Guesses `plain` for `cipher`; a letter not yet in the alphabet is added to it. Undoable. */
  setGuess: (cipher: string, plain: string) => void;
  clearGuess: (cipher: string) => void;
  /** Sets several guesses as one undoable step (e.g. filling in a whole word). */
  setGuesses: (guesses: Readonly<Record<string, string>>) => void;
  /**
   * Starts over with a new puzzle as one undoable step: new text and the
   * given key (empty by default). Letters in `alphabet` are added to the
   * current alphabet.
   */
  loadPuzzle: (puzzle: { cipherText: string; key?: Key; alphabet?: readonly string[] }) => void;
  /** Replaces every guess with `key` as one undoable step (e.g. a decoded solution). */
  applyKey: (key: Key) => void;
  /** Clears every guess. Undoable. */
  resetKey: () => void;
  /**
   * Clears every guess for good: undo can't bring back this text's guesses,
   * only earlier puzzles. For starting a game round over.
   */
  restartPuzzle: () => void;
  undo: () => void;
  redo: () => void;
  setFocusedIndex: (index: number | null) => void;
  setFocusedKeyCipher: (cipher: string | null) => void;
  addToAlphabet: (letters: string) => void;
  removeFromAlphabet: (letter: string) => void;
  resetAlphabet: () => void;
}

/** Everything derived from the text and key. */
function derive(cipherText: string, key: Key, previous?: PuzzleState) {
  const parsed = previous && previous.cipherText === cipherText ? previous.parsed : parseCiphertext(cipherText);
  const conflicts = findConflicts(key);
  return { cipherText, key, parsed, conflicts, conflicted: conflictedCiphers(conflicts) };
}

/**
 * Moves to a new text/key, recording the current one for undo.
 * Returns no change when nothing changed.
 */
function commit(state: PuzzleState, cipherText: string, key: Key): Partial<PuzzleState> {
  if (cipherText === state.cipherText && key === state.key) return {};
  const textChanged = cipherText !== state.cipherText;
  return {
    ...derive(cipherText, key, state),
    history: record(state.history, { cipherText: state.cipherText, key: state.key }),
    ...(textChanged ? { focusedIndex: null, focusedKeyCipher: null } : {}),
  };
}

/** Restores a snapshot from undo/redo. */
function restore(state: PuzzleState, snapshot: Snapshot, history: History<Snapshot>): Partial<PuzzleState> {
  return {
    ...derive(snapshot.cipherText, snapshot.key, state),
    history,
    ...(snapshot.cipherText !== state.cipherText ? { focusedIndex: null, focusedKeyCipher: null } : {}),
  };
}

/** The part of the state saved in the browser. */
interface Saved {
  cipherText: string;
  key: Key;
  alphabet: readonly string[];
}

/** Reads saved state defensively: anything malformed is ignored. */
function readSaved(value: unknown): Partial<Saved> {
  if (typeof value !== 'object' || value === null) return {};
  const v = value as Record<string, unknown>;
  const saved: Partial<Saved> = {};
  if (typeof v.cipherText === 'string') saved.cipherText = v.cipherText;
  if (typeof v.key === 'object' && v.key !== null && !Array.isArray(v.key)) {
    saved.key = Object.fromEntries(
      Object.entries(v.key as Record<string, unknown>).filter(
        (e): e is [string, string] => typeof e[1] === 'string' && e[1].length > 0,
      ),
    );
  }
  if (Array.isArray(v.alphabet) && v.alphabet.every((l) => typeof l === 'string')) {
    saved.alphabet = v.alphabet as string[];
  }
  return saved;
}

export const usePuzzle = create<PuzzleState>()(
  persist(
    (set) => ({
      ...derive('', EMPTY_KEY),
      alphabet: DEFAULT_ALPHABET,
      focusedIndex: null,
      focusedKeyCipher: null,
      history: EMPTY_HISTORY,

      loadCipherText: (text) =>
        set((state) => {
          if (text === state.cipherText) return {};
          const parsed = parseCiphertext(text);
          return commit(state, text, keepGuessesFor(state.key, parsed.cipherLetters));
        }),
      setGuess: (cipher, plain) =>
        set((state) => {
          const key = setGuess(state.key, cipher, plain);
          const guessed = key[cipher];
          return {
            ...commit(state, state.cipherText, key),
            ...(guessed ? { alphabet: addLetters(state.alphabet, guessed) } : {}),
          };
        }),
      clearGuess: (cipher) => set((state) => commit(state, state.cipherText, clearGuess(state.key, cipher))),
      setGuesses: (guesses) =>
        set((state) => {
          let key = state.key;
          let alphabet = state.alphabet;
          for (const [cipher, plain] of Object.entries(guesses)) {
            key = setGuess(key, cipher, plain);
            if (key[cipher]) alphabet = addLetters(alphabet, key[cipher]);
          }
          return { ...commit(state, state.cipherText, key), alphabet };
        }),
      loadPuzzle: ({ cipherText, key = EMPTY_KEY, alphabet }) =>
        set((state) => {
          // Letters are only ever added (undo doesn't cover the alphabet, so never take any away).
          let nextAlphabet = addLetters(state.alphabet, (alphabet ?? []).join(''));
          for (const plain of Object.values(key)) nextAlphabet = addLetters(nextAlphabet, plain);
          // Only guesses for letters in the text (a mismatched file could carry others).
          const changes = commit(state, cipherText, keepGuessesFor(key, parseCiphertext(cipherText).cipherLetters));
          // commit skips an identical text and key; still apply the alphabet.
          return { ...changes, alphabet: nextAlphabet };
        }),
      applyKey: (key) =>
        set((state) => {
          let alphabet = state.alphabet;
          for (const plain of Object.values(key)) alphabet = addLetters(alphabet, plain);
          const next = keepGuessesFor(key, state.parsed.cipherLetters);
          const same =
            Object.keys(next).length === Object.keys(state.key).length &&
            Object.entries(next).every(([c, p]) => state.key[c] === p);
          return { ...(same ? {} : commit(state, state.cipherText, next)), alphabet };
        }),
      resetKey: () =>
        set((state) => (Object.keys(state.key).length === 0 ? {} : commit(state, state.cipherText, EMPTY_KEY))),
      restartPuzzle: () =>
        set((state) => ({
          ...derive(state.cipherText, EMPTY_KEY, state),
          history: { past: state.history.past.filter((s) => s.cipherText !== state.cipherText), future: [] },
        })),
      undo: () =>
        set((state) => {
          const step = undo(state.history, { cipherText: state.cipherText, key: state.key });
          return step ? restore(state, step.state, step.history) : {};
        }),
      redo: () =>
        set((state) => {
          const step = redo(state.history, { cipherText: state.cipherText, key: state.key });
          return step ? restore(state, step.state, step.history) : {};
        }),
      setFocusedIndex: (index) => set({ focusedIndex: index }),
      setFocusedKeyCipher: (cipher) => set({ focusedKeyCipher: cipher }),
      addToAlphabet: (letters) => set((state) => ({ alphabet: addLetters(state.alphabet, letters) })),
      removeFromAlphabet: (letter) => set((state) => ({ alphabet: removeLetter(state.alphabet, letter) })),
      resetAlphabet: () => set({ alphabet: DEFAULT_ALPHABET }),
    }),
    {
      // All GitHub Pages sites under one account share an origin, so namespace the key.
      name: 'substitution-cypher-tools:puzzle',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state): Saved => ({ cipherText: state.cipherText, key: state.key, alphabet: state.alphabet }),
      merge: (persisted, current) => {
        const saved = readSaved(persisted);
        const cipherText = saved.cipherText ?? current.cipherText;
        const parsed = parseCiphertext(cipherText);
        const key = keepGuessesFor(saved.key ?? current.key, parsed.cipherLetters);
        return {
          ...current,
          ...derive(cipherText, key),
          alphabet: saved.alphabet ?? current.alphabet,
        };
      },
    },
  ),
);

/** The cipher letter of the focused puzzle box or Key entry, or null. */
export function selectFocusedCipher(state: PuzzleState): string | null {
  if (state.focusedIndex !== null) return state.parsed.letterCiphers[state.focusedIndex] ?? null;
  return state.focusedKeyCipher;
}
