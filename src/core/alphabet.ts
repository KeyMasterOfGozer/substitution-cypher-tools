/**
 * The plaintext alphabet: the letters guesses are made from. A–Z by
 * default; extra letters such as Þ or Ŋ can be added.
 */
import { isLetter, normalizeLetter, toSymbols, type ParsedCiphertext } from './cipher.ts';
import type { Key } from './key.ts';

export const DEFAULT_ALPHABET: readonly string[] = Object.freeze(
  Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)),
);

/** Adds every letter in `text` (uppercased, ignoring non-letters and duplicates) to the end. */
export function addLetters(alphabet: readonly string[], text: string): readonly string[] {
  const next = [...alphabet];
  for (const symbol of toSymbols(text)) {
    if (!isLetter(symbol)) continue;
    const letter = normalizeLetter(symbol);
    if (!next.includes(letter)) next.push(letter);
  }
  return next.length === alphabet.length ? alphabet : next;
}

/** Removes one letter from the alphabet. */
export function removeLetter(alphabet: readonly string[], letter: string): readonly string[] {
  return alphabet.includes(letter) ? alphabet.filter((l) => l !== letter) : alphabet;
}

/** Letters added beyond A–Z, in the order they were added. */
export function extraLetters(alphabet: readonly string[]): string[] {
  return alphabet.filter((l) => !DEFAULT_ALPHABET.includes(l));
}

/** Alphabet letters that no cipher letter is guessed as yet. */
export function unusedLetters(alphabet: readonly string[], key: Key): string[] {
  const used = new Set(Object.values(key));
  return alphabet.filter((l) => !used.has(l));
}

/** How many times each cipher letter appears, keyed by cipher letter. */
export function letterCounts(parsed: ParsedCiphertext): Map<string, number> {
  const counts = new Map<string, number>();
  for (const cipher of parsed.letterCiphers) counts.set(cipher, (counts.get(cipher) ?? 0) + 1);
  return counts;
}
