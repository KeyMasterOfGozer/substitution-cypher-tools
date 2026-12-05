/**
 * The key: which plaintext letter the user has guessed for each ciphertext
 * letter. Pure functions only; every change returns a new key object.
 */
import { isLetter, normalizeLetter, toSymbols } from './cipher.ts';

/** Ciphertext letter → guessed plaintext letter, both uppercased. */
export type Key = Readonly<Record<string, string>>;

export const EMPTY_KEY: Key = Object.freeze({});

/**
 * Sets the guess for a ciphertext letter. A non-letter or an empty guess
 * clears the entry instead.
 */
export function setGuess(key: Key, cipher: string, plain: string): Key {
  if (!isLetter(plain)) return clearGuess(key, cipher);
  const normalized = normalizeLetter(plain);
  if (key[cipher] === normalized) return key;
  return { ...key, [cipher]: normalized };
}

/** Removes the guess for a ciphertext letter. */
export function clearGuess(key: Key, cipher: string): Key {
  if (!(cipher in key)) return key;
  const next = { ...key };
  delete next[cipher];
  return next;
}

/**
 * Works out which letter the user just entered into a solution box.
 *
 * `previous` is what the box showed, `typed` is the box's new raw value
 * (which may still contain the previous letter, depending on where the
 * caret was). Returns the new letter, `''` if the box was emptied, or
 * `null` if nothing usable was entered (e.g. a digit), so the box should
 * keep its old value.
 */
export function readTypedLetter(previous: string, typed: string): string | null {
  const symbols = toSymbols(typed);
  if (symbols.length === 0) return '';

  // Drop one copy of the previous letter so we're left with what was added.
  const prevIndex = previous === '' ? -1 : symbols.findIndex((s) => normalizeLetter(s) === previous);
  const added = prevIndex === -1 ? symbols : symbols.filter((_, i) => i !== prevIndex);

  const letters = added.filter(isLetter);
  if (letters.length === 0) return added.length === 0 ? previous : null;
  return normalizeLetter(letters[letters.length - 1]!);
}

/** A plaintext letter guessed for more than one ciphertext letter. */
export interface Conflict {
  plain: string;
  /** The ciphertext letters sharing it, in alphabetical order. */
  ciphers: string[];
}

/**
 * Lists plaintext letters that more than one ciphertext letter maps to.
 * In a simple substitution that can't be right, so the UI flags them.
 * Sorted by plaintext letter.
 */
export function findConflicts(key: Key): Conflict[] {
  const byPlain = new Map<string, string[]>();
  for (const [cipher, plain] of Object.entries(key)) {
    const list = byPlain.get(plain);
    if (list) list.push(cipher);
    else byPlain.set(plain, [cipher]);
  }
  const compare = (a: string, b: string) => a.localeCompare(b, 'en');
  return [...byPlain]
    .filter(([, ciphers]) => ciphers.length > 1)
    .map(([plain, ciphers]) => ({ plain, ciphers: ciphers.sort(compare) }))
    .sort((a, b) => compare(a.plain, b.plain));
}

/** The set of ciphertext letters involved in any conflict. */
export function conflictedCiphers(conflicts: readonly Conflict[]): ReadonlySet<string> {
  return new Set(conflicts.flatMap((c) => c.ciphers));
}

/** Keeps only the guesses for cipher letters in `cipherLetters` (e.g. after the text is edited). */
export function keepGuessesFor(key: Key, cipherLetters: readonly string[]): Key {
  const keep = new Set(cipherLetters);
  const entries = Object.entries(key).filter(([cipher]) => keep.has(cipher));
  return entries.length === Object.keys(key).length ? key : Object.fromEntries(entries);
}
