import { describe, expect, it } from 'vitest';
import { parseCiphertext } from '../src/core/cipher.ts';
import { commonEnough, nextHintCost, scoreGame, wordPoints, type HintLevel, type Hints } from '../src/core/game.ts';
import type { Key } from '../src/core/key.ts';
import { buildPatternIndex, matchWord, shapeOfWord, type WordShape } from '../src/core/patterns.ts';

const shapesOf = (text: string): WordShape[] => {
  const byId = new Map<string, WordShape>();
  for (const line of parseCiphertext(text).lines)
    for (const word of line.words) {
      const shape = shapeOfWord(word.cells);
      if (shape) byId.set(shape.id, shape);
    }
  return [...byId.values()];
};
const shape = (text: string) => shapesOf(text)[0]!;

const index = buildPatternIndex(['the', 'a', 'cat', 'chased', 'birds', 'ox']);

/** Scores `text` where each cipher letter stands for itself, with only `guessed` filled in. */
function score(text: string, guessed: string | Key, hints: Hints = {}) {
  const parsed = parseCiphertext(text);
  const shapes = shapesOf(text);
  const key: Key = typeof guessed === 'string' ? Object.fromEntries([...guessed].map((l) => [l, l])) : guessed;
  const results = Object.fromEntries(shapes.map((s) => [s.id, matchWord(index, s, key, 10)]));
  return scoreGame(parsed, shapes, key, results, hints);
}

describe('wordPoints', () => {
  it('gives longer words more', () => {
    expect(['A', 'AB', 'ABC', 'ABCDE', 'ABCDEFGH'].map((w) => wordPoints(shape(w)))).toEqual([5, 10, 20, 40, 70]);
  });

  it("doesn't count apostrophes", () => {
    expect(wordPoints(shape("AB'C"))).toBe(wordPoints(shape('ABC')));
  });

  it('drops with each hint, always to a whole number', () => {
    expect([0, 1, 2].map((l) => wordPoints(shape('ABCDE'), l as HintLevel))).toEqual([40, 32, 16]);
    for (let n = 1; n <= 20; n++)
      for (const level of [0, 1, 2] as const)
        expect(Number.isInteger(wordPoints(shape('A'.repeat(n)), level))).toBe(true);
  });

  it('says what the next hint costs', () => {
    expect([0, 1, 2].map((l) => nextHintCost(shape('ABCDE'), l as HintLevel))).toEqual([8, 16, 0]);
  });
});

describe('commonEnough', () => {
  it('is strict for short words and lets any long word through', () => {
    expect(commonEnough(1, 0)).toBe(false);
    expect(commonEnough(3, 4_999)).toBe(true);
    expect(commonEnough(3, 5_000)).toBe(false);
    expect(commonEnough(4, 60_000)).toBe(false);
    expect(commonEnough(8, 400_000)).toBe(true);
  });
});

describe('scoreGame', () => {
  it('starts at nothing, out of the full total', () => {
    expect(score('THE CAT', '')).toMatchObject({ score: 0, possible: 40, hintCost: 0, waiting: 0, complete: false });
  });

  it('scores a word once all its letters are guessed', () => {
    expect(score('THE BIRDS', 'TH').score).toBe(0);
    expect(score('THE BIRDS', 'THE')).toMatchObject({ score: 20, complete: false });
  });

  it('takes hints off the word they were used on', () => {
    expect(score('THE BIRDS', 'THE', { THE: 1 })).toMatchObject({ score: 16, hintCost: 4, countHints: 1, listHints: 0 });
    expect(score('THE BIRDS', 'THE', { THE: 2 })).toMatchObject({ score: 8, hintCost: 12, countHints: 1, listHints: 1 });
    // A hint on an unsolved word shows as a cost but takes nothing off the score yet.
    expect(score('THE BIRDS', 'THE', { BIRDS: 1 })).toMatchObject({ score: 20, hintCost: 8 });
  });

  it('counts a repeated word once', () => {
    expect(score('THE CAT THE', 'THE')).toMatchObject({ score: 20, possible: 40 });
  });

  it('gives nothing for a filled-in word that is not in the dictionary', () => {
    expect(score('THE BIRDS', { T: 'C', H: 'H', E: 'E' })).toMatchObject({ score: 0, waiting: 1 });
  });

  it('gives nothing while a letter in the word is in conflict', () => {
    expect(score('THE BIRDS', { T: 'T', H: 'H', E: 'E', B: 'E' })).toMatchObject({ score: 0 });
  });

  it('holds one-letter words until the puzzle is complete', () => {
    expect(score('A CAT CHASED', 'A')).toMatchObject({ score: 0, waiting: 1 });
    expect(score('A CAT CHASED', 'ACTHSED')).toMatchObject({
      score: 75,
      possible: 75,
      waiting: 0,
      complete: true,
      unsure: [],
    });
  });

  it('lets one name through when the puzzle is complete', () => {
    expect(score('THE CAT ZED', 'THECAZD')).toMatchObject({ score: 60, unknown: 1, complete: true, unsure: ['ZED'] });
    // Named as they read now, not by their cipher letters.
    expect(score('THE CAT XYZ', { ...Object.fromEntries([...'THECA'].map((l) => [l, l])), X: 'Z', Y: 'O', Z: 'B' }).unsure).toEqual(['ZOB']);
  });

  it('is not complete when too many words are unknown', () => {
    expect(score('THE ZED QUX', 'THEZDQUX')).toMatchObject({ score: 20, unknown: 2, allGuessed: true, complete: false });
    expect(score('ZED', 'ZED')).toMatchObject({ score: 0, complete: false });
  });

  it('handles an empty puzzle', () => {
    expect(score('', '')).toMatchObject({ score: 0, possible: 0, complete: false });
  });
});
