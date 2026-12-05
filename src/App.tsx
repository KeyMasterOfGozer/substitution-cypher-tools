import { useState } from 'react';
import { usePuzzle } from './state/store.ts';
import { CiphertextInput } from './components/CiphertextInput.tsx';
import { Workspace } from './components/Workspace.tsx';

export default function App() {
  const [draft, setDraft] = useState('');
  const parsed = usePuzzle((s) => s.parsed);
  const loadCipherText = usePuzzle((s) => s.loadCipherText);
  const guessedCount = usePuzzle((s) => parsed.cipherLetters.filter((c) => c in s.key).length);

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

        <CiphertextInput value={draft} onChange={setDraft} onBuild={() => loadCipherText(draft)} />

        <section aria-label="Cipher workspace" className="space-y-3">
          {parsed.lines.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Enter a ciphertext and press <strong>Build workspace</strong>.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <p>
                  {parsed.letterCount} letters, {parsed.cipherLetters.length} different cipher letters, {guessedCount}{' '}
                  guessed
                </p>
                <p>Type a letter to guess · arrow keys move · Backspace clears</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900/50">
                <Workspace parsed={parsed} />
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
