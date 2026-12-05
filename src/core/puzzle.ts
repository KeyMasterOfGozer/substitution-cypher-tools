/**
 * Puzzle-level tools: reading out the plaintext, saving and loading puzzle
 * files, keys built from a keyword, and encrypting text to make practice
 * puzzles. Pure functions only.
 */
import { isLetter, normalizeLetter, toSymbols, type ParsedCiphertext } from './cipher.ts';
import type { Key } from './key.ts';

// ---- Plaintext ---------------------------------------------------------------

/** The text with every guessed letter filled in and `unknown` for the rest. */
export function plaintextOf(parsed: ParsedCiphertext, key: Key, unknown = '_'): string {
  return parsed.lines
    .map((line) =>
      line.words
        .map((word) => word.cells.map((c) => (c.kind === 'letter' ? (key[c.cipher] ?? unknown) : c.char)).join(''))
        .join(' '),
    )
    .join('\n');
}

// ---- Puzzle files --------------------------------------------------------------

export const PUZZLE_FORMAT = 'substitution-cypher-tools/puzzle';

export interface PuzzleData {
  cipherText: string;
  key: Key;
  alphabet: readonly string[];
}

/** A puzzle as a JSON file's text. */
export function toPuzzleFile(puzzle: PuzzleData, savedAt = new Date()): string {
  const file = {
    format: PUZZLE_FORMAT,
    version: 1,
    savedAt: savedAt.toISOString(),
    cipherText: puzzle.cipherText,
    key: puzzle.key,
    alphabet: puzzle.alphabet,
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** Reads a puzzle file; throws an Error with a readable message if it isn't one. */
export function parsePuzzleFile(text: string): PuzzleData {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('That file isn’t a puzzle file (it isn’t JSON).');
  }
  const v = value as Record<string, unknown> | null;
  if (typeof v !== 'object' || v === null || v.format !== PUZZLE_FORMAT) {
    throw new Error('That file isn’t a puzzle saved by this site.');
  }
  if (typeof v.cipherText !== 'string') throw new Error('The puzzle file has no ciphertext.');
  const key: Record<string, string> = {};
  if (typeof v.key === 'object' && v.key !== null && !Array.isArray(v.key)) {
    for (const [cipher, plain] of Object.entries(v.key)) {
      if (isLetter(cipher) && typeof plain === 'string' && isLetter(plain)) {
        key[normalizeLetter(cipher)] = normalizeLetter(plain);
      }
    }
  }
  const alphabet = Array.isArray(v.alphabet)
    ? [...new Set(v.alphabet.filter((l): l is string => typeof l === 'string' && isLetter(l)).map(normalizeLetter))]
    : [];
  return { cipherText: v.cipherText, key, alphabet };
}

// ---- Keyword keys -------------------------------------------------------------

/** The keyword's letters (repeats dropped), then the rest of the alphabet in order. */
export function keyedAlphabet(keyword: string, alphabet: readonly string[]): string[] {
  const result: string[] = [];
  for (const symbol of toSymbols(keyword)) {
    if (!isLetter(symbol)) continue;
    const letter = normalizeLetter(symbol);
    if (alphabet.includes(letter) && !result.includes(letter)) result.push(letter);
  }
  for (const letter of alphabet) if (!result.includes(letter)) result.push(letter);
  return result;
}

/**
 * Where the keyword goes:
 * - 'cipher': the cipher alphabet is the keyed one (plain A is written as the
 *   keyword's first letter) — the usual keyword cipher.
 * - 'plain': the plain alphabet is the keyed one (cipher A stands for the
 *   keyword's first letter).
 */
export type KeywordMode = 'cipher' | 'plain';

/** The full key (cipher letter → plain letter) a keyword gives. */
export function keyFromKeyword(keyword: string, alphabet: readonly string[], mode: KeywordMode): Key {
  const keyed = keyedAlphabet(keyword, alphabet);
  const key: Record<string, string> = {};
  alphabet.forEach((plain, i) => {
    if (mode === 'cipher') key[keyed[i]!] = plain;
    else key[plain] = keyed[i]!;
  });
  return key;
}

// ---- Practice puzzles ---------------------------------------------------------

const LATIN = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
/** Extra cipher letters for plaintexts that use more than 26 letters. */
const GREEK = [...'ΓΔΘΛΞΠΣΦΨΩ'];

/** Distinct letters of a text, uppercased, in order of first appearance. */
export function lettersOf(text: string): string[] {
  const seen = new Set<string>();
  for (const symbol of toSymbols(text)) if (isLetter(symbol)) seen.add(normalizeLetter(symbol));
  return [...seen];
}

/** Plain letter → cipher letter, for encrypting. */
export type Encryption = Readonly<Record<string, string>>;

/**
 * A random encryption for the given plaintext letters, using A–Z (and a few
 * Greek capitals if more than 26 letters are needed). With `noSelf`, no
 * letter is written as itself.
 */
export function randomEncryption(plainLetters: readonly string[], noSelf = true, random = Math.random): Encryption {
  const pool = [...LATIN, ...GREEK].slice(0, Math.max(26, plainLetters.length));
  for (let attempt = 0; ; attempt++) {
    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    const encryption: Record<string, string> = {};
    plainLetters.forEach((plain, i) => (encryption[plain] = shuffled[i]!));
    const ok = !noSelf || plainLetters.every((p) => encryption[p] !== p);
    if (ok || attempt >= 200) return encryption;
  }
}

/** The encryption that a key (cipher → plain) undoes. */
export function invertKey(key: Key): Encryption {
  return Object.fromEntries(Object.entries(key).map(([cipher, plain]) => [plain, cipher]));
}

/** Replaces every letter using the encryption (uppercased); other characters are kept. */
export function encrypt(text: string, encryption: Encryption): string {
  return toSymbols(text)
    .map((symbol) => (isLetter(symbol) ? (encryption[normalizeLetter(symbol)] ?? normalizeLetter(symbol)) : symbol))
    .join('');
}
