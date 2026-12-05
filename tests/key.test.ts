import { describe, expect, it } from 'vitest';
import {
  EMPTY_KEY,
  clearGuess,
  conflictedCiphers,
  findConflicts,
  keepGuessesFor,
  readTypedLetter,
  setGuess,
} from '../src/core/key.ts';

describe('setGuess', () => {
  it('adds an uppercased guess', () => {
    expect(setGuess(EMPTY_KEY, 'X', 'e')).toEqual({ X: 'E' });
  });

  it('replaces an existing guess', () => {
    expect(setGuess({ X: 'E' }, 'X', 't')).toEqual({ X: 'T' });
  });

  it('accepts letters outside A–Z', () => {
    expect(setGuess(EMPTY_KEY, 'Q', 'þ')).toEqual({ Q: 'Þ' });
  });

  it('allows two cipher letters to share a plaintext letter', () => {
    expect(setGuess({ X: 'E' }, 'Y', 'E')).toEqual({ X: 'E', Y: 'E' });
  });

  it('clears the entry for a non-letter or empty guess', () => {
    expect(setGuess({ X: 'E' }, 'X', '7')).toEqual({});
    expect(setGuess({ X: 'E' }, 'X', '')).toEqual({});
  });

  it('returns the same object when nothing changes', () => {
    const key = { X: 'E' };
    expect(setGuess(key, 'X', 'e')).toBe(key);
  });

  it('does not modify the original key', () => {
    const key = { X: 'E' };
    setGuess(key, 'Y', 'T');
    expect(key).toEqual({ X: 'E' });
  });
});

describe('clearGuess', () => {
  it('removes the entry', () => {
    expect(clearGuess({ X: 'E', Y: 'T' }, 'X')).toEqual({ Y: 'T' });
  });

  it('returns the same object when there is nothing to clear', () => {
    const key = { X: 'E' };
    expect(clearGuess(key, 'Y')).toBe(key);
  });
});

describe('readTypedLetter', () => {
  it('reads a letter typed into an empty box', () => {
    expect(readTypedLetter('', 'e')).toBe('E');
  });

  it('reads a letter typed after the existing one', () => {
    expect(readTypedLetter('E', 'Et')).toBe('T');
  });

  it('reads a letter typed before the existing one', () => {
    expect(readTypedLetter('E', 'tE')).toBe('T');
  });

  it('reads a replacement when the old letter was selected', () => {
    expect(readTypedLetter('E', 't')).toBe('T');
  });

  it('reports an emptied box', () => {
    expect(readTypedLetter('E', '')).toBe('');
  });

  it('ignores digits and punctuation', () => {
    expect(readTypedLetter('', '7')).toBeNull();
    expect(readTypedLetter('E', 'E,')).toBeNull();
  });

  it('keeps the same letter when it is typed again', () => {
    expect(readTypedLetter('E', 'Ee')).toBe('E');
  });

  it('takes the last letter of a paste', () => {
    expect(readTypedLetter('', 'th')).toBe('H');
  });

  it('handles thorn', () => {
    expect(readTypedLetter('E', 'Eþ')).toBe('Þ');
  });
});

describe('findConflicts', () => {
  it('finds nothing when every guess is different', () => {
    expect(findConflicts({ X: 'E', Y: 'T' })).toEqual([]);
  });

  it('finds a plaintext letter shared by two cipher letters', () => {
    expect(findConflicts({ X: 'E', Q: 'E', Y: 'T' })).toEqual([{ plain: 'E', ciphers: ['Q', 'X'] }]);
  });

  it('finds several conflicts, sorted, including three-way ones', () => {
    expect(findConflicts({ A: 'T', B: 'E', C: 'T', D: 'E', F: 'T' })).toEqual([
      { plain: 'E', ciphers: ['B', 'D'] },
      { plain: 'T', ciphers: ['A', 'C', 'F'] },
    ]);
  });

  it('handles thorn', () => {
    expect(findConflicts({ X: 'Þ', Y: 'Þ' })).toEqual([{ plain: 'Þ', ciphers: ['X', 'Y'] }]);
  });
});

describe('conflictedCiphers', () => {
  it('collects every cipher letter in a conflict', () => {
    const set = conflictedCiphers(findConflicts({ A: 'T', B: 'E', C: 'T', D: 'S' }));
    expect([...set].sort()).toEqual(['A', 'C']);
  });
});

describe('keepGuessesFor', () => {
  it('drops guesses for cipher letters no longer in the text', () => {
    expect(keepGuessesFor({ X: 'E', Q: 'T', Z: 'A' }, ['X', 'Z', 'M'])).toEqual({ X: 'E', Z: 'A' });
  });

  it('returns the same object when everything is kept', () => {
    const key = { X: 'E' };
    expect(keepGuessesFor(key, ['X', 'Y'])).toBe(key);
  });
});
