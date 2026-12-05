import { describe, expect, it } from 'vitest';
import { EMPTY_HISTORY, record, redo, undo, type History } from '../src/core/history.ts';

describe('history', () => {
  it('undoes and redoes in order', () => {
    let h: History<number> = EMPTY_HISTORY;
    h = record(h, 1); // 1 → 2
    h = record(h, 2); // 2 → 3
    const u1 = undo(h, 3)!;
    expect(u1.state).toBe(2);
    const u2 = undo(u1.history, u1.state)!;
    expect(u2.state).toBe(1);
    expect(undo(u2.history, u2.state)).toBeNull();
    const r1 = redo(u2.history, u2.state)!;
    expect(r1.state).toBe(2);
    const r2 = redo(r1.history, r1.state)!;
    expect(r2.state).toBe(3);
    expect(redo(r2.history, r2.state)).toBeNull();
  });

  it('clears redo when a new change is recorded', () => {
    const h = record(record(EMPTY_HISTORY as History<number>, 1), 2);
    const u = undo(h, 3)!;
    expect(record(u.history, u.state).future).toEqual([]);
  });

  it('keeps at most the limit', () => {
    let h: History<number> = EMPTY_HISTORY;
    for (let i = 0; i < 10; i++) h = record(h, i, 3);
    expect(h.past).toEqual([7, 8, 9]);
  });
});
