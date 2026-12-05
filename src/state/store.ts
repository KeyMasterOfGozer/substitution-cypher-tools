import { create } from 'zustand';
import { parseCiphertext, type ParsedCiphertext } from '../core/cipher.ts';
import { EMPTY_KEY, clearGuess, setGuess, type Key } from '../core/key.ts';

interface PuzzleState {
  /** The ciphertext the workspace was built from. */
  cipherText: string;
  parsed: ParsedCiphertext;
  /** Guessed plaintext letter for each ciphertext letter. */
  key: Key;

  /**
   * Builds the workspace from a ciphertext. A different text starts with an
   * empty key; rebuilding the same text keeps the guesses.
   */
  loadCipherText: (text: string) => void;
  setGuess: (cipher: string, plain: string) => void;
  clearGuess: (cipher: string) => void;
}

export const usePuzzle = create<PuzzleState>()((set) => ({
  cipherText: '',
  parsed: parseCiphertext(''),
  key: EMPTY_KEY,

  loadCipherText: (text) =>
    set((state) =>
      text === state.cipherText ? state : { cipherText: text, parsed: parseCiphertext(text), key: EMPTY_KEY },
    ),
  setGuess: (cipher, plain) => set((state) => ({ key: setGuess(state.key, cipher, plain) })),
  clearGuess: (cipher) => set((state) => ({ key: clearGuess(state.key, cipher) })),
}));
