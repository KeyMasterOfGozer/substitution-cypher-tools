/**
 * Frequency analysis: how often letters, letter pairs and doubled letters
 * occur in the ciphertext and in a dictionary. Pure functions only.
 */
import { isLetter, normalizeLetter, toSymbols, type ParsedCiphertext } from './cipher.ts';
import type { WordList } from './wordlist.ts';

export interface Share {
  /** A letter or a pair of letters. */
  item: string;
  count: number;
  /** Fraction of the total, 0–1. */
  share: number;
}

/** Biggest first; ties in alphabetical order. */
function ranked(counts: Map<string, number>, total: number, limit = Infinity): Share[] {
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en'))
    .slice(0, limit)
    .map(([item, count]) => ({ item, count, share: total > 0 ? count / total : 0 }));
}

/** Each cipher letter with its count, most frequent first. */
export function cipherLetterFrequencies(parsed: ParsedCiphertext): Share[] {
  const counts = new Map<string, number>();
  for (const cipher of parsed.letterCiphers) counts.set(cipher, (counts.get(cipher) ?? 0) + 1);
  return ranked(counts, parsed.letterCount);
}

/** Letters standing next to each other inside a word (punctuation breaks a pair). */
function cipherPairs(parsed: ParsedCiphertext): string[] {
  const pairs: string[] = [];
  for (const line of parsed.lines) {
    for (const word of line.words) {
      let previous: string | null = null;
      for (const cell of word.cells) {
        const current = cell.kind === 'letter' ? cell.cipher : null;
        if (previous !== null && current !== null) pairs.push(previous + current);
        previous = current;
      }
    }
  }
  return pairs;
}

export interface PairAnalysis {
  /** The most common letter pairs. */
  pairs: Share[];
  /** Pairs of the same letter (LL, EE, ...), most common first. */
  doubles: Share[];
  /** All pairs counted. */
  total: number;
}

function analysePairs(pairs: Map<string, number>, total: number, limit: number): PairAnalysis {
  const doubles = new Map([...pairs].filter(([pair]) => {
    const [a, b] = toSymbols(pair);
    return a === b;
  }));
  return { pairs: ranked(pairs, total, limit), doubles: ranked(doubles, total, limit), total };
}

/** Letter pairs and doubled letters in the ciphertext. */
export function cipherPairAnalysis(parsed: ParsedCiphertext, limit = 20): PairAnalysis {
  const all = cipherPairs(parsed);
  const counts = new Map<string, number>();
  for (const pair of all) counts.set(pair, (counts.get(pair) ?? 0) + 1);
  return analysePairs(counts, all.length, limit);
}

export interface DictionaryFrequencies {
  /** Every letter, most frequent first. */
  letters: Share[];
  pairs: PairAnalysis;
}

/**
 * Letter and pair frequencies of a dictionary as they'd appear in running
 * text: each word counts as often as it's used (its count in the list).
 * Letters are uppercased; apostrophes and hyphens are skipped and break pairs.
 */
export function dictionaryFrequencies(list: WordList, pairLimit = 30): DictionaryFrequencies {
  // Hundreds of thousands of words: work with small numeric ids instead of
  // strings, and classify each distinct symbol only once.
  const letterOf: string[] = []; // id → uppercased letter
  const idOf = new Map<string, number>(); // symbol → id, or -1 for non-letters
  const letterCounts: number[] = [];
  const pairCounts = new Map<number, number>(); // a * PAIR + b → count
  const PAIR = 1 << 16;
  let letterTotal = 0;
  let pairTotal = 0;

  const classify = (symbol: string): number => {
    let id = idOf.get(symbol);
    if (id !== undefined) return id;
    if (isLetter(symbol)) {
      const letter = normalizeLetter(symbol);
      id = letterOf.indexOf(letter);
      if (id === -1) {
        id = letterOf.length;
        letterOf.push(letter);
        letterCounts.push(0);
      }
    } else {
      id = -1;
    }
    idOf.set(symbol, id);
    return id;
  };

  for (let i = 0; i < list.words.length; i++) {
    const weight = list.counts[i]!;
    let previous = -1;
    for (const symbol of list.words[i]!) {
      const id = classify(symbol);
      if (id !== -1) {
        letterCounts[id]! += weight;
        letterTotal += weight;
        if (previous !== -1) {
          const pair = previous * PAIR + id;
          pairCounts.set(pair, (pairCounts.get(pair) ?? 0) + weight);
          pairTotal += weight;
        }
      }
      previous = id;
    }
  }

  const letters = new Map(letterOf.map((letter, id) => [letter, letterCounts[id]!]));
  const pairs = new Map<string, number>();
  for (const [pair, count] of pairCounts) {
    pairs.set(letterOf[Math.floor(pair / PAIR)]! + letterOf[pair % PAIR]!, count);
  }
  return { letters: ranked(letters, letterTotal), pairs: analysePairs(pairs, pairTotal, pairLimit) };
}

/** "12%", "0.4%", "<0.1%" */
export function formatShare(share: number): string {
  const pct = share * 100;
  if (pct === 0) return '0%';
  if (pct < 0.1) return '<0.1%';
  return pct < 10 ? `${pct.toFixed(1).replace(/\.0$/, '')}%` : `${Math.round(pct)}%`;
}
