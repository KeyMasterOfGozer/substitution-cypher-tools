/**
 * Moving between solution boxes. Boxes are identified by `letterIndex`.
 */
import type { Key } from './key.ts';

/**
 * Finds the next box after `from` whose cipher letter has no guess yet,
 * wrapping around to the start. Returns null when every letter is guessed.
 */
export function nextEmptyIndex(letterCiphers: readonly string[], key: Key, from: number): number | null {
  const n = letterCiphers.length;
  for (let step = 1; step <= n; step++) {
    const i = (from + step) % n;
    if (!(letterCiphers[i]! in key)) return i;
  }
  return null;
}

/** Moves `delta` boxes from `from`, staying within the text. */
export function stepIndex(letterCount: number, from: number, delta: number): number {
  return Math.min(Math.max(from + delta, 0), letterCount - 1);
}
