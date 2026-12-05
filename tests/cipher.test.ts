import { describe, expect, it } from 'vitest';
import { isLetter, normalizeLetter, toSymbols } from '../src/core/cipher.ts';

describe('toSymbols', () => {
  it('splits plain text into characters', () => {
    expect(toSymbols('AB C')).toEqual(['A', 'B', ' ', 'C']);
  });

  it('keeps thorn and eng as single symbols', () => {
    expect(toSymbols('ÞIŊ')).toEqual(['Þ', 'I', 'Ŋ']);
  });

  it('keeps characters outside the BMP as single symbols', () => {
    expect(toSymbols('A𝔄B')).toEqual(['A', '𝔄', 'B']);
  });
});

describe('isLetter', () => {
  it('accepts letters from any script', () => {
    for (const ch of ['A', 'z', 'Þ', 'ŋ', 'Ж']) expect(isLetter(ch)).toBe(true);
  });

  it('rejects spaces, digits and punctuation', () => {
    for (const ch of [' ', '7', ',', '.', "'", '-']) expect(isLetter(ch)).toBe(false);
  });
});

describe('normalizeLetter', () => {
  it('uppercases ASCII, thorn and eng', () => {
    expect(normalizeLetter('a')).toBe('A');
    expect(normalizeLetter('þ')).toBe('Þ');
    expect(normalizeLetter('ŋ')).toBe('Ŋ');
  });
});
