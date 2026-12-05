/**
 * Word-frequency lists ("dictionaries"). Pure functions only.
 */
import { isLetter, normalizeLetter, toSymbols } from './cipher.ts';

/** One entry of public/dictionaries/manifest.json. */
export interface DictionaryInfo {
  id: string;
  name: string;
  language: string;
  file: string;
  words: number;
  bytes: number;
  /** Changes whenever the file's contents change; used to invalidate caches. */
  version: string;
  minCount: number;
  letters: string;
  punctuation: string;
  source: { name: string; url: string; file: string; license: string };
}

export interface Manifest {
  dictionaries: DictionaryInfo[];
}

/** A loaded word list, most frequent word first. */
export interface WordList {
  words: string[];
  counts: number[];
}

/**
 * Parses "word count" lines. Blank or malformed lines are skipped, and the
 * result is sorted by count, highest first (ties keep file order).
 */
export function parseWordList(text: string): WordList {
  const entries: { word: string; count: number }[] = [];
  for (const line of text.split('\n')) {
    const parts = line.trim().split(/\s+/);
    if (parts.length !== 2) continue;
    const [word, rawCount] = parts as [string, string];
    const count = Number(rawCount);
    if (!Number.isInteger(count) || count < 0) continue;
    entries.push({ word, count });
  }
  entries.sort((a, b) => b.count - a.count);
  return { words: entries.map((e) => e.word), counts: entries.map((e) => e.count) };
}

/** The distinct letters the words use, uppercased and sorted (punctuation excluded). */
export function wordListLetters(words: readonly string[]): string[] {
  const letters = new Set<string>();
  for (const word of words) {
    for (const symbol of toSymbols(word)) if (isLetter(symbol)) letters.add(normalizeLetter(symbol));
  }
  return [...letters].sort((a, b) => a.localeCompare(b, 'en'));
}

/** Validates a fetched manifest; throws with a readable message if it's malformed. */
export function parseManifest(value: unknown): Manifest {
  const list = (value as { dictionaries?: unknown } | null)?.dictionaries;
  if (!Array.isArray(list)) throw new Error('Dictionary manifest has no "dictionaries" list');
  for (const d of list) {
    const ok =
      typeof d === 'object' &&
      d !== null &&
      typeof d.id === 'string' &&
      typeof d.name === 'string' &&
      typeof d.file === 'string' &&
      typeof d.version === 'string' &&
      typeof d.words === 'number' &&
      typeof d.bytes === 'number';
    if (!ok) throw new Error('Dictionary manifest has a malformed entry');
  }
  return value as Manifest;
}

/** Writes a list back out as "word count" lines (readable by parseWordList). */
export function serializeWordList(list: WordList): string {
  let text = '';
  for (let i = 0; i < list.words.length; i++) text += `${list.words[i]} ${list.counts[i]}\n`;
  return text;
}
