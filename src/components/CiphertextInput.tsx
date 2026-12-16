import { useId, useState } from 'react';
import { useGame } from '../state/game.ts';
import { usePuzzle } from '../state/store.ts';
import { BUTTON } from './ui.ts';

/** A short sample puzzle (an original sentence under a random key). */
export const EXAMPLE =
  'XVXJH ZOIGM NQB Q BPOVXJ OPSPST,\nWGY YNX JQPS BYPOO TXYB HIG UXY. 2 IGY IR 3 EXIEOX QTJXX!';

const PRIMARY =
  'rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-teal-700';

interface Props {
  value: string;
  onChange: (value: string) => void;
}

/**
 * The ciphertext box. With no workspace yet, it builds one. Once there is
 * one, a different text starts a new puzzle (guesses cleared), or, to fix a
 * typo, updates the text and keeps the guesses.
 */
export function CiphertextInput({ value, onChange }: Props) {
  const id = useId();
  const hintId = useId();
  const current = usePuzzle((s) => s.cipherText);
  const hasGuesses = usePuzzle((s) => Object.keys(s.key).length > 0);
  const loadPuzzle = usePuzzle((s) => s.loadPuzzle);
  const loadCipherText = usePuzzle((s) => s.loadCipherText);
  const [message, setMessage] = useState('');

  const hasWorkspace = current.trim() !== '';
  const changed = value.trim() !== '' && value !== current;
  const canStart = hasWorkspace ? changed : value.trim() !== '';

  const startNew = (text: string) => {
    loadPuzzle({ cipherText: text });
    setMessage(hasWorkspace ? 'Started a new puzzle. Undo brings the old one back.' : '');
  };
  const keepGuesses = () => {
    useGame.getState().carryRound(current, value);
    loadCipherText(value);
    setMessage('Updated the text and kept your guesses.');
  };

  let hint = 'or press Ctrl/⌘ + Enter';
  if (hasWorkspace && !changed) hint = 'Paste or type a new ciphertext to start a new puzzle.';

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (canStart) startNew(value);
      }}
    >
      <label htmlFor={id} className="block text-sm font-medium">
        Ciphertext
      </label>
      <textarea
        id={id}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setMessage('');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && canStart) {
            e.preventDefault();
            startNew(value);
          }
        }}
        rows={4}
        spellCheck={false}
        autoCapitalize="characters"
        placeholder="Paste or type the cipher text here"
        aria-describedby={hintId}
        className="block w-full resize-y rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-base shadow-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/30 dark:border-slate-700 dark:bg-slate-900"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={!canStart} className={PRIMARY}>
          {hasWorkspace ? 'Start new puzzle' : 'Build workspace'}
        </button>
        {hasWorkspace && changed && hasGuesses && (
          <button
            type="button"
            onClick={keepGuesses}
            className={BUTTON}
            title="For fixing a typo: guesses for cipher letters still in the text are kept"
          >
            Update text, keep guesses
          </button>
        )}
        {value !== '' && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setMessage('');
              document.getElementById(id)?.focus();
            }}
            className={BUTTON}
          >
            Clear box
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            onChange(EXAMPLE);
            startNew(EXAMPLE);
          }}
          disabled={current === EXAMPLE && value === EXAMPLE}
          className={BUTTON}
        >
          Try the example
        </button>
        <span id={hintId} className="text-xs text-slate-500 dark:text-slate-400">
          {hint}
        </span>
      </div>
      <p role="status" aria-live="polite" className="text-xs text-slate-600 dark:text-slate-400">
        {message}
      </p>
    </form>
  );
}
