/**
 * Automatic decoding by word-level backtracking:
 *
 * 1. Take the unsolved cipher word with the fewest matching dictionary words.
 * 2. Try its matches, most frequent first. After each try, narrow every other
 *    word's matches; if any word is left with none, that try fails.
 * 3. Otherwise carry on with the next word with the fewest matches. When every
 *    try for a word fails, go back to the previous word and try its next match.
 *
 * The search works on its own copies of the key (the puzzle and its undo
 * history are untouched) and runs in slices, so the caller can keep the page
 * responsive, show progress and stop it. When no full solution turns up, the
 * best dead ends are kept as near-solutions for a human to look over.
 */
import { toSymbols } from './cipher.ts';
import type { Key } from './key.ts';
import type { PatternIndex, WordShape } from './patterns.ts';

export interface SolverOptions {
  /** Branch on at most this many of a word's matches (most frequent first). Default 100. */
  maxCandidates?: number;
  /** Only use the dictionary's this-many most common words (it's in frequency order). Default: all. */
  maxRank?: number;
  /** Every word's matches in the whole dictionary under the starting key (from `matchAll`), to save recomputing them. */
  initial?: readonly (readonly number[])[];
  /** How many near-solutions to keep. Default 8. */
  maxPartials?: number;
  /**
   * How many cipher words may match no dictionary word, beyond those with no
   * match in the whole dictionary (names, missing words), which are always
   * left out. Default 0: such a word makes the try fail.
   */
  allowMisses?: number;
}

export interface SolverSolution {
  key: Key;
  /** Distinct cipher words that read as dictionary words. */
  solvedWords: number;
  /** Distinct matchable cipher words in the text. */
  totalWords: number;
  /** Cipher words (ids) that match no dictionary word under this key. */
  unmatched: string[];
  /**
   * Lower is more likely: adds up how rare the chosen words are (log of each
   * word's rank), with MISS_PENALTY for each word that matches nothing.
   */
  score: number;
  /** Every word reads as a dictionary word (apart from allowed misses). */
  complete: boolean;
}

/**
 * - `solved`: a full solution was just found (`solution`); running again looks for another.
 * - `exhausted`: every try has been made.
 * - `running`: the step budget for this slice ran out.
 */
export type SolverStatus = 'running' | 'solved' | 'exhausted';

interface Word {
  shape: WordShape;
  /** Each distinct cipher letter with one position where it occurs. */
  checks: { cipher: string; pos: number }[];
}

/** One level of the search: a consistent key and every word's remaining matches. */
interface Frame {
  key: Record<string, string>;
  /** Matches (indexes into the dictionary) per word; null for a word that matches nothing. */
  lists: (readonly number[] | null)[];
  /** Words allowed to match nothing on this path (not counting those with no matches at the start). */
  misses: number;
  /** The word being tried at this level, its capped matches, and the next one to try. */
  word: number;
  options: readonly number[];
  next: number;
}

function wordOf(shape: WordShape): Word {
  const seen = new Set<string>();
  const checks: Word['checks'] = [];
  shape.ciphers.forEach((cipher, pos) => {
    if (cipher !== null && !seen.has(cipher)) {
      seen.add(cipher);
      checks.push({ cipher, pos });
    }
  });
  return { shape, checks };
}

function lettersAt(index: PatternIndex, i: number, length: number): ArrayLike<string> {
  const word = index.words[i]!;
  // Most words are one UTF-16 unit per letter; split the rare others properly.
  return word.length === length ? word : toSymbols(word);
}

/**
 * Every cipher word's matches in the whole dictionary, given the starting
 * key: indexes into the dictionary, most common first.
 */
export function matchAll(index: PatternIndex, shapes: readonly WordShape[], key: Key): number[][] {
  const used = new Set(Object.values(key));
  return shapes.map((shape) => {
    const word = wordOf(shape);
    const group = index.groups.get(shape.pattern);
    if (!group) return [];
    const length = shape.ciphers.length;
    return group.filter((i) => {
      const letters = lettersAt(index, i, length);
      for (const { cipher, pos } of word.checks) {
        const guess = key[cipher];
        const letter = letters[pos]!;
        if (guess !== undefined ? letter !== guess : used.has(letter)) return false;
      }
      return true;
    });
  });
}

