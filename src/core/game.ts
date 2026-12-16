/**
 * Game mode scoring. Pure TypeScript: no React, no DOM.
 *
 * The tool doesn't know a puzzle's answer, so a word counts as solved when all
 * its letters are guessed and it reads as a dictionary word. The score is
 * always worked out from the current guesses, never added up as you go, so
 * changing a guess takes back any points it earned.
 */
import type { ParsedCiphertext } from './cipher.ts';
import { conflictedCiphers, findConflicts, type Key } from './key.ts';
import type { MatchResult, WordShape } from './patterns.ts';

/** What's been revealed about a word: nothing, its match count, or the matching words too. */
export type HintLevel = 0 | 1 | 2;

/** Hints taken, by WordShape id (so a repeated word is only charged once). */
export type Hints = Readonly<Record<string, HintLevel>>;

/** The tunable numbers. Every product below comes out whole. */
export const SCORING = {
  /** Points for each letter after the first. */
  perLetter: 10,
  /** A one-letter word has no letter after the first, so it gets this. */
  oneLetter: 5,
  /** Percentage of a word's points left after each hint level. */
  percentLeft: { 0: 100, 1: 80, 2: 40 },
} as const;

/**
 * How common a word of `letters` letters must be to score before the puzzle
 * is finished. The dictionary has every one- and two-letter combination and
 * most three-letter ones, so for short words being listed proves little.
 */
export function commonEnough(letters: number, rank: number): boolean {
  if (letters <= 1) return false;
  if (letters <= 3) return rank < 5_000;
  if (letters === 4) return rank < 50_000;
  return true;
}

/** Letters in the word, not counting apostrophes and hyphens. */
export function letterCount(shape: WordShape): number {
  return shape.ciphers.filter((c) => c !== null).length;
}

/** What a word is worth, given the hints taken on it. */
export function wordPoints(shape: WordShape, level: HintLevel = 0): number {
  const letters = letterCount(shape);
  const full = letters <= 1 ? SCORING.oneLetter : (letters - 1) * SCORING.perLetter;
  return (full * SCORING.percentLeft[level]) / 100;
}

/** Points the next hint on a word takes off, or 0 when there are no more. */
export function nextHintCost(shape: WordShape, level: HintLevel): number {
  return level === 2 ? 0 : wordPoints(shape, level) - wordPoints(shape, (level + 1) as HintLevel);
}

export interface GameScore {
  score: number;
  /** The most the puzzle can give, with no hints. */
  possible: number;
  /** Points given up to hints so far, across all words. */
  hintCost: number;
  countHints: number;
  listHints: number;
  /** Ids of the words that score now. */
  solved: ReadonlySet<string>;
  /** Filled-in words that don't score yet: short, uncommon, a name, or wrong. */
  waiting: number;
  /** Every cipher letter is guessed, with no conflicts. */
  allGuessed: boolean;
  /** Filled-in words the dictionary doesn't have. */
  unknown: number;
  /** The puzzle reads as finished, so every word scores. */
  complete: boolean;
  /** When complete: what the uncommon and unknown words read as. They may be right, names, or a wrong guess. */
  unsure: string[];
}

/**
 * Scores the puzzle. `results` must be the match results for `key`.
 *
 * Words common for their length score as soon as they're filled in. The rest
 * wait until the puzzle is complete: every letter guessed, no conflicts, and
 * nearly every word in the dictionary (one, or a fifth of them, may be names).
 */
export function scoreGame(
  parsed: Pick<ParsedCiphertext, 'cipherLetters'>,
  shapes: readonly WordShape[],
  key: Key,
  results: Readonly<Record<string, MatchResult>>,
  hints: Hints,
): GameScore {
  const conflicted = conflictedCiphers(findConflicts(key));
  const solved = new Set<string>();
  const filled: string[] = [];
  let unknown = 0;
  let possible = 0;
  let worth = 0;
  let countHints = 0;
  let listHints = 0;

  for (const shape of shapes) {
    const level = hints[shape.id] ?? 0;
    possible += wordPoints(shape);
    worth += wordPoints(shape, level);
    if (level >= 1) countHints++;
    if (level >= 2) listHints++;

    const result = results[shape.id];
    if (!result || !shape.ciphers.every((c) => c === null || (c in key && !conflicted.has(c)))) continue;
    filled.push(shape.id);
    if (result.bestRank === null) unknown++;
    else if (commonEnough(letterCount(shape), result.bestRank)) solved.add(shape.id);
  }

  const allGuessed =
    shapes.length > 0 && filled.length === shapes.length && parsed.cipherLetters.every((c) => c in key && !conflicted.has(c));
  const complete = allGuessed && unknown < shapes.length && unknown <= Math.max(1, Math.floor(shapes.length / 5));
  const unsure = complete
    ? shapes
        .filter((s) => !solved.has(s.id) && letterCount(s) > 1)
        .map((s) => Array.from(s.id, (symbol) => key[symbol] ?? symbol).join(''))
    : [];
  if (complete) filled.forEach((id) => solved.add(id));

  let score = 0;
  for (const shape of shapes) if (solved.has(shape.id)) score += wordPoints(shape, hints[shape.id] ?? 0);

  return {
    score,
    possible,
    hintCost: possible - worth,
    countHints,
    listHints,
    solved,
    waiting: filled.length - solved.size,
    allGuessed,
    unknown,
    complete,
    unsure,
  };
}
