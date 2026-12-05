import { useId, useState } from 'react';
import { extraLetters } from '../core/alphabet.ts';
import { usePuzzle } from '../state/store.ts';
import { BUTTON, CHIP } from './ui.ts';

/** Letters offered as one-click additions. */
const SUGGESTED = ['Þ', 'Ŋ'];

/** Shows the plaintext alphabet and lets the user add or remove extra letters. */
export function AlphabetSetting() {
  const id = useId();
  const [draft, setDraft] = useState('');
  const alphabet = usePuzzle((s) => s.alphabet);
  const addToAlphabet = usePuzzle((s) => s.addToAlphabet);
  const removeFromAlphabet = usePuzzle((s) => s.removeFromAlphabet);
  const resetAlphabet = usePuzzle((s) => s.resetAlphabet);
  const extras = extraLetters(alphabet);
  const hasAllAZ = alphabet.filter((l) => /^[A-Z]$/.test(l)).length === 26;

  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">Plaintext letters:</span>
        <span className={CHIP}>{hasAllAZ ? 'A–Z' : 'part of A–Z'}</span>
        {extras.map((letter) => (
          <span key={letter} className={CHIP}>
            {letter}
            <button
              type="button"
              onClick={() => removeFromAlphabet(letter)}
              className="rounded-full px-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-700 dark:hover:text-slate-100"
              aria-label={`Remove ${letter}`}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          addToAlphabet(draft);
          setDraft('');
        }}
      >
        <label htmlFor={id} className="sr-only">
          Letters to add
        </label>
        <input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add letters, e.g. Þ"
          spellCheck={false}
          autoComplete="off"
          className="w-40 rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/30 dark:border-slate-700 dark:bg-slate-900"
        />
        <button type="submit" className={BUTTON} disabled={draft.trim() === ''}>
          Add
        </button>
        {SUGGESTED.filter((l) => !alphabet.includes(l)).map((letter) => (
          <button key={letter} type="button" className={BUTTON} onClick={() => addToAlphabet(letter)}>
            + <span className="font-mono">{letter}</span>
          </button>
        ))}
        {(extras.length > 0 || !hasAllAZ) && (
          <button type="button" className={BUTTON} onClick={resetAlphabet}>
            Reset to A–Z
          </button>
        )}
      </form>
    </div>
  );
}