/** The matches among the `maxRank` most common words (lists are in frequency order). */
function upToRank(list: readonly number[], maxRank: number): readonly number[] {
  if (maxRank === Infinity || list.length === 0 || list[list.length - 1]! < maxRank) return list;
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]! < maxRank) lo = mid + 1;
    else hi = mid;
  }
  return list.slice(0, lo);
}

/** What a word matching nothing adds to a score: about as much as a word ranked 130,000th. */
export const MISS_PENALTY = 17;

/** The same text for equal keys, whatever order their entries were added in. */
const keyId = (key: Key) =>
  Object.keys(key)
    .sort()
    .map((c) => c + key[c])
    .join('');

/** Drops later items with the same key as an earlier one. */
function unique<T extends { key: Key }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const id = keyId(item.key);
    return !seen.has(id) && seen.add(id);
  });
}

export class Solver {
  /** Tries made so far (each tried match counts once). */
  steps = 0;
  /** Full solutions found, in the order found. */
  readonly solutions: SolverSolution[] = [];
  /** Cipher words with no match in the whole dictionary (names, missing words); they're left out. */
  readonly skipped: string[] = [];

  private readonly words: Word[];
  private stack: Frame[] = [];
  private readonly best: SolverSolution[] = [];
  private readonly bestKeys = new Set<string>();
  private readonly maxCandidates: number;
  private readonly maxPartials: number;
  private readonly allowMisses: number;
  private readonly maxRank: number;
  private done = false;

  private readonly index: PatternIndex;

  constructor(
    index: PatternIndex,
    shapes: readonly WordShape[],
    start: Key,
    options: SolverOptions = {},
  ) {
    this.index = index;
    this.maxCandidates = Math.max(1, options.maxCandidates ?? 100);
    this.maxPartials = Math.max(0, options.maxPartials ?? 8);
    this.allowMisses = Math.max(0, options.allowMisses ?? 0);
    this.maxRank = options.maxRank ?? Infinity;
    this.words = shapes.map(wordOf);

    const key = { ...start };
    const full = options.initial ?? matchAll(index, shapes, key);
    let misses = 0;
    const lists = this.words.map((word, w) => {
      const all = full[w]!;
      if (all.length === 0) {
        this.skipped.push(word.shape.id);
        return null;
      }
      const list = upToRank(all, this.maxRank);
      if (list.length === 0) misses++; // only rarer words fit: counts against the allowance
      return list.length > 0 ? list : null;
    });
    const root: Frame = { key, lists, misses, word: -1, options: [], next: 0 };
    if (root.misses > this.allowMisses) {
      this.done = true;
      return;
    }
    const pick = this.pickWord(root);
    if (pick === -1) {
      // Nothing left to decide: the starting key already reads as words.
      this.solutions.push(this.describe(root, true));
      this.done = true;
    } else {
      this.branchOn(root, pick);
      this.stack = [root];
    }
  }

  /** Whether every try has been made. */
  get exhausted(): boolean {
    return this.done;
  }

  /** The most recent full solution, if any. */
  get solution(): SolverSolution | null {
    return this.solutions[this.solutions.length - 1] ?? null;
  }

  /** The best near-solutions seen so far, most solved first. */
  partials(): SolverSolution[] {
    return [...this.best];
  }

  /** Makes up to `budget` more tries, stopping early (after at least one) once `deadline` (performance.now()) passes. */
  run(budget: number, deadline = Infinity): SolverStatus {
    if (this.done) return 'exhausted';
    let tries = 0;
    while (tries < budget && (tries === 0 || deadline === Infinity || performance.now() < deadline)) {
      const frame = this.stack[this.stack.length - 1];
      if (!frame) {
        this.done = true;
        return 'exhausted';
      }
      if (frame.next >= frame.options.length) {
        // Every try for this word failed: go back to the previous word.
        this.stack.pop();
        continue;
      }
      const candidate = frame.options[frame.next++]!;
      tries++;
      this.steps++;
      const child = this.assign(frame, candidate);
      if (!child) continue;
      const pick = this.pickWord(child);
      if (pick === -1) {
        const solution = this.describe(child, true);
        this.solutions.push(solution);
        return 'solved';
      }
      this.branchOn(child, pick);
      this.stack.push(child);
    }
    return 'running';
  }

