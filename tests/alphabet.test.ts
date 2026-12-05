import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ALPHABET,
  addLetters,
  extraLetters,
  letterCounts,
  removeLetter,
  unusedLetters,
} from '../src/core/alphabet.ts';
import { parseCiphertext } from '../src/core/cipher.ts';

describe('alphabet', () => {
  it('defaults to A–Z', () => {
    expect(DEFAULT_ALPHABET.join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  });

  it('adds new letters uppercased, skipping duplicates and non-letters', () => {
    expect(extraLetters(addLetters(DEFAULT_ALPHABET, 'þ, ŋ a Þ 7'))).toEqual(['Þ', 'Ŋ']);
  });

  it('returns the same array when nothing is added', () => {
    expect(addLetters(DEFAULT_ALPHABET, 'abc')).toBe(DEFAULT_ALPHABET);
  });

  it('removes a letter', () => {
    const withThorn = addLetters(DEFAULT_ALPHABET, 'Þ');
    expect(removeLetter(withThorn, 'Þ')).toEqual([...DEFAULT_ALPHABET]);
  });

  it('lists unused letters', () => {
    expect(unusedLetters(['A', 'B', 'C', 'Þ'], { X: 'A', Y: 'Þ' })).toEqual(['B', 'C']);
  });

  it('counts how often each cipher letter appears', () => {
    expect([...letterCounts(parseCiphertext('ABA, CA'))]).toEqual([
      ['A', 3],
      ['B', 1],
      ['C', 1],
    ]);
  });
});
