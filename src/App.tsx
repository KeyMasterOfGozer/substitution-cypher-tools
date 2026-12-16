import { useEffect, useState } from 'react';
import { useDictionary } from './state/dictionary.ts';
import { useGame } from './state/game.ts';
import { startMatching } from './state/matches.ts';
import { usePuzzle } from './state/store.ts';
import { CiphertextInput } from './components/CiphertextInput.tsx';
import { ConfigPanel } from './components/ConfigPanel.tsx';
import { Scoreboard } from './components/GamePanel.tsx';
import { KeyPanel } from './components/KeyPanel.tsx';
import { Toolbar } from './components/Toolbar.tsx';
import { Tools } from './components/Tools.tsx';
import { DecodePanel } from './components/DecodePanel.tsx';
import { Workspace } from './components/Workspace.tsx';

/**
 * Ctrl/⌘+Z undoes guesses and Ctrl/⌘+Shift+Z (or Ctrl+Y) redoes them,
 * except in ordinary text fields, which keep their own undo.
 */
function useUndoShortcuts() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      const isUndo = k === 'z' && !e.shiftKey;
      const isRedo = (k === 'z' && e.shiftKey) || (k === 'y' && e.ctrlKey && !e.metaKey);
      if (!isUndo && !isRedo) return;
      const target = e.target;
      const isGuessField =
        target instanceof HTMLInputElement && (target.dataset.letterIndex !== undefined || target.dataset.keyCipher !== undefined);
      const isTextField =
        target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && !isGuessField);
      if (isTextField) return;
      e.preventDefault();
      const { undo, redo } = usePuzzle.getState();
      if (isUndo) undo();
      else redo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

/** Lists plaintext letters guessed for more than one cipher letter. */
function ConflictSummary() {
  const conflicts = usePuzzle((s) => s.conflicts);
  return (
    <div role="status" aria-live="polite">
      {conflicts.length > 0 && (
        <p className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
          <span className="font-semibold">
            {conflicts.length === 1 ? 'Conflict' : `${conflicts.length} conflicts`}:
          </span>{' '}
          {conflicts.map((c, i) => (
            <span key={c.plain}>
              {i > 0 && '; '}
              <span className="font-mono font-semibold">{c.plain}</span> is guessed for{' '}
              {c.ciphers.map((cipher, j) => (
                <span key={cipher}>
                  {j > 0 && (j === c.ciphers.length - 1 ? ' and ' : ', ')}
                  <span className="font-mono font-semibold">{cipher}</span>
                </span>
              ))}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

export default function App() {
  const cipherText = usePuzzle((s) => s.cipherText);
  const [draft, setDraft] = useState(cipherText);
  // The text box follows the workspace text (restored on reload, or changed by undo/redo).
  useEffect(() => setDraft(cipherText), [cipherText]);
  useUndoShortcuts();
  useEffect(startMatching, []);

  const parsed = usePuzzle((s) => s.parsed);
  const guessedCount = usePuzzle((s) => parsed.cipherLetters.filter((c) => c in s.key).length);
  const noDictionary = useDictionary((s) => s.selectedId === null);
  const gameMode = useGame((s) => s.enabled);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8">
        <header>
          <h1 className="text-2xl font-bold tracking-tight">Substitution Cipher Tools</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Solve substitution ciphers by hand. Everything runs locally in your browser; your text is never sent
            anywhere.
          </p>
        </header>

        <section
          aria-label="Configuration"
          className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900/50"
        >
          <ConfigPanel />
        </section>

        <CiphertextInput value={draft} onChange={setDraft} />

        <section aria-label="Cipher workspace" className="space-y-4">
          {parsed.lines.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Enter a ciphertext and press <strong>Build workspace</strong>.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                  <p>
                    {parsed.letterCount} letters, {parsed.cipherLetters.length} different cipher letters,{' '}
                    {guessedCount} guessed
                  </p>
                  <p>Type a letter to guess · arrow keys move · Backspace clears</p>
                  <p>
                    {noDictionary
                      ? 'Choose a dictionary under Configuration to see how many words each cipher word could be.'
                      : gameMode
                        ? 'Stuck? Click a ? for a hint: how many dictionary words fit. Click the number for a second hint: the words.'
                        : 'The number under each word is how many dictionary words fit; click it to see them and fill one in.'}
                  </p>
                </div>
                <Toolbar />
              </div>
              <Scoreboard />
              <DecodePanel />
              <ConflictSummary />
              <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900/50">
                <Workspace parsed={parsed} />
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900/50">
                <KeyPanel />
              </div>
            </>
          )}
        </section>

        <section
          aria-label="Tools"
          className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900/50"
        >
          <Tools />
        </section>

        <footer className="border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Word frequencies from{' '}
          <a href="https://github.com/IlyaSemenov/wikipedia-word-frequency" className="underline">
            wikipedia-word-frequency
          </a>{' '}
          (MIT), counted from Wikipedia text. ·{' '}
          <a href="https://github.com/KeyMasterOfGozer/substitution-cypher-tools" className="underline">
            Source code
          </a>
        </footer>
      </main>
    </div>
  );
}
