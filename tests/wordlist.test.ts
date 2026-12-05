import { describe, expect, it } from 'vitest';
import { parseManifest, parseWordList, wordListLetters } from '../src/core/wordlist.ts';

describe('parseWordList', () => {
  it('parses word/count lines', () => {
    expect(parseWordList('the 100\nof 50\n')).toEqual({ words: ['the', 'of'], counts: [100, 50] });
  });

  it('skips blank and malformed lines', () => {
    expect(parseWordList('\nthe 100\nbad\nx y z\nnan abc\n  of   50  \n').words).toEqual(['the', 'of']);
  });

  it('sorts by count, highest first', () => {
    expect(parseWordList('a 1\nb 3\nc 2').words).toEqual(['b', 'c', 'a']);
  });

  it("keeps apostrophes, hyphens and letters like þ", () => {
    expect(parseWordList("don't 5\nwell-known 4\nþe 3").words).toEqual(["don't", 'well-known', 'þe']);
  });
});

describe('wordListLetters', () => {
  it('lists distinct uppercased letters, without punctuation', () => {
    expect(wordListLetters(["don't", 'þe', 'well-known'])).toEqual(['D', 'E', 'K', 'L', 'N', 'O', 'T', 'W', 'Þ']);
  });
});

describe('parseManifest', () => {
  const entry = { id: 'en', name: 'English', file: 'en.txt', version: 'abc', words: 1, bytes: 2 };

  it('accepts a valid manifest', () => {
    expect(parseManifest({ dictionaries: [entry] }).dictionaries).toHaveLength(1);
  });

  it('rejects a malformed one', () => {
    expect(() => parseManifest({})).toThrow();
    expect(() => parseManifest({ dictionaries: [{ id: 'x' }] })).toThrow();
  });
});
