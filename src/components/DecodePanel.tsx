import { useId } from 'react';
import type { Key } from '../core/key.ts';
import { plaintextOf } from '../core/puzzle.ts';
import type { DecodePass, SolverSolution } from '../core/solver.ts';
import { MAX_CANDIDATE_CHOICES, useDecode, applySolution } from '../state/decode.ts';
import { useDictionary } from '../state/dictionary.ts';
import { usePuzzle } from '../state/store.ts';
import { BUTTON } from './ui.ts';

const PRIMARY = `${BUTTON} border-teal-700 bg-teal-700 text-white hover:bg-teal-800 disabled:hover:bg-teal-700 dark:border-teal-600 dark:bg-teal-700 dark:hover:bg-teal-600 dark:disabled:hover:bg-teal-700`;

const sameKey = (a: Key, b: Key) => {
  const ak = Object.keys(a);
  return ak.length === Object.keys(b).length && ak.every((c) => a[c] === b[c]);
};

function wordsLabel(maxRank: number): string {
  return maxRank === Infinity ? 'every word in the dictionary' : `the ${maxRank.toLocaleString()} most common words`;
}

function passLabel(pass: DecodePass): string {
  const unknown = pass.allowMisses === 0 ? 'no unknown words' : `up to ${pass.allowMisses} unknown word${pass.allowMisses > 1 ? 's' : ''}`;
  return `${wordsLabel(pass.maxRank)}, ${unknown}`;
}

const seconds = (ms: number) => (ms < 100 ? 'under 0.1 s' : `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`);

/** Shows the first few items, with the rest behind a toggle. */
function Folded({ items, shown = 3, more }: { items: React.ReactNode[]; shown?: number; more: string }) {
  return (
    <>
      <ol className="space-y-2">{items.slice(0, shown)}</ol>
      {items.length > shown && (
        <details>
          <summary className="cursor-pointer select-none text-xs font-medium text-slate-600 dark:text-slate-300">
            {more} ({items.length - shown})
          </summary>
          <ol className="mt-2 space-y-2">{items.slice(shown)}</ol>
        </details>
      )}
    </>
  );
}

/** One solution or near-solution: the text it gives and a button to use it. */
function Candidate({ solution, note }: { solution: SolverSolution; note: string }) {
  const parsed = usePuzzle((s) => s.parsed);
  const inUse = usePuzzle((s) => sameKey(s.key, solution.key));
  return (
    <li className="flex flex-col gap-2 rounded-md border border-slate-200 p-3 sm:flex-row sm:items-start dark:border-slate-700">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="whitespace-pre-wrap break-words font-mono text-sm">{plaintextOf(parsed, solution.key)}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">{note}</p>
      </div>
      <button
        type="button"
        className={`${BUTTON} shrink-0 self-start`}
        disabled={inUse}
        onClick={() => applySolution(solution.key)}
        title="Replace your guesses with this (Undo takes it back)"
      >
        {inUse ? 'In use' : 'Use this'}
      </button>
    </li>
  );
}

function unknownNote(solution: SolverSolution): string {
  const n = solution.unmatched.length;
  return n === 0 ? '' : `${n} word${n > 1 ? 's' : ''} not in the dictionary: ${solution.unmatched.join(', ')}. `;
}

