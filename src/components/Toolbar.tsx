import { usePuzzle } from '../state/store.ts';
import { BUTTON } from './ui.ts';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl+';

/** Undo, redo and reset for the guesses. */
export function Toolbar() {
  const canUndo = usePuzzle((s) => s.history.past.length > 0);
  const canRedo = usePuzzle((s) => s.history.future.length > 0);
  const hasGuesses = usePuzzle((s) => Object.keys(s.key).length > 0);
  const undo = usePuzzle((s) => s.undo);
  const redo = usePuzzle((s) => s.redo);
  const resetKey = usePuzzle((s) => s.resetKey);

  return (
    <div className="flex flex-wrap gap-2" role="toolbar" aria-label="Guess history">
      <button type="button" className={BUTTON} onClick={undo} disabled={!canUndo} title={`Undo (${MOD}Z)`}>
        ↶ Undo
      </button>
      <button type="button" className={BUTTON} onClick={redo} disabled={!canRedo} title={`Redo (${MOD}Shift+Z)`}>
        ↷ Redo
      </button>
      <button
        type="button"
        className={BUTTON}
        onClick={resetKey}
        disabled={!hasGuesses}
        title="Clear every guess (can be undone)"
      >
        Reset guesses
      </button>
    </div>
  );
}
