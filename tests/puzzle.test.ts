import { describe, expect, it } from 'vitest';
import { DEFAULT_ALPHABET } from '../src/core/alphabet.ts';
import { parseCiphertext } from '../src/core/cipher.ts';
import {
  encrypt,
  invertKey,
  keyFromKeyword,
  keyedAlphabet,
  lettersOf,
  parsePuzzleFile,
  plaintextOf,
  randomEncryption,
  toPuzzleFile,
} from '../src/core/puzzle.ts';

describe('plaintextOf', () => {
  it('fills guesses and marks unknown letters', () => {
    const parsed = parseCiphertext('XY Z,\nXQ');
    expect(plaintextOf(parsed, { X: 'H', Y: 'I' })).toBe('HI _,\nH_');
  });
});

describe('puzzle files', () => {
  it('round-trip', () => {
    const puzzle = { cipherText: 'XY Z', key: { X: 'Þ' }, alphabet: [...DEFAULT_ALPHABET, 'Þ'] };
    expect(parsePuzzleFile(toPuzzleFile(puzzle))).toEqual(puzzle);
  });

  it('reject other files with a readable message', () => {
    expect(() => parsePuzzleFile('not json')).toThrow(/isn’t JSON/);
    expect(() => parsePuzzleFile('{"a":1}')).toThrow(/isn’t a puzzle/);
  });

  it('drop malformed key entries and alphabet letters', () => {
    const text = JSON.stringify({
      format: 'substitution-cypher-tools/puzzle',
      cipherText: 'AB',
      key: { a: 'x', B: '1', '2': 'C' },
      alphabet: ['a', 'A', 3, '!'],
    });
    expect(parsePuzzleFile(text)).toEqual({ cipherText: 'AB', key: { A: 'X' }, alphabet: ['A'] });
  });
});

describe('keyword keys', () => {
  it('builds a keyed alphabet', () => {
    expect(keyedAlphabet('Zebras!', DEFAULT_ALPHABET).join('')).toBe('ZEBRASCDFGHIJKLMNOPQTUVWXY');
  });

  it('puts the keyword in the cipher alphabet', () => {
    const key = keyFromKeyword('zebras', DEFAULT_ALPHABET, 'cipher');
    expect(key.Z).toBe('A'); // plain A is written Z
    expect(key.E).toBe('B');
    expect(key.Y).toBe('Z');
  });

  it('or in the plain alphabet', () => {
    const key = keyFromKeyword('zebras', DEFAULT_ALPHABET, 'plain');
    expect(key.A).toBe('Z'); // cipher A stands for Z
    expect(key.Z).toBe('Y');
  });
});

describe('practice puzzles', () => {
  it('lists the letters of a text', () => {
    expect(lettersOf('Þe cat, þe hat')).toEqual(['Þ', 'E', 'C', 'A', 'T', 'H']);
  });

  it('makes a random one-to-one encryption with no letter left as itself', () => {
    let seed = 1;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const letters = [...DEFAULT_ALPHABET];
    const encryption = randomEncryption(letters, true, random);
    const values = Object.values(encryption);
    expect(new Set(values).size).toBe(26);
    expect(letters.every((l) => encryption[l] !== l)).toBe(true);
  });

  it('uses extra cipher letters past 26', () => {
    const letters = [...DEFAULT_ALPHABET, 'Þ'];
    expect(new Set(Object.values(randomEncryption(letters))).size).toBe(27);
  });

  it('encrypts, keeping punctuation, and decrypts with the inverse', () => {
    const encryption = { H: 'X', I: 'Q' };
    expect(encrypt('Hi, hi!', encryption)).toBe('XQ, XQ!');
    expect(invertKey({ X: 'H', Q: 'I' })).toEqual(encryption);
  });
});
