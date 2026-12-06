import { describe, expect, it } from 'vitest';
import { parseCiphertext } from '../src/core/cipher.ts';
import { buildPatternIndex, shapeOfWord, type WordShape } from '../src/core/patterns.ts';
import { Decoder, Solver } from '../src/core/solver.ts';

function shapes(text: string): WordShape[] {
  const byId = new Map<string, WordShape>();
  for (const line of parseCiphertext(text).lines) {
    for (const word of line.words) {
      const shape = shapeOfWord(word.cells);
      if (shape && !byId.has(shape.id)) byId.set(shape.id, shape);
    }
  }
  return [...byId.values()];
}

/** Runs to the first solution or the end. */
function solve(solver: Solver) {
  let status = solver.run(10_000);
  while (status === 'running') status = solver.run(10_000);
  return status;
}

const distinct = (values: string[]) => new Set(values).size === values.length;

describe('Solver', () => {
  // Words are listed most frequent first.
  const index = buildPatternIndex(['the', 'and', 'cat', 'hat', 'tan', 'dog']);

  it('backtracks when the most frequent match is wrong', () => {
    // "cat hat" with c→X a→Y t→Z h→W. "the" and "and" fit XYZ alone but leave WYZ with nothing.
    const solver = new Solver(index, shapes('XYZ WYZ'), {});
    expect(solve(solver)).toBe('solved');
    expect(solver.solution!.key).toEqual({ X: 'C', Y: 'A', Z: 'T', W: 'H' });
    expect(solver.solution!.complete).toBe(true);
    expect(solver.solution!.solvedWords).toBe(2);
    expect(solver.steps).toBeGreaterThan(2);
  });

  it('never gives two cipher letters the same plaintext letter', () => {
    const solver = new Solver(index, shapes('XYZ WYZ'), {});
    solve(solver);
    expect(distinct(Object.values(solver.solution!.key))).toBe(true);
  });

  it('keeps the starting guesses', () => {
    // Forcing X = T rules out "cat"; "the" and "tan" can't share their last two letters with a second word.
    const solver = new Solver(index, shapes('XYZ WYZ'), { X: 'T' });
    expect(solve(solver)).toBe('exhausted');
    expect(solver.solutions).toEqual([]);
  });

  it('finds further solutions when run again', () => {
    const solver = new Solver(buildPatternIndex(['cat', 'hat', 'bat']), shapes('XYZ WYZ'), {});
    expect(solve(solver)).toBe('solved');
    expect(solve(solver)).toBe('solved');
    const pairs = solver.solutions.map((s) => s.key.X! + s.key.W!);
    expect(pairs).toEqual(['CH', 'CB']);
  });

  it('leaves out words with no match at all, and reports them', () => {
    const solver = new Solver(index, shapes('XYZ WYZ QQQQ'), {});
    expect(solver.skipped).toEqual(['QQQQ']);
    expect(solve(solver)).toBe('solved');
    expect(solver.solution!.unmatched).toEqual(['QQQQ']);
  });

  it('counts a word only rarer words fit against the allowance', () => {
    // With the 4 most common words, "dog" (rank 5) is out of reach, so VUT needs the allowance.
    expect(solve(new Solver(index, shapes('XYZ WYZ VUT'), {}, { maxRank: 4 }))).toBe('exhausted');
    const lenient = new Solver(index, shapes('XYZ WYZ VUT'), {}, { maxRank: 4, allowMisses: 1 });
    expect(solve(lenient)).toBe('solved');
    expect(lenient.solution!.unmatched).toHaveLength(1);
  });

  it('stops a slice at the deadline after at least one try', () => {
    const solver = new Solver(index, shapes('XYZ WYZ'), {});
    expect(solver.run(1000, 0)).toBe('running');
    expect(solver.steps).toBe(1);
  });

  it('can be limited to the most common words', () => {
    // Only "the" and "and" are allowed: neither leaves anything for WYZ.
    expect(solve(new Solver(index, shapes('XYZ WYZ'), {}, { maxRank: 2 }))).toBe('exhausted');
  });

  it('keeps near-solutions when nothing fits every word', () => {
    // "cat hat cow": "cow" isn't in the list, and with c and a taken nothing else fits XVU.
    const solver = new Solver(index, shapes('XYZ WYZ XVU'), {});
    expect(solve(solver)).toBe('exhausted');
    const partials = solver.partials();
    expect(partials[0]!.complete).toBe(false);
    expect(partials[0]!.solvedWords).toBe(2);
    const catHat = partials.find((p) => p.key.X === 'C' && p.key.W === 'H');
    expect(catHat).toMatchObject({ key: { X: 'C', Y: 'A', Z: 'T', W: 'H' }, solvedWords: 2, unmatched: ['XVU'] });
    expect(partials.every((p) => distinct(Object.values(p.key)))).toBe(true);
  });

  it('can allow a word to match nothing', () => {
    const solver = new Solver(index, shapes('XYZ WYZ XVU'), {}, { allowMisses: 1 });
    expect(solve(solver)).toBe('solved');
    expect(solver.solution!.complete).toBe(true);
    expect(solver.solution!.unmatched).toHaveLength(1);
    expect(solver.solution!.solvedWords).toBe(2);
    expect(distinct(Object.values(solver.solution!.key))).toBe(true);
  });

  it('stops when the step budget runs out, and carries on later', () => {
    const solver = new Solver(index, shapes('XYZ WYZ'), {});
    expect(solver.run(1)).toBe('running');
    expect(solver.steps).toBe(1);
    expect(solve(solver)).toBe('solved');
  });

  it('only branches on the first few matches', () => {
    // With one try per word, "the" is the only one tried for XYZ, and it fails.
    const solver = new Solver(index, shapes('XYZ WYZ'), {}, { maxCandidates: 1 });
    expect(solve(solver)).toBe('exhausted');
  });

  it('is solved straight away when the starting key already reads as words', () => {
    const solver = new Solver(index, shapes('XYZ WYZ'), { X: 'C', Y: 'A', Z: 'T', W: 'H' });
    expect(solver.exhausted).toBe(true);
    expect(solver.solution!.complete).toBe(true);
  });
});