  // ---- Matching ----------------------------------------------------------

  private lettersOf(i: number, length: number): ArrayLike<string> {
    return lettersAt(this.index, i, length);
  }

  /** The word with the fewest matches that still has an unguessed letter, or -1 when none is left. */
  private pickWord(frame: Frame): number {
    let pick = -1;
    let fewest = Infinity;
    this.words.forEach((word, w) => {
      const list = frame.lists[w];
      if (!list || word.checks.every((c) => c.cipher in frame.key)) return;
      // Fewest matches first; on a tie, the longer word settles more letters.
      if (
        list.length < fewest ||
        (list.length === fewest && word.checks.length > this.words[pick]!.checks.length)
      ) {
        pick = w;
        fewest = list.length;
      }
    });
    return pick;
  }

  private branchOn(frame: Frame, w: number) {
    frame.word = w;
    frame.options = frame.lists[w]!.slice(0, this.maxCandidates);
    frame.next = 0;
  }

  /**
   * Sets the frame's word to one of its matches and narrows every other
   * word's matches. Returns null if some word is left with none (beyond the
   * allowed misses); that point is kept as a near-solution.
   */
  private assign(frame: Frame, candidate: number): Frame | null {
    const word = this.words[frame.word]!;
    const letters = this.lettersOf(candidate, word.shape.ciphers.length);
    const key = { ...frame.key };
    const added = new Set<string>(); // cipher letters newly guessed
    const newPlain = new Set<string>();
    for (const { cipher, pos } of word.checks) {
      if (cipher in key) continue;
      key[cipher] = letters[pos]!;
      added.add(cipher);
      newPlain.add(letters[pos]!);
    }

    const lists = frame.lists.slice();
    lists[frame.word] = [candidate];
    let misses = frame.misses;
    let failed = false;
    for (let v = 0; v < this.words.length; v++) {
      const list = lists[v];
      if (v === frame.word || !list) continue;
      const other = this.words[v]!;
      // Only the new guesses can rule anything out: a newly guessed letter
      // must match, and an unguessed one can't be a newly used plaintext letter.
      const checks = other.checks.filter((c) => added.has(c.cipher) || !(c.cipher in key));
      if (checks.length === 0) continue;
      const length = other.shape.ciphers.length;
      const narrowed = list.filter((i) => {
        const l = this.lettersOf(i, length);
        for (const { cipher, pos } of checks) {
          const letter = l[pos]!;
          if (added.has(cipher) ? letter !== key[cipher] : newPlain.has(letter)) return false;
        }
        return true;
      });
      if (narrowed.length > 0) {
        lists[v] = narrowed.length === list.length ? list : narrowed;
      } else {
        lists[v] = null;
        if (misses < this.allowMisses) misses++;
        else failed = true;
      }
    }
    const child: Frame = { key, lists, misses, word: -1, options: [], next: 0 };
    if (failed) {
      this.remember(child);
      return null;
    }
    return child;
  }

  // ---- Results -----------------------------------------------------------

  private describe(frame: Frame, complete: boolean): SolverSolution {
    const key = { ...frame.key };
    if (!complete) {
      // Fill in words with only one match left, so a near-solution shows all it can.
      const used = new Set(Object.values(key));
      this.words.forEach((word, w) => {
        const list = frame.lists[w];
        if (list?.length !== 1 || word.checks.every((c) => c.cipher in key)) return;
        const letters = this.lettersOf(list[0]!, word.shape.ciphers.length);
        const fresh = word.checks.filter((c) => !(c.cipher in key));
        if (fresh.some((c) => used.has(letters[c.pos]!) || key[c.cipher] !== undefined)) return;
        for (const c of fresh) {
          key[c.cipher] = letters[c.pos]!;
          used.add(letters[c.pos]!);
        }
      });
    }
    let solvedWords = 0;
    let score = 0;
    const unmatched: string[] = [];
    this.words.forEach((word, w) => {
      const list = frame.lists[w];
      if (!list) {
        unmatched.push(word.shape.id);
      } else if (word.checks.every((c) => c.cipher in key)) {
        // A word filled in above may not read as a word if another fill clashed; check it.
        const rank = list.find((i) => {
          const letters = this.lettersOf(i, word.shape.ciphers.length);
          return word.checks.every((c) => letters[c.pos] === key[c.cipher]);
        });
        if (rank === undefined) {
          unmatched.push(word.shape.id);
          return;
        }
        solvedWords++;
        // Matches stay in frequency order, so the index is the word's rank.
        score += Math.log2(rank + 2);
      }
    });
    score += unmatched.length * MISS_PENALTY;
    return { key, solvedWords, totalWords: this.words.length, unmatched, score, complete };
  }

