/**
 * Letter patterns and word matching.
 *
 * A substitution keeps letter repeats, so a cipher word can only stand for a
 * dictionary word with the same *pattern*: the order in which new letters
 * appear (HELLO → 0.1.2.2.3). Apostrophes and hyphens inside a word stay
 * as themselves (IT'S → 0.1.'.2).
 */
import { isLetter, normalizeLetter, toSymbols, type Cell } from './cipher.ts';
import type { Key } from './key.ts';

/** Punctuation that can appear inside a word; anything else makes a word unmatchable. */
const INNER_PUNCTUATION = new Set(["'", '-']);

/** Treats typographic apostrophes as plain ones. */
function normalizePunctuation(symbol: string): string {
  return symbol === '’' || symbol === 'ʼ' ? "'" : symbol;
}

/**
 * The pattern of a word given as symbols (letters already uppercased).
 * Returns null if the word has no letters or contains something other than
 * letters and inner apostrophes/hyphens.
 */
export function patternOf(symbols: readonly string[]): string | null {
  const ids = new Map<string, number>();
  const parts: string[] = [];
  let hasLetter = false;
  for (const symbol of symbols) {
    if (isLetter(symbol)) {
      hasLetter = true;
      let id = ids.get(symbol);
      if (id === undefined) {
        id = ids.size;
        ids.set(symbol, id);
      }
      parts.push(String(id));
    } else if (INNER_PUNCTUATION.has(symbol)) {
      parts.push(symbol);
    } else {
      return null;
    }
  }
  return hasLetter ? parts.join('.') : null;
}

/** A cipher word ready for matching. */
export interface WordShape {
  /** The cipher word as text (uppercase, inner punctuation normalized); equal words share results. */
  id: string;
  pattern: string;
  /** For each position: the cipher letter, or null for an apostrophe/hyphen. */
  ciphers: (string | null)[];
}

/**
 * Turns a workspace word into a shape for matching. Punctuation at the start
 * or end (quotes, commas, full stops) is ignored. Returns null for words that
 * can't be matched (no letters, or digits/other symbols inside).
 */
export function shapeOfWord(cells: readonly Cell[]): WordShape | null {
  let start = 0;
  let end = cells.length;
  while (start < end && cells[start]!.kind !== 'letter') start++;
  while (end > start && cells[end - 1]!.kind !== 'letter') end--;
  if (start === end) return null;

  const symbols: string[] = [];
  const ciphers: (string | null)[] = [];
  for (const cell of cells.slice(start, end)) {
    if (cell.kind === 'letter') {
      symbols.push(cell.cipher);
      ciphers.push(cell.cipher);
    } else {
      const p = normalizePunctuation(cell.char);
      symbols.push(p);
      ciphers.push(null);
    }
  }
  const pattern = patternOf(symbols);
  return pattern === null ? null : { id: symbols.join(''), pattern, ciphers };
}

/** Prepares a dictionary word: uppercased, typographic apostrophes normalized. */
export function dictionarySymbols(word: string): string[] {
  return toSymbols(word).map((s) => (isLetter(s) ? normalizeLetter(s) : normalizePunctuation(s)));
}

/** Dictionary words grouped by pattern. Word indexes keep the list's order (most frequent first). */
export interface PatternIndex {
  /** Uppercased words, same order as the source list. */
  words: string[];
  groups: Map<string, number[]>;
}

export function buildPatternIndex(words: readonly string[]): PatternIndex {
  const upper: string[] = new Array(words.length);
  const groups = new Map<string, number[]>();
  for (let i = 0; i < words.length; i++) {
    const symbols = dictionarySymbols(words[i]!);
    upper[i] = symbols.join('');
    const pattern = patternOf(symbols);
    if (pattern === null) continue;
    const group = groups.get(pattern);
    if (group) group.push(i);
    else groups.set(pattern, [i]);
  }
  return { words: upper, groups };
}

export interface MatchResult {
  /** How many dictionary words fit. */
  count: number;
  /** The most frequent fitting words, up to the requested limit. */
  top: string[];
  /** Position in the dictionary of the most frequent fitting word (0 = most common), or null if none fits. */
  bestRank: number | null;
}

/**
 * Finds the dictionary words a cipher word can still be, given the key:
 * guessed letters must match, and an unguessed letter can't be a plaintext
 * letter already used for a different cipher letter.
 */
export function matchWord(index: PatternIndex, shape: WordShape, key: Key, limit: number): MatchResult {
  const group = index.groups.get(shape.pattern);
  if (!group) return { count: 0, top: [], bestRank: null };

  // One check per distinct cipher letter (the pattern already guarantees repeats agree).
  const checks: { pos: number; guess: string | undefined }[] = [];
  const seen = new Set<string>();
  shape.ciphers.forEach((cipher, pos) => {
    if (cipher === null || seen.has(cipher)) return;
    seen.add(cipher);
    checks.push({ pos, guess: key[cipher] });
  });
  const used = new Set(Object.values(key));
  const length = shape.ciphers.length;

  let count = 0;
  let bestRank: number | null = null;
  const top: string[] = [];
  for (const i of group) {
    const word = index.words[i]!;
    // Most words are one UTF-16 unit per letter; split the rare others properly.
    const letters: ArrayLike<string> = word.length === length ? word : toSymbols(word);
    let fits = true;
    for (const { pos, guess } of checks) {
      const letter = letters[pos]!;
      if (guess !== undefined ? letter !== guess : used.has(letter)) {
        fits = false;
        break;
      }
    }
    if (fits) {
      count++;
      bestRank ??= i;
      if (top.length < limit) top.push(word);
    }
  }
  return { count, top, bestRank };
}
