import { describe, expect, it } from 'vitest';
import { parseCiphertext } from '../src/core/cipher.ts';
import {
  cipherLetterFrequencies,
  cipherPairAnalysis,
  dictionaryFrequencies,
  formatShare,
} from '../src/core/frequency.ts';
import { parseWordList } from '../src/core/wordlist.ts';

describe('cipherLetterFrequencies', () => {
  it('counts letters, most frequent first, ties alphabetical', () => {
    const shares = cipherLetterFrequencies(parseCiphertext('ABBA CBD'));
    expect(shares.map((s) => [s.item, s.count])).toEqual([
      ['B', 3],
      ['A', 2],
      ['C', 1],
      ['D', 1],
    ]);
    expect(shares[0]!.share).toBeCloseTo(3 / 7);
  });
});

describe('cipherPairAnalysis', () => {
  it('counts pairs inside words only, broken by punctuation', () => {
    const analysis = cipherPairAnalysis(parseCiphertext("XYY XY'Z Q"));
    expect(analysis.total).toBe(3); // XY, YY, XY (Y'Z is broken)
    expect(analysis.pairs.map((p) => [p.item, p.count])).toEqual([
      ['XY', 2],
      ['YY', 1],
    ]);
    expect(analysis.doubles.map((p) => p.item)).toEqual(['YY']);
  });
});

describe('dictionaryFrequencies', () => {
  it('weights letters and pairs by word count', () => {
    const freq = dictionaryFrequencies(parseWordList("the 3\nsee 1\nit's 1"));
    // letters: t 3+1, h 3, e 3+2, s 1+1, i 1
    expect(freq.letters.map((l) => [l.item, l.count])).toEqual([
      ['E', 5],
      ['T', 4],
      ['H', 3],
      ['S', 2],
      ['I', 1],
    ]);
    expect(freq.pairs.pairs.map((p) => [p.item, p.count])).toEqual([
      ['HE', 3],
      ['TH', 3],
      ['EE', 1],
      ['IT', 1],
      ['SE', 1],
    ]);
    expect(freq.pairs.doubles.map((p) => p.item)).toEqual(['EE']);
  });

  it('handles letters such as þ', () => {
    expect(dictionaryFrequencies(parseWordList('þe 2')).letters.map((l) => l.item)).toEqual(['E', 'Þ']);
  });
});

describe('formatShare', () => {
  it('rounds sensibly', () => {
    expect(formatShare(0.127)).toBe('13%');
    expect(formatShare(0.042)).toBe('4.2%');
    expect(formatShare(0.04)).toBe('4%');
    expect(formatShare(0.0004)).toBe('<0.1%');
    expect(formatShare(0)).toBe('0%');
  });
});
