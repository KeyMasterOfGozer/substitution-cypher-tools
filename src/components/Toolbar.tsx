import { useEffect, useState } from 'react';
import { plaintextOf } from '../core/puzzle.ts';
import { useDecode } from '../state/decode.ts';
import { useDictionary } from '../state/dictionary.ts';
import { useGame } from '../state/game.ts';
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
  const startDecode = useDecode((s) => s.start);
  const decoding = useDecode((s) => s.running);
  const noDictionary = useDictionary((s) => s.status.state !== 'ready');
  const gameMode = useGame((s) => s.enabled);
  const hasConflicts = usePuzzle((s) => s.conflicts.length > 0);
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <div className="flex flex-wrap gap-2" role="toolbar" aria-label="Guesses">
      <button
        type="button"
        className={`${BUTTON} border-teal-700 bg-teal-700 text-white hover:bg-teal-800 disabled:hover:bg-teal-700 dark:border-teal-600 dark:bg-teal-700 dark:hover:bg-teal-600 dark:disabled:hover:bg-teal-700`}
        onClick={startDecode}
        disabled={gameMode || decoding || noDictionary || hasConflicts}
        title={
          gameMode
            ? 'Decode is off in game mode'
            : noDictionary
              ? 'Choose a dictionary first'
              : hasConflicts
                ? 'Two cipher letters share a guess; fix that first'
                : 'Try to solve the puzzle automatically with the dictionary'
        }
      >
        {decoding ? 'Decoding…' : 'Decode'}
      </button>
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
