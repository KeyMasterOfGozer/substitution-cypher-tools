import { describe, expect, it } from 'vitest';
import { parseCiphertext, type Cell } from '../src/core/cipher.ts';
import { buildPatternIndex, matchWord, patternOf, shapeOfWord } from '../src/core/patterns.ts';

const cellsOf = (text: string): Cell[] => parseCiphertext(text).lines[0]!.words[0]!.cells;
const shape = (text: string) => shapeOfWord(cellsOf(text))!;

describe('patternOf', () => {
  it('numbers letters by first appearance', () => {
    expect(patternOf([...'HELLO'])).toBe('0.1.2.2.3');
    expect(patternOf([...'THAT'])).toBe('0.1.2.0');
  });

  it("keeps inner apostrophes and hyphens", () => {
    expect(patternOf([..."IT'S"])).toBe("0.1.'.2");
    expect(patternOf([...'X-RAY'])).toBe('0.-.1.2.3');
  });

  it('rejects digits, other symbols and words without letters', () => {
    expect(patternOf([...'A1'])).toBeNull();
    expect(patternOf([...'A.B'])).toBeNull();
    expect(patternOf(["'"])).toBeNull();
  });
});

describe('shapeOfWord', () => {
  it('ignores punctuation at the start and end', () => {
    expect(shape('"ZF,"')).toEqual({ id: 'ZF', pattern: '0.1', ciphers: ['Z', 'F'] });
  });

  it('keeps inner apostrophes, normalizing curly ones', () => {
    expect(shape('HJ’L')).toEqual({ id: "HJ'L", pattern: "0.1.'.2", ciphers: ['H', 'J', null, 'L'] });
  });

  it('returns null for numbers and words with symbols inside', () => {
    expect(shapeOfWord(cellsOf('42.'))).toBeNull();
    expect(shapeOfWord(cellsOf('A2B'))).toBeNull();
  });
});

describe('matchWord', () => {
  // Most frequent first, as in a real list.
  const index = buildPatternIndex(['the', 'and', 'that', 'was', 'for', 'are', "it's", 'tee', 'see', 'þe']);

  it('finds all words with the same pattern when nothing is guessed', () => {
    expect(matchWord(index, shape('XYZ'), {}, 10)).toEqual({
      count: 5,
      top: ['THE', 'AND', 'WAS', 'FOR', 'ARE'],
      bestRank: 0,
    });
  });

  it('respects repeated letters', () => {
    expect(matchWord(index, shape('QRSQ'), {}, 10).top).toEqual(['THAT']);
    expect(matchWord(index, shape('XYY'), {}, 10).top).toEqual(['TEE', 'SEE']);
  });

  it('requires guessed letters to match', () => {
    expect(matchWord(index, shape('XYZ'), { X: 'T' }, 10).top).toEqual(['THE']);
  });

  it('excludes plaintext letters already used for other cipher letters', () => {
    // Q is guessed as T elsewhere, so X (unguessed) can't be T.
    expect(matchWord(index, shape('XYZ'), { Q: 'T' }, 10).top).toEqual(['AND', 'WAS', 'FOR', 'ARE']);
  });

  it('finds nothing when two cipher letters in the word share a guess (a conflict)', () => {
    expect(matchWord(index, shape('XYZ'), { X: 'E', Y: 'E' }, 10).count).toBe(0);
  });

  it('matches words with apostrophes', () => {
    expect(matchWord(index, shape("ABC'D"), {}, 10).count).toBe(0);
    expect(matchWord(index, shape("AB'C"), {}, 10).top).toEqual(["IT'S"]);
  });

  it('handles thorn in the dictionary and the key', () => {
    expect(matchWord(index, shape('XY'), { X: 'Þ' }, 10).top).toEqual(['ÞE']);
  });

  it('limits the list but still counts everything', () => {
    expect(matchWord(index, shape('XYZ'), {}, 2)).toEqual({ count: 5, top: ['THE', 'AND'], bestRank: 0 });
  });

  it('reports how common the best match is', () => {
    expect(matchWord(index, shape('XYZ'), { X: 'F' }, 10).bestRank).toBe(4);
    expect(matchWord(index, shape('XYZ'), { X: 'Q' }, 10).bestRank).toBeNull();
    expect(matchWord(index, shape('XYZXYZ'), {}, 10).bestRank).toBeNull();
  });
});
