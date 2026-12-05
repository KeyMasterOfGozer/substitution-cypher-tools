import { describe, expect, it } from 'vitest';
import { nextEmptyIndex, stepIndex } from '../src/core/navigation.ts';

// "ABA CD": letter indexes 0..4 → A B A C D
const letters = ['A', 'B', 'A', 'C', 'D'];

describe('nextEmptyIndex', () => {
  it('finds the next box without a guess', () => {
    expect(nextEmptyIndex(letters, {}, 0)).toBe(1);
  });

  it('skips boxes whose cipher letter is guessed', () => {
    expect(nextEmptyIndex(letters, { A: 'E', B: 'T' }, 0)).toBe(3);
  });

  it('wraps around to the start', () => {
    expect(nextEmptyIndex(letters, { C: 'X', D: 'Y' }, 3)).toBe(0);
  });

  it('can land on the box it started from if that is the only empty one', () => {
    expect(nextEmptyIndex(letters, { A: 'E', B: 'T', D: 'Y' }, 3)).toBe(3);
  });

  it('returns null when everything is guessed', () => {
    expect(nextEmptyIndex(letters, { A: '1', B: '2', C: '3', D: '4' }, 2)).toBeNull();
  });
});

describe('stepIndex', () => {
  it('moves forward and back', () => {
    expect(stepIndex(5, 2, 1)).toBe(3);
    expect(stepIndex(5, 2, -1)).toBe(1);
  });

  it('stays within the text', () => {
    expect(stepIndex(5, 4, 1)).toBe(4);
    expect(stepIndex(5, 0, -1)).toBe(0);
  });
});
