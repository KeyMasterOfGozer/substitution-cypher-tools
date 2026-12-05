import { useId, useState } from 'react';
import { normalizeRule, type Rule, type Suggestion } from '../core/substitutions.ts';
import type { DictionaryInfo } from '../core/wordlist.ts';
import { baseSource, suggestExceptionsFor, type SuggestionsResult } from '../dictionary/client.ts';
import { BUTTON, INPUT } from './ui.ts';

const SMALL_BUTTON = BUTTON.replace('px-3 py-1.5 text-sm', 'px-2 py-1 text-xs');

function SuggestionGroup({
  title,
  hint,
  items,
  selected,
  toggle,
}: {
  title: string;
  hint: string;
  items: Suggestion[];
  selected: ReadonlySet<string>;
  toggle: (word: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium">
        {title} <span className="font-normal text-slate-500 dark:text-slate-400">({items.length}) — {hint}</span>
      </p>
      <ul className="flex max-h-48 flex-wrap gap-x-3 gap-y-1 overflow-y-auto rounded border border-slate-200 p-2 dark:border-slate-700">
        {items.map((s) => (
          <li key={s.word}>
            <label className="flex items-center gap-1 font-mono text-xs" title={`Used ${s.count.toLocaleString()} times`}>
              <input type="checkbox" checked={selected.has(s.word)} onChange={() => toggle(s.word)} />
              {s.parts[0]}
              <span className="text-slate-400" aria-label="plus">
                |
              </span>
              {s.parts[1]}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Edits one rule's exceptions: words (or parts of words) the rule leaves
 * alone, whether to keep both spellings, and suggested compound words.
 */
export function RuleExceptions({
  rule,
  rulesUpTo,
  base,
  onChange,
}: {
  rule: Rule;
  /** This rule and the ones before it (suggestions apply the earlier ones first). */
  rulesUpTo: Rule[];
  base: DictionaryInfo | undefined;
  onChange: (rule: Rule) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState('');
  const [suggestions, setSuggestions] = useState<SuggestionsResult | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const from = normalizeRule(rule).from;
  const except = rule.except ?? [];
  const covered = new Set(normalizeRule(rule).except ?? []);

  const addExceptions = (words: string[]) => {
    const next = [...except, ...words.filter((w) => !covered.has(w))];
    onChange({ ...rule, except: next });
  };
  const toggle = (word: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(word)) next.delete(word);
      else next.add(word);
      return next;
    });
  // Hide suggestions that have since been added.
  const visible = suggestions && {
    likely: suggestions.likely.filter((s) => !covered.has(s.word)),
    possible: suggestions.possible.filter((s) => !covered.has(s.word)),
  };
  const selectedCount = [...selected].filter((w) => !covered.has(w)).length;

  return (
    <div className="ml-2 space-y-3 border-l-2 border-slate-200 pl-3 dark:border-slate-700">
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Words, or parts of words, where <span className="font-mono">{from || '…'}</span> is left alone. For example{' '}
        <span className="font-mono">lighthouse</span> keeps its th, and <span className="font-mono">thouse</span> covers
        lighthouse, boathouse and outhouse.
      </p>

      {except.length > 0 && (
        <ul className="flex flex-wrap gap-1" aria-label="Exceptions">
          {except.map((e) => (
            <li
              key={e}
              className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2 py-0.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              {e}
              <button
                type="button"
                onClick={() => onChange({ ...rule, except: except.filter((x) => x !== e) })}
                className="rounded-full px-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                aria-label={`Remove exception ${e}`}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="sr-only">
          Add exceptions
        </label>
        <input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addExceptions(draft.split(/[\s,]+/).map((w) => w.trim().toLowerCase()).filter(Boolean));
              setDraft('');
            }
          }}
          placeholder="e.g. lighthouse"
          spellCheck={false}
          autoComplete="off"
          className={`${INPUT} w-44 font-mono text-sm`}
        />
        <button
          type="button"
          className={SMALL_BUTTON}
          disabled={draft.trim() === ''}
          onClick={() => {
            addExceptions(draft.split(/[\s,]+/).map((w) => w.trim().toLowerCase()).filter(Boolean));
            setDraft('');
          }}
        >
          Add
        </button>
        <button
          type="button"
          className={SMALL_BUTTON}
          disabled={!base || from.length < 2 || loading}
          title={from.length < 2 ? 'Suggestions need at least two letters to replace' : undefined}
          onClick={() => {
            if (!base) return;
            setLoading(true);
            setError(null);
            suggestExceptionsFor(baseSource(base), rulesUpTo.map(normalizeRule))
              .then((result) => {
                setSuggestions(result);
                setSelected(new Set());
              })
              .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
              .finally(() => setLoading(false));
          }}
        >
          {loading ? 'Looking…' : suggestions ? 'Suggest again' : 'Suggest compound words'}
        </button>
      </div>

      <label className="flex items-start gap-1.5 text-xs">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={rule.keepBoth ?? false}
          onChange={(e) => onChange({ ...rule, keepBoth: e.target.checked })}
        />
        <span>
          Keep both spellings for these words, so either matches (<span className="font-mono">lighthouse</span> and{' '}
          <span className="font-mono">lighþouse</span>). Safer when you’re not sure how the puzzle was written.
        </span>
      </label>

      {error && <p className="text-xs text-rose-700 dark:text-rose-300">Couldn’t suggest: {error}</p>}
      {visible && (
        <div className="space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Words that split, inside <span className="font-mono">{from}</span>, into two common words. That’s only a
            hint (fat|her isn’t a compound), so tick the real ones. Most common first.
          </p>
          {visible.likely.length === 0 && visible.possible.length === 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-400">No suggestions.</p>
          )}
          <SuggestionGroup
            title="Likely"
            hint="both parts 4+ letters"
            items={visible.likely}
            selected={selected}
            toggle={toggle}
          />
          <SuggestionGroup
            title="Less likely"
            hint="a 3-letter part; often not a compound"
            items={visible.possible}
            selected={selected}
            toggle={toggle}
          />
          {(visible.likely.length > 0 || visible.possible.length > 0) && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={SMALL_BUTTON}
                disabled={visible.likely.length === 0}
                onClick={() => setSelected((s) => new Set([...s, ...visible.likely.map((x) => x.word)]))}
              >
                Tick all likely
              </button>
              <button
                type="button"
                className={SMALL_BUTTON}
                disabled={selectedCount === 0}
                onClick={() => setSelected(new Set())}
              >
                Untick all
              </button>
              <button
                type="button"
                className={`${SMALL_BUTTON} border-teal-700 bg-teal-700 text-white hover:bg-teal-800 disabled:hover:bg-teal-700 dark:border-teal-600 dark:bg-teal-700 dark:hover:bg-teal-600`}
                disabled={selectedCount === 0}
                onClick={() => {
                  addExceptions([...selected]);
                  setSelected(new Set());
                }}
              >
                Add {selectedCount || ''} as exceptions
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