  /** Keeps the best few near-solutions: most words solved, then most letters, then most common words. */
  private remember(frame: Frame) {
    if (this.maxPartials === 0) return;
    const partial = this.describe(frame, false);
    if (partial.solvedWords === 0) return;
    const letters = (s: SolverSolution) => Object.keys(s.key).length;
    const better = (a: SolverSolution, b: SolverSolution) =>
      a.solvedWords - b.solvedWords || letters(a) - letters(b) || b.score - a.score;
    const worst = this.best[this.best.length - 1];
    if (this.best.length >= this.maxPartials && worst && better(partial, worst) <= 0) return;
    const id = keyId(partial.key);
    if (this.bestKeys.has(id)) return;
    this.bestKeys.add(id);
    this.best.push(partial);
    this.best.sort((a, b) => better(b, a));
    while (this.best.length > this.maxPartials) this.bestKeys.delete(keyId(this.best.pop()!.key));
  }
}

// ---- Decoder ---------------------------------------------------------------

export interface DecodeOptions {
  /** Branch on at most this many of a word's matches. Default 100. */
  maxCandidates?: number;
  /**
   * Dictionary sizes to try, smallest first (most common words only). A small
   * list keeps out rare junk words; a bigger one is tried only when it finds nothing.
   */
  tiers?: number[];
  /** The most cipher words allowed to match nothing. Default 1. */
  maxMisses?: number;
  /**
   * After a pass's first solution, keep looking for a better one for this
   * many more tries (at least as many as the first took). Default 5000.
   */
  extraSteps?: number;
  /**
   * A pass stops looking once it has this many solutions. Default 1000: rare
   * short words can make hundreds of junk solutions before the real one.
   */
  maxSolutions?: number;
  /**
   * Levels to run after the first one that finds solutions. Default 1: a
   * reading with one word rarer than the smaller list allows can beat a junk
   * reading that fits it (e.g. "glitters" is ranked 113,556th).
   */
  extraLevels?: number;
  /** Near-solutions to keep. Default 8. */
  maxPartials?: number;
}

export const DEFAULT_TIERS = [20_000, 100_000, Infinity];

/** Which word-list size and allowance a search pass uses. */
export interface DecodePass {
  maxRank: number;
  allowMisses: number;
  /** Passes with the same level are compared with each other; a higher level runs only if they all find nothing. */
  level: number;
}

/** A solution, with the pass that found it. */
export interface DecodedSolution extends SolverSolution {
  pass: DecodePass;
}

const byScore = (a: SolverSolution, b: SolverSolution) => a.score - b.score;

/**
 * Decodes in passes, from the strictest to the loosest. Level 0 uses only
 * the most common words and no unknown words. Each later level either takes
 * a bigger word list or allows one more unknown word. Solutions from every
 * pass run are compared by score, so "common words and one unknown name" can
 * beat "every word known, but some are junk". Decoding stops one level
 * (`extraLevels`) after the first that finds solutions. If no pass finds
 * one, the best near-solutions are kept instead.
 */
export class Decoder {
  readonly passes: DecodePass[] = [];
  /** Solutions from the first level that found any, most likely first. */
  solutions: DecodedSolution[] = [];
  private passIndex = 0;
  private lastPass: DecodePass | null = null;
  private solver: Solver | null = null;
  private stepsBefore = 0;
  private stopAt = Infinity;
  private finished = false;
  private best: SolverSolution[] = [];
  private readonly extraSteps: number;
  private readonly maxSolutions: number;
  private readonly extraLevels: number;
  private readonly maxPartials: number;
  private readonly index: PatternIndex;
  private readonly shapes: readonly WordShape[];
  private readonly start: Key;
  private readonly maxCandidates: number | undefined;
  private initial: number[][] | null = null;

