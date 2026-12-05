import { useEffect, useId, useState } from 'react';
import { describeRules } from '../core/substitutions.ts';
import { exportDictionary } from '../dictionary/client.ts';
import {
  dictionaryChoices,
  selectedChoice,
  specFor,
  useDictionary,
  type DictionaryChoice,
  type DictionaryStatus,
} from '../state/dictionary.ts';
import { DictionaryManager } from './DictionaryManager.tsx';
import { BUTTON } from './ui.ts';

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
          {
            {
              cache: 'Checking saved copy…',
              download: 'Downloading…',
              parse: 'Reading words…',
              transform: 'Applying substitutions…',
              index: 'Indexing words by pattern…',
            }[phase]
          }
        </span>
      );
    }
    case 'ready': {
      const r = status.result;
      return (
        <span>
          <span className="font-medium text-teal-700 dark:text-teal-300">Ready:</span> {r.words.toLocaleString()} words
          {r.changed > 0 && <> ({r.changed.toLocaleString()} rewritten by the substitutions)</>},{' '}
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

/** Saves the dictionary's words as a text file. */
async function download(choice: DictionaryChoice) {
  const text = await exportDictionary(specFor(choice));
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  const slug = choice.variant
    ? choice.name.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
    : '';
  link.download = `${slug || choice.id}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Picks the word list (or substitution variant) used for word matching. */
export function DictionaryPanel() {
  const id = useId();
  const available = useDictionary((s) => s.available);
  const custom = useDictionary((s) => s.custom);
  const manifestError = useDictionary((s) => s.manifestError);
  const selectedId = useDictionary((s) => s.selectedId);
  const status = useDictionary((s) => s.status);
  const init = useDictionary((s) => s.init);
  const select = useDictionary((s) => s.select);
  const [managing, setManaging] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    void init();
  }, [init]);

  const choices = dictionaryChoices(available, custom);
  const bases = choices.filter((c) => !c.variant);
  const variants = choices.filter((c) => c.variant);
  const selected = selectedChoice({ available, custom, selectedId });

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
            onChange={(e) => void select(e.target.value || null, { addLetters: true })}
            className="max-w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">None</option>
            <optgroup label="Word lists">
              {bases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — {c.base.words.toLocaleString()} words, {mb(c.base.bytes)}
                </option>
              ))}
            </optgroup>
            {variants.length > 0 && (
              <optgroup label="With substitutions">
                {variants.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({describeRules(c.variant!.rules)})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          {status.state === 'error' && selectedId && (
            <button type="button" className={BUTTON} onClick={() => void select(selectedId)}>
              Retry
            </button>
          )}
          {status.state === 'ready' && selected && (
            <button
              type="button"
              className={BUTTON}
              onClick={() => {
                setDownloadError(null);
                download(selected).catch((error: unknown) =>
                  setDownloadError(error instanceof Error ? error.message : String(error)),
                );
              }}
            >
              Download list
            </button>
          )}
          {available !== null && available.length > 0 && (
            <button type="button" className={BUTTON} aria-expanded={managing} onClick={() => setManaging((m) => !m)}>
              {managing ? 'Close substitutions' : 'Substitutions…'}
            </button>
          )}
        </div>
      )}
      <div role="status" aria-live="polite">
        <StatusLine status={status} />
        {downloadError && <p className="text-rose-700 dark:text-rose-300">Couldn’t download: {downloadError}</p>}
      </div>
      {selected && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {selected.variant && (
            <>
              Substitutions: <span className="font-mono">{describeRules(selected.variant.rules)}</span>, applied to{' '}
              {selected.base.name}.{' '}
            </>
          )}
          Source:{' '}
          <a href={selected.base.source.url} className="underline hover:text-slate-700 dark:hover:text-slate-200">
            {selected.base.source.name}
          </a>{' '}
          ({selected.base.source.file}), {selected.base.source.license}.
        </p>
      )}
      {managing && (
        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <DictionaryManager />
        </div>
      )}
    </div>
  );
}
