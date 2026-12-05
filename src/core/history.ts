/**
 * Undo/redo history: a list of past states, the present, and states that
 * were undone. Pure functions; the caller decides what a state contains.
 */

export interface History<T> {
  past: readonly T[];
  future: readonly T[];
}

export const EMPTY_HISTORY: History<never> = Object.freeze({ past: [], future: [] });

/** Most undo steps kept. */
export const HISTORY_LIMIT = 500;

/** Records `present` before it is replaced by a new state. Clears redo. */
export function record<T>(history: History<T>, present: T, limit = HISTORY_LIMIT): History<T> {
  const past = [...history.past, present];
  return { past: past.length > limit ? past.slice(past.length - limit) : past, future: [] };
}

/** Steps back. Returns null when there is nothing to undo. */
export function undo<T>(history: History<T>, present: T): { history: History<T>; state: T } | null {
  const state = history.past[history.past.length - 1];
  if (state === undefined) return null;
  return { history: { past: history.past.slice(0, -1), future: [present, ...history.future] }, state };
}

/** Steps forward again. Returns null when there is nothing to redo. */
export function redo<T>(history: History<T>, present: T): { history: History<T>; state: T } | null {
  const state = history.future[0];
  if (state === undefined) return null;
  return { history: { past: [...history.past, present], future: history.future.slice(1) }, state };
}