/** Decodes the puzzle automatically, and lists the solutions or the closest tries. */
export function DecodePanel() {
  const ids = useId();
  const state = useDecode();
  const cipherText = usePuzzle((s) => s.cipherText);
  const hasGuesses = usePuzzle((s) => Object.keys(s.key).length > 0);
  const dictionaryId = useDictionary((s) => (s.status.state === 'ready' ? s.status.result.id : null));
  if (!state.open) return null;

  const { running, progress, error } = state;
  const result = state.forText === cipherText && state.forDictionary === dictionaryId ? state.result : null;
  const endNote =
    result?.end === 'time' ? 'It hit the time limit, so this is the best so far.' : result?.end === 'cancelled' ? 'Stopped early, so this is the best so far.' : '';

  return (
    <section
      aria-label="Decode"
      className="space-y-3 rounded-lg border border-teal-200 bg-teal-50/40 p-4 text-sm dark:border-teal-900 dark:bg-teal-950/20"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Decode automatically</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Takes the word with the fewest matches, tries its matches most common first, and backs up whenever a word
            is left with none. Common words are tried before rare ones.
          </p>
        </div>
        <button
          type="button"
          onClick={state.close}
          className="rounded px-2 text-lg leading-none text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          aria-label="Close decoding"
        >
          ×
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {running ? (
          <button type="button" className={BUTTON} onClick={state.stop}>
            Stop
          </button>
        ) : (
          <button type="button" className={PRIMARY} onClick={state.start}>
            {result ? 'Decode again' : 'Decode'}
          </button>
        )}
        {hasGuesses && (
          <label className="flex items-center gap-1.5 text-xs">
            <input
              type="checkbox"
              checked={state.keepGuesses}
              disabled={running}
              onChange={(e) => state.setKeepGuesses(e.target.checked)}
            />
            Start from my guesses
          </label>
        )}
        <label htmlFor={`${ids}-max`} className="flex items-center gap-1.5 text-xs">
          Matches to try per word
          <select
            id={`${ids}-max`}
            value={state.maxCandidates}
            disabled={running}
            onChange={(e) => state.setMaxCandidates(Number(e.target.value))}
            className="rounded border border-slate-300 bg-white px-1 py-0.5 dark:border-slate-700 dark:bg-slate-900"
          >
            {MAX_CANDIDATE_CHOICES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div role="status" aria-live="polite" className="space-y-3">
        {error && <p className="text-rose-700 dark:text-rose-300">{error}</p>}
        {running && (
          <p className="text-slate-600 dark:text-slate-400">
            Decoding…{' '}
            {progress &&
              `${progress.steps.toLocaleString()} tries, ${seconds(progress.ms)}. Now using ${passLabel(progress.pass)}.`}
          </p>
        )}

        {result && result.solutions.length > 0 && (
          <>
            <p>
              Decoded in {seconds(result.ms)} ({result.steps.toLocaleString()} tries). The most likely solution is
              filled in; Undo takes it back. {endNote}
            </p>
            {result.solutions[0]!.pass.maxRank === Infinity && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                This needed rare words, so check that it reads right. If it doesn’t, the puzzle may not be written the
                way this dictionary spells words (for example þ for th); try another dictionary, or fill in a few
                letters you’re sure of and decode again from your guesses.
              </p>
            )}
            <Folded
              more="Other possible solutions"
              items={result.solutions.map((s, i) => (
                <Candidate
                  key={i}
                  solution={s}
                  note={`${i === 0 ? 'Most likely. ' : ''}${unknownNote(s)}Found using ${passLabel(s.pass)}.`}
                />
              ))}
            />
          </>
        )}

        {result && result.solutions.length === 0 && (
          <>
            <p>
              {result.end === 'done'
                ? `No full solution: every try left some word with no match (${result.steps.toLocaleString()} tries, ${seconds(result.ms)}).`
                : `No full solution yet. ${endNote}`}{' '}
              {result.partials.length > 0
                ? 'These came closest; one may read right to you, or give you a start.'
                : 'Nothing came close. A wrong guess, a misspelling or several names can do this.'}
            </p>
            {result.partials.length > 0 && (
              <Folded
                more="More near-solutions"
                items={result.partials.map((p, i) => (
                  <Candidate
                    key={i}
                    solution={p}
                    note={`${p.solvedWords} of ${p.totalWords} different words read as dictionary words. ${unknownNote(p)}`}
                  />
                ))}
              />
            )}
          </>
        )}

        {result && result.unknown.length > 0 && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            No dictionary word fits {result.unknown.length === 1 ? 'this word' : 'these words'}
            {state.keepGuesses && hasGuesses ? ' with your guesses' : ''}:{' '}
            <span className="font-mono">{result.unknown.join(', ')}</span>. They’re probably names or missing words, so
            they’re left out of the search and don’t count against the one unknown word a solution may have.
          </p>
        )}
      </div>
    </section>
  );
}
