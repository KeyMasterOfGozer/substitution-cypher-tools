import { useMemo } from 'react';
import { usePuzzle } from '../state/store.ts';
import { guessAt, moveFocus } from './Workspace.tsx';

/**
 * On-screen keyboard with the whole plaintext alphabet, including letters
 * like Þ that a normal keyboard lacks. Buttons never take focus, so the
 * focused solution box stays the target.
 */
export function Keyboard() {
  const alphabet = usePuzzle((s) => s.alphabet);
  const key = usePuzzle((s) => s.key);
  const conflicts = usePuzzle((s) => s.conflicts);
  const focusedIndex = usePuzzle((s) => s.focusedIndex);
  const clearGuess = usePuzzle((s) => s.clearGuess);

  const used = useMemo(() => new Set(Object.values(key)), [key]);
  const conflicting = useMemo(() => new Set(conflicts.map((c) => c.plain)), [conflicts]);
  const disabled = focusedIndex === null;

  /** Keeps focus in the solution box when a key is pressed. */
  const keepFocus = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault();

  const keyClass = (letter: string) =>
    [
      'h-10 min-w-9 rounded-md border px-1 font-mono text-base font-semibold shadow-sm sm:h-11 sm:min-w-10',
      'disabled:cursor-not-allowed disabled:opacity-40',
      conflicting.has(letter)
        ? 'border-rose-400 bg-rose-50 text-rose-700 dark:border-rose-500 dark:bg-rose-950/60 dark:text-rose-300'
        : used.has(letter)
          ? 'border-slate-200 bg-slate-100 text-slate-400 line-through decoration-slate-400/60 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-500'
          : 'border-slate-300 bg-white hover:bg-teal-50 dark:border-slate-600 dark:bg-slate-900 dark:hover:bg-teal-950',
    ].join(' ');

  const controlClass =
    'h-10 min-w-12 rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold shadow-sm hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 sm:h-11 dark:border-slate-600 dark:bg-slate-900 dark:hover:bg-slate-800';

  return (
    <div aria-label="On-screen keyboard" role="group" className="space-y-2">
      <div className="flex flex-wrap justify-center gap-1.5">
        {alphabet.map((letter) => (
          <button
            key={letter}
            type="button"
            className={keyClass(letter)}
            disabled={disabled}
            onPointerDown={keepFocus}
            onMouseDown={keepFocus}
            onClick={() => focusedIndex !== null && guessAt(focusedIndex, letter)}
            aria-label={`${letter}${conflicting.has(letter) ? ', in conflict' : used.has(letter) ? ', used' : ''}`}
          >
            {letter}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          className={controlClass}
          disabled={disabled}
          onPointerDown={keepFocus}
          onMouseDown={keepFocus}
          onClick={() => focusedIndex !== null && moveFocus(focusedIndex, -1)}
          aria-label="Previous box"
        >
          ←
        </button>
        <button
          type="button"
          className={controlClass}
          disabled={disabled}
          onPointerDown={keepFocus}
          onMouseDown={keepFocus}
          onClick={() => focusedIndex !== null && moveFocus(focusedIndex, 1)}
          aria-label="Next box"
        >
          →
        </button>
        <button
          type="button"
          className={controlClass}
          disabled={disabled}
          onPointerDown={keepFocus}
          onMouseDown={keepFocus}
          onClick={() => {
            if (focusedIndex === null) return;
            const cipher = usePuzzle.getState().parsed.letterCiphers[focusedIndex];
            if (cipher !== undefined) clearGuess(cipher);
          }}
          aria-label="Clear guess"
        >
          ⌫ Clear
        </button>
        {disabled && <span className="text-xs text-slate-500 dark:text-slate-400">Select a box to use the keyboard</span>}
      </div>
    </div>
  );
}