function decode(decoder: Decoder) {
  while (!decoder.run(10_000));
  return decoder;
}

describe('Decoder', () => {
  const index = buildPatternIndex(['the', 'and', 'cat', 'hat', 'bat', 'tan', 'dog']);

  it('only allows an unknown word when nothing fits every word', () => {
    // "the" fits XYZ if WYZ may be unknown, but "cat hat" fits both.
    const decoder = decode(new Decoder(index, shapes('XYZ WYZ'), {}, { tiers: [Infinity], maxMisses: 1, extraLevels: 0 }));
    expect(decoder.solutions[0]!.unmatched).toEqual([]);
    expect(decoder.solutions.every((s) => s.unmatched.length === 0)).toBe(true);
  });

  it('tries the most common words first, then bigger lists', () => {
    const small = decode(new Decoder(index, shapes('XYZ WYZ'), {}, { tiers: [4, Infinity], maxMisses: 0 }));
    expect(small.solutions[0]!.pass.maxRank).toBe(4);
    expect(small.solutions[0]!.key).toEqual({ X: 'C', Y: 'A', Z: 'T', W: 'H' });
    // Three -at words need "bat", which isn't among the 4 most common.
    const big = decode(new Decoder(index, shapes('XYZ WYZ VYZ'), {}, { tiers: [4, Infinity], maxMisses: 0 }));
    expect(big.solutions[0]!.pass.maxRank).toBe(Infinity);
    expect(big.solutions.length).toBeGreaterThan(0);
  });

  it('keeps looking after the first solution and ranks them most common first', () => {
    const decoder = decode(new Decoder(index, shapes('XYZ WYZ'), {}, { tiers: [Infinity], maxMisses: 0, extraSteps: 1000 }));
    // cat/hat/bat in either order.
    expect(decoder.solutions).toHaveLength(6);
    const scores = decoder.solutions.map((s) => s.score);
    expect(scores).toEqual([...scores].sort((a, b) => a - b));
    expect([decoder.solutions[0]!.key.X, decoder.solutions[0]!.key.W].sort()).toEqual(['C', 'H']);
  });

  it('gives near-solutions when no pass finds a solution', () => {
    const decoder = decode(new Decoder(index, shapes('XYZ WYZ XVU'), {}, { maxMisses: 0 }));
    expect(decoder.done).toBe(true);
    expect(decoder.solutions).toEqual([]);
    expect(decoder.partials()[0]!.solvedWords).toBe(2);
  });

  it('orders passes by level: a bigger list or one more unknown word', () => {
    const decoder = new Decoder(index, [], {}, { tiers: [10, 100, Infinity], maxMisses: 1 });
    expect(decoder.passes.map((p) => `${p.level}:${p.maxRank}/${p.allowMisses}`)).toEqual([
      '0:10/0',
      '1:100/0',
      '1:10/1',
      '2:Infinity/0',
      '2:100/1',
      '3:Infinity/1',
    ]);
  });

  it('runs one more level after the first that finds solutions, and ranks them together', () => {
    const shapesXW = shapes('XYZ WYZ');
    const strict = decode(new Decoder(index, shapesXW, {}, { tiers: [4, Infinity], maxMisses: 0, extraLevels: 0 }));
    expect(strict.solutions.every((s) => s.pass.maxRank === 4)).toBe(true);
    const wider = decode(new Decoder(index, shapesXW, {}, { tiers: [4, Infinity], maxMisses: 0 }));
    expect(wider.solutions.some((s) => s.pass.maxRank === Infinity)).toBe(true);
    // The most common words still come first.
    expect(wider.solutions[0]!.key).toEqual({ X: 'C', Y: 'A', Z: 'T', W: 'H' });
    const scores = wider.solutions.map((s) => s.score);
    expect(scores).toEqual([...scores].sort((a, b) => a - b));
    // The wider pass finds cat/hat again, but each solution is listed once, from the first pass.
    const keys = wider.solutions.map((s) => JSON.stringify(s.key));
    expect(new Set(keys).size).toBe(keys.length);
    expect(wider.solutions[0]!.pass.maxRank).toBe(4);
  });
});
