import { describe, expect, it } from 'vitest';
import { isLetter, normalizeLetter, parseCiphertext, toSymbols } from '../src/core/cipher.ts';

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

  it('keeps a letter whose uppercase is two letters (ß) as it is', () => {
    expect(normalizeLetter('ß')).toBe('ß');
  });
});

describe('parseCiphertext', () => {
  /** Renders a parsed line back as text: letters as-is, others in brackets. */
  const show = (text: string) =>
    parseCiphertext(text).lines.map((line) =>
      line.words.map((w) => w.cells.map((c) => (c.kind === 'letter' ? c.cipher : `[${c.char}]`)).join('')),
    );

  it('splits words on spaces and uppercases letters', () => {
    expect(show('lyxxb mlypy')).toEqual([['LYXXB', 'MLYPY']]);
  });

  it('keeps punctuation and digits attached to their word, without boxes', () => {
    expect(show("FH ZF, HJ'L 42.")).toEqual([['FH', 'ZF[,]', 'HJ[\']L', '[4][2][.]']]);
  });

  it('collapses runs of spaces and tabs', () => {
    expect(show('AB  \t CD')).toEqual([['AB', 'CD']]);
  });

  it('keeps line breaks and interior blank lines, drops outer blank lines', () => {
    expect(show('\n\nAB\r\n\nCD\n\n')).toEqual([['AB'], [], ['CD']]);
  });

  it('numbers letter cells across the whole text', () => {
    const parsed = parseCiphertext('AB C\nD');
    const indexes = parsed.lines.flatMap((l) =>
      l.words.flatMap((w) => w.cells.flatMap((c) => (c.kind === 'letter' ? [c.letterIndex] : []))),
    );
    expect(indexes).toEqual([0, 1, 2, 3]);
    expect(parsed.letterCount).toBe(4);
  });

  it('lists distinct cipher letters in order of first appearance', () => {
    expect(parseCiphertext('lyxxb mlypy').cipherLetters).toEqual(['L', 'Y', 'X', 'B', 'M', 'P']);
  });

  it('treats thorn and eng as letters', () => {
    expect(show('þiŋ')).toEqual([['ÞIŊ']]);
  });

  it('returns no lines for empty or blank input', () => {
    expect(parseCiphertext('').lines).toEqual([]);
    expect(parseCiphertext('  \n \n').lines).toEqual([]);
  });
});

describe('parseCiphertext letterCiphers', () => {
  it('lists the cipher letter of every box in order', () => {
    expect(parseCiphertext('ab, a\nc').letterCiphers).toEqual(['A', 'B', 'A', 'C']);
  });
});
