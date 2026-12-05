import { create } from 'zustand';
import { parseCiphertext, type ParsedCiphertext } from '../core/cipher.ts';
import {
  EMPTY_KEY,
  clearGuess,
  conflictedCiphers,
  findConflicts,
  setGuess,
  type Conflict,
  type Key,
} from '../core/key.ts';

interface PuzzleState {
  /** The ciphertext the workspace was built from. */
  cipherText: string;
  parsed: ParsedCiphertext;
  /** Guessed plaintext letter for each ciphertext letter. */
  key: Key;
  /** Plaintext letters guessed for more than one cipher letter (derived from `key`). */
  conflicts: Conflict[];
  /** Cipher letters involved in any conflict (derived from `key`). */
  conflicted: ReadonlySet<string>;
  /** Cipher letter of the focused solution box, for highlighting; null when none is focused. */
  focusedCipher: string | null;

  /**
   * Builds the workspace from a ciphertext. A different text starts with an
   * empty key; rebuilding the same text keeps the guesses.
   */
  loadCipherText: (text: string) => void;
  setGuess: (cipher: string, plain: string) => void;
  clearGuess: (cipher: string) => void;
  setFocusedCipher: (cipher: string | null) => void;
}

/** State that changes together with the key. Returns nothing new if the key didn't change. */
function withKey(state: PuzzleState, key: Key): Partial<PuzzleState> {
  if (key === state.key) return {};
  const conflicts = findConflicts(key);
  return { key, conflicts, conflicted: conflictedCiphers(conflicts) };
}

export const usePuzzle = create<PuzzleState>()((set) => ({
  cipherText: '',
  parsed: parseCiphertext(''),
  key: EMPTY_KEY,
  conflicts: [],
  conflicted: new Set(),
  focusedCipher: null,

  loadCipherText: (text) =>
    set((state) =>
      text === state.cipherText
        ? {}
        : { cipherText: text, parsed: parseCiphertext(text), ...withKey(state, EMPTY_KEY) },
    ),
  setGuess: (cipher, plain) => set((state) => withKey(state, setGuess(state.key, cipher, plain))),
  clearGuess: (cipher) => set((state) => withKey(state, clearGuess(state.key, cipher))),
  setFocusedCipher: (cipher) => set({ focusedCipher: cipher }),
}));