  constructor(index: PatternIndex, shapes: readonly WordShape[], start: Key, options: DecodeOptions = {}) {
    this.index = index;
    this.shapes = shapes;
    this.start = start;
    this.maxCandidates = options.maxCandidates;
    this.extraSteps = options.extraSteps ?? 5000;
    this.maxSolutions = Math.max(1, options.maxSolutions ?? 1000);
    this.extraLevels = Math.max(0, options.extraLevels ?? 1);
    this.maxPartials = Math.max(0, options.maxPartials ?? 8);
    const tiers = options.tiers ?? DEFAULT_TIERS;
    const maxMisses = Math.max(0, options.maxMisses ?? 1);
    for (let level = 0; level < tiers.length + maxMisses; level++) {
      for (let misses = 0; misses <= maxMisses; misses++) {
        const tier = level - misses;
        if (tier >= 0 && tier < tiers.length) this.passes.push({ maxRank: tiers[tier]!, allowMisses: misses, level });
      }
    }
  }

  /** Tries made so far, over all passes. */
  get steps(): number {
    return this.stepsBefore + (this.solver?.steps ?? 0);
  }

  get done(): boolean {
    return this.finished;
  }

  /** The pass running now, or the last one run. */
  get pass(): DecodePass {
    return (this.solver ? this.passes[this.passIndex] : this.lastPass) ?? this.passes[0]!;
  }

  /** The best near-solutions over all passes. */
  partials(): SolverSolution[] {
    return [...this.best];
  }

  /**
   * Makes up to about `budget` more tries, stopping early once `deadline`
   * (performance.now()) passes. Returns whether decoding has finished.
   */
  run(budget: number, deadline = Infinity): boolean {
    let left = budget;
    while (!this.finished && left > 0) {
      if (!this.solver && !this.startPass()) break;
      const solver = this.solver!;
      const before = solver.steps;
      const status = solver.run(Math.max(1, Math.min(left, this.stopAt - solver.steps)), deadline);
      left -= Math.max(1, solver.steps - before);
      if (solver.solutions.length > 0 && this.stopAt === Infinity) {
        this.stopAt = solver.steps + Math.max(this.extraSteps, solver.steps);
      }
      if (status === 'exhausted' || solver.solutions.length >= this.maxSolutions || solver.steps >= this.stopAt) {
        this.endPass();
      }
      if (performance.now() >= deadline) break;
    }
    return this.finished;
  }

  /** Stops now, keeping what the current pass has found so far. */
  stop() {
    if (this.solver) this.endPass();
    this.finished = true;
  }

  /** Starts the next pass, or finishes. Returns whether a pass started. */
  private startPass(): boolean {
    const pass = this.passes[this.passIndex];
    // After the first level that finds solutions, run `extraLevels` more: a
    // looser pass can still find a better reading when one of its words is
    // rarer than the smaller list allows (a junk reading may fit that list).
    const firstFound = this.solutions[0] ? Math.min(...this.solutions.map((s) => s.pass.level)) : Infinity;
    if (!pass || pass.level > firstFound + this.extraLevels) {
      this.finished = true;
      return false;
    }
    // Matching every word against the whole dictionary is the slow part of
    // starting a pass, so it's done once and cut down to each pass's word list.
    this.initial ??= matchAll(this.index, this.shapes, this.start);
    this.solver = new Solver(this.index, this.shapes, this.start, {
      initial: this.initial,
      maxRank: pass.maxRank,
      allowMisses: pass.allowMisses,
      maxCandidates: this.maxCandidates,
      maxPartials: this.maxPartials,
    });
    this.stopAt = Infinity;
    return true;
  }

  private endPass() {
    const solver = this.solver!;
    const pass = this.passes[this.passIndex]!;
    // Looser passes find the stricter passes' solutions again: keep each key
    // once, from the strictest pass that found it (the sort is stable).
    this.solutions = unique([...this.solutions, ...solver.solutions.map((s) => ({ ...s, pass }))].sort(byScore));
    this.best = unique([...this.best, ...solver.partials()])
      .sort((a, b) => b.solvedWords - a.solvedWords || byScore(a, b))
      .slice(0, this.maxPartials);
    this.stepsBefore += solver.steps;
    this.solver = null;
    this.lastPass = pass;
    this.passIndex++;
  }
}
