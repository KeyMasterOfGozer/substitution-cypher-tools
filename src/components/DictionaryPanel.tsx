import { useEffect, useId } from 'react';
import { useDictionary, type DictionaryStatus } from '../state/dictionary.ts';

const mb = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`;

function StatusLine({ status }: { status: DictionaryStatus }) {
  switch (status.state) {
    case 'idle':
      return <span className="text-slate-500 dark:text-slate-400">No dictionary loaded.</span>;
    case 'loading': {
      const { phase, loaded, total } = status.progress;
      if (phase === 'download' && total) {
        const pct = Math.min(100, Math.round(((loaded ?? 0) / total) * 100));
        return (
          <span className="flex items-center gap-2">
            <span>
              Downloading… {mb(loaded ?? 0)} of {mb(total)}
            </span>
            <progress value={pct} max={100} className="h-2 w-32 accent-teal-600" aria-label="Download progress" />
          </span>
        );
      }
      return (
        <span>
          {phase === 'cache' ? 'Checking saved copy…' : phase === 'parse' ? 'Reading words…' : 'Indexing words by pattern…'}
        </span>
      );
    }
    case 'ready': {
      const r = status.result;
      return (
        <span>
          <span className="font-medium text-teal-700 dark:text-teal-300">Ready:</span> {r.words.toLocaleString()} words,{' '}
          {r.fromCache ? 'loaded from this browser' : r.cached ? 'downloaded and saved for next time' : 'downloaded (couldn’t save a copy)'}{' '}
          in {(r.ms / 1000).toFixed(1)} s.
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            Most common: <span className="font-mono">{r.sample.join(' ')}</span>
          </span>
        </span>
      );
    }
    case 'error':
      return <span className="text-rose-700 dark:text-rose-300">Couldn’t load the dictionary: {status.message}</span>;
  }
}

/** Picks the word list used by the (upcoming) word-matching features. */
export function DictionaryPanel() {
  const id = useId();
  const available = useDictionary((s) => s.available);
  const manifestError = useDictionary((s) => s.manifestError);
  const selectedId = useDictionary((s) => s.selectedId);
  const status = useDictionary((s) => s.status);
  const init = useDictionary((s) => s.init);
  const select = useDictionary((s) => s.select);

  useEffect(() => {
    void init();
  }, [init]);

  const selected = available?.find((d) => d.id === selectedId);

  return (
    <div className="space-y-2 text-sm">
      <h2 className="text-sm font-semibold">Dictionary</h2>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        A word list for counting the words each cipher word could be. It’s downloaded once and kept in this browser.
      </p>
      {manifestError ? (
        <p className="text-rose-700 dark:text-rose-300">{manifestError}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={id} className="sr-only">
            Dictionary
          </label>
          <select
            id={id}
            value={selectedId ?? ''}
            disabled={available === null}
            onChange={(e) => void select(e.target.value || null)}
            className="rounded-md border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">None</option>
            {available?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} — {d.words.toLocaleString()} words, {mb(d.bytes)}
              </option>
            ))}
          </select>
          {status.state === 'error' && selectedId && (
            <button
              type="button"
              onClick={() => void select(selectedId)}
              className="rounded-md border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Retry
            </button>
          )}
        </div>
      )}
      <div role="status" aria-live="polite">
        <StatusLine status={status} />
      </div>
      {selected && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Source:{' '}
          <a href={selected.source.url} className="underline hover:text-slate-700 dark:hover:text-slate-200">
            {selected.source.name}
          </a>{' '}
          ({selected.source.file}), {selected.source.license}.
        </p>
      )}
    </div>
  );
}
