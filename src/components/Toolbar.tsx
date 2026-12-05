import { useEffect, useState } from 'react';
import { plaintextOf } from '../core/puzzle.ts';
import { usePuzzle } from '../state/store.ts';
import { copyText } from './Tools.tsx';
import { BUTTON } from './ui.ts';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl+';

/** Undo, redo, reset and copy for the guesses. */
export function Toolbar() {
  const canUndo = usePuzzle((s) => s.history.past.length > 0);
  const canRedo = usePuzzle((s) => s.history.future.length > 0);
  const hasGuesses = usePuzzle((s) => Object.keys(s.key).length > 0);
  const undo = usePuzzle((s) => s.undo);
  const redo = usePuzzle((s) => s.redo);
  const resetKey = usePuzzle((s) => s.resetKey);
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <div className="flex flex-wrap gap-2" role="toolbar" aria-label="Guesses">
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
      <button
        type="button"
        className={BUTTON}
        disabled={!hasGuesses}
        title="Copy the text with your guesses filled in (_ for letters not guessed yet)"
        onClick={async () => {
          const { parsed, key } = usePuzzle.getState();
          setCopied((await copyText(plaintextOf(parsed, key))) === 'Copied.' ? 'Copied ✓' : 'Couldn’t copy');
        }}
      >
        {copied ?? 'Copy plaintext'}
      </button>
    </div>
  );
}
