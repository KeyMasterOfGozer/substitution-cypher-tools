import { useMemo } from 'react';
import { cipherPairAnalysis, formatShare, type Share } from '../core/frequency.ts';
import { toSymbols } from '../core/cipher.ts';
import type { Key } from '../core/key.ts';
import { useDictionary } from '../state/dictionary.ts';
import { usePuzzle } from '../state/store.ts';

const SHOWN = 15;

/** "XK → ÞE" with the guesses so far (unknown letters as ·). */
function decoded(pair: string, key: Key): string | null {
  const letters = toSymbols(pair);
  if (!letters.some((l) => key[l])) return null;
  return letters.map((l) => key[l] ?? '·').join('');
}

function ShareList({ items, label, render }: { items: Share[]; label: string; render: (s: Share) => React.ReactNode }) {
  if (items.length === 0) return <p className="text-xs text-slate-500 dark:text-slate-400">None.</p>;
  return (
    <ol aria-label={label} className="flex flex-wrap gap-x-3 gap-y-1">
      {items.map((s) => (
        <li key={s.item} className="whitespace-nowrap">
          {render(s)}
        </li>
      ))}
    </ol>
  );
}

/** Letter pairs and doubled letters, in the ciphertext and in the dictionary, side by side. */
export function PairAnalysis() {
  const parsed = usePuzzle((s) => s.parsed);
  const key = usePuzzle((s) => s.key);
  const status = useDictionary((s) => s.status);
  const cipher = useMemo(() => cipherPairAnalysis(parsed, SHOWN), [parsed]);
  const dictionary = status.state === 'ready' ? status.result.frequencies.pairs : null;

  const cipherItem = (s: Share) => {
    const plain = decoded(s.item, key);
    return (
      <>
        <span className="font-mono font-semibold">{s.item}</span>
        <span className="text-slate-500 dark:text-slate-400"> ×{s.count}</span>
        {plain && <span className="font-mono text-teal-700 dark:text-teal-300"> → {plain}</span>}
      </>
    );
  };
  const dictionaryItem = (s: Share) => (
    <>
      <span className="font-mono font-semibold">{s.item}</span>
      <span className="text-slate-500 dark:text-slate-400"> {formatShare(s.share)}</span>
    </>
  );

  return (
    <details className="group text-sm">
      <summary className="cursor-pointer select-none font-medium">Letter pairs and doubled letters</summary>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            In the ciphertext ({cipher.total} pairs)
          </h3>
          <ShareList items={cipher.pairs} label="Most common cipher letter pairs" render={cipherItem} />
          <h4 className="text-xs font-medium text-slate-500 dark:text-slate-400">Doubled</h4>
          <ShareList items={cipher.doubles} label="Doubled cipher letters" render={cipherItem} />
        </div>
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300">In the dictionary</h3>
          {dictionary ? (
            <>
              <ShareList items={dictionary.pairs.slice(0, SHOWN)} label="Most common dictionary letter pairs" render={dictionaryItem} />
              <h4 className="text-xs font-medium text-slate-500 dark:text-slate-400">Doubled</h4>
              <ShareList items={dictionary.doubles.slice(0, SHOWN)} label="Doubled letters in the dictionary" render={dictionaryItem} />
            </>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">Choose a dictionary to compare.</p>
          )}
        </div>
      </div>
    </details>
  );
}
