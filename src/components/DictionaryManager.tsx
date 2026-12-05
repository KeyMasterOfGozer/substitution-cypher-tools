import { useEffect, useId, useRef, useState } from 'react';
import { DEFAULT_ALPHABET } from '../core/alphabet.ts';
import {
  BUILT_IN_VARIANTS,
  ENG,
  THORN,
  describeRules,
  normalizeRule,
  ruleProblems,
  type Rule,
  type Variant,
} from '../core/substitutions.ts';
import { baseSource, previewRules, type PreviewResult } from '../dictionary/client.ts';
import { newVariantId, useDictionary } from '../state/dictionary.ts';
import { RuleExceptions } from './RuleExceptions.tsx';
import { BUTTON, INPUT } from './ui.ts';

/** Letters that are hard to type, offered as insert buttons. */
const INSERTABLE = ['þ', 'ŋ'];
const PRESETS: Rule[] = [THORN, ENG];

/** A compact square button for the per-rule controls. */
const ICON_BUTTON = BUTTON.replace('px-3', 'px-2.5');

/** "A–Z, Þ" when all of A–Z is there, otherwise every letter. */
function describeLetters(letters: readonly string[]): string {
  const extras = letters.filter((l) => !DEFAULT_ALPHABET.includes(l));
  const hasAZ = DEFAULT_ALPHABET.every((l) => letters.includes(l));
  return hasAZ ? ['A–Z', ...extras].join(', ') : letters.join(' ');
}

function RulePreview({ preview, pending }: { preview: PreviewResult | null; pending: boolean }) {
  if (!preview) return <p className="text-xs text-slate-500 dark:text-slate-400">{pending ? 'Working…' : ' '}</p>;
  return (
    <div className={`space-y-1 text-xs text-slate-600 dark:text-slate-400 ${pending ? 'opacity-60' : ''}`}>
      <p>
        Changes <strong>{preview.changed.toLocaleString()}</strong> words
        {preview.merged > 0 && <>, {preview.merged.toLocaleString()} merged with an existing word</>}
        {preview.dropped > 0 && <>, {preview.dropped.toLocaleString()} removed (nothing left)</>}
        {preview.excepted > 0 && <>, {preview.excepted.toLocaleString()} left as they were by exceptions</>}
        {preview.extraSpellings > 0 && <> ({preview.extraSpellings.toLocaleString()} kept in both spellings)</>}.{' '}
        {preview.words.toLocaleString()} words in all. Letters: <span className="font-mono">{describeLetters(preview.letters)}</span>
      </p>
      {preview.examples.length > 0 && (
        <p className="font-mono">
          {preview.examples.map((e) => `${e.before} → ${e.after}`).join(' · ')}
        </p>
      )}
    </div>
  );
}

/** Edits one variant: name, base list and ordered rules. */
function VariantEditor({ initial, onDone }: { initial: Variant; onDone: () => void }) {
  const ids = useId();
  const available = useDictionary((s) => s.available) ?? [];
  const selectedId = useDictionary((s) => s.selectedId);
  const saveVariant = useDictionary((s) => s.saveVariant);
  const select = useDictionary((s) => s.select);

  const [name, setName] = useState(initial.name);
  const [baseId, setBaseId] = useState(initial.baseId);
  const [rules, setRules] = useState<Rule[]>(initial.rules);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  /** Rules whose exceptions panel is open, by index (closed whenever rules move). */
  const [openExceptions, setOpenExceptions] = useState<ReadonlySet<number>>(new Set());
  /** The rule field that last had focus, for the insert-letter buttons. */
  const lastField = useRef<{ index: number; side: 'from' | 'to' } | null>(null);

  const problems = ruleProblems(rules);
  const base = available.find((d) => d.id === baseId);
  const canSave = name.trim() !== '' && rules.length > 0 && problems.length === 0 && base !== undefined;

  // Preview what the rules do, shortly after the user stops typing.
  const rulesKey = JSON.stringify(rules.map(normalizeRule));
  useEffect(() => {
    if (!base || rules.length === 0 || problems.length > 0) {
      setPreview(null);
      setPending(false);
      return;
    }
    let cancelled = false;
    setPending(true);
    const timer = setTimeout(() => {
      previewRules(baseSource(base), JSON.parse(rulesKey) as Rule[])
        .then((result) => {
          if (cancelled) return;
          setPreview(result);
          setPreviewError(null);
        })
        .catch((error: unknown) => {
          if (!cancelled) setPreviewError(error instanceof Error ? error.message : String(error));
        })
        .finally(() => {
          if (!cancelled) setPending(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // `rules` itself is left out on purpose: rulesKey changes exactly when the normalized rules do.
  }, [base, rulesKey, problems.length]);

  const updateRule = (index: number, side: 'from' | 'to', value: string) =>
    setRules((rs) => rs.map((r, i) => (i === index ? { ...r, [side]: value } : r)));
  const moveRule = (index: number, delta: number) => {
    setOpenExceptions(new Set());
    setRules((rs) => {
      const next = [...rs];
      const [rule] = next.splice(index, 1);
      next.splice(index + delta, 0, rule!);
      return next;
    });
  };
  const toggleExceptions = (index: number) =>
    setOpenExceptions((open) => {
      const next = new Set(open);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  const insertLetter = (letter: string) => {
    const target = lastField.current ?? { index: rules.length - 1, side: 'to' as const };
    if (!rules[target.index]) return;
    updateRule(target.index, target.side, rules[target.index]![target.side] + letter);
    document.getElementById(`${ids}-${target.index}-${target.side}`)?.focus();
  };

  return (
    <form
      className="space-y-3 rounded-md border border-slate-200 p-3 dark:border-slate-700"
      onSubmit={(e) => {
        e.preventDefault();
        if (!canSave) return;
        saveVariant({ id: initial.id, name, baseId, rules });
        if (selectedId !== initial.id) void select(initial.id, { addLetters: true });
        onDone();
      }}
    >
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium">
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. English with thorn"
            className={`${INPUT} w-64 text-sm font-normal`}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          Based on
          <select
            value={baseId}
            onChange={(e) => setBaseId(e.target.value)}
            className={`${INPUT} text-sm font-normal`}
          >
            {available.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-xs font-medium">Substitutions, applied in order to every word</legend>
        {rules.map((rule, index) => {
          const ruleProblems = problems.filter((p) => p.index === index);
          const ruleProblem = ruleProblems[0];
          const exceptionCount = rule.except?.filter((e) => e.trim() !== '').length ?? 0;
          return (
            <div key={index} className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id={`${ids}-${index}-from`}
                  value={rule.from}
                  onChange={(e) => updateRule(index, 'from', e.target.value)}
                  onFocus={() => (lastField.current = { index, side: 'from' })}
                  aria-label={`Rule ${index + 1}: replace`}
                  aria-invalid={ruleProblem ? true : undefined}
                  placeholder="th"
                  spellCheck={false}
                  autoComplete="off"
                  className={`${INPUT} w-16 font-mono sm:w-24`}
                />
                <span aria-hidden="true">→</span>
                <input
                  id={`${ids}-${index}-to`}
                  value={rule.to}
                  onChange={(e) => updateRule(index, 'to', e.target.value)}
                  onFocus={() => (lastField.current = { index, side: 'to' })}
                  aria-label={`Rule ${index + 1}: with`}
                  aria-invalid={ruleProblem ? true : undefined}
                  placeholder="þ"
                  spellCheck={false}
                  autoComplete="off"
                  className={`${INPUT} w-16 font-mono sm:w-24`}
                />
                <button
                  type="button"
                  className={ICON_BUTTON}
                  onClick={() => moveRule(index, -1)}
                  disabled={index === 0}
                  aria-label={`Move rule ${index + 1} up`}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className={ICON_BUTTON}
                  onClick={() => moveRule(index, 1)}
                  disabled={index === rules.length - 1}
                  aria-label={`Move rule ${index + 1} down`}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className={ICON_BUTTON}
                  onClick={() => {
                    setOpenExceptions(new Set());
                    setRules((rs) => rs.filter((_, i) => i !== index));
                  }}
                  aria-label={`Remove rule ${index + 1}`}
                >
                  ×
                </button>
                <button
                  type="button"
                  className={ICON_BUTTON}
                  aria-expanded={openExceptions.has(index)}
                  onClick={() => toggleExceptions(index)}
                >
                  Exceptions{exceptionCount > 0 && ` (${exceptionCount}${rule.keepBoth ? ', both kept' : ''})`}
                </button>
              </div>
              {ruleProblems.map((p) => (
                <p key={p.message} className="text-xs text-rose-700 dark:text-rose-300">
                  {p.message}
                </p>
              ))}
              {openExceptions.has(index) && (
                <RuleExceptions
                  rule={rule}
                  rulesUpTo={rules.slice(0, index + 1)}
                  base={base}
                  onChange={(next) => setRules((rs) => rs.map((r, i) => (i === index ? next : r)))}
                />
              )}
            </div>
          );
        })}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={BUTTON} onClick={() => setRules((rs) => [...rs, { from: '', to: '' }])}>
            Add rule
          </button>
          {PRESETS.filter((p) => !rules.some((r) => normalizeRule(r).from === p.from)).map((preset) => (
            <button
              key={preset.from}
              type="button"
              className={BUTTON}
              onClick={() => setRules((rs) => [...rs, preset])}
            >
              + <span className="font-mono">{describeRules([preset])}</span>
            </button>
          ))}
          <span className="text-xs text-slate-500 dark:text-slate-400">Insert:</span>
          {INSERTABLE.map((letter) => (
            <button
              key={letter}
              type="button"
              className={BUTTON}
              // Keep focus (and so the target field) in the rule input.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertLetter(letter)}
              aria-label={`Insert ${letter}`}
            >
              <span className="font-mono">{letter}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div role="status" aria-live="polite">
        {previewError ? (
          <p className="text-xs text-rose-700 dark:text-rose-300">Couldn’t preview: {previewError}</p>
        ) : (
          <RulePreview preview={preview} pending={pending} />
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={!canSave}
          className={`${BUTTON} border-teal-700 bg-teal-700 text-white hover:bg-teal-800 disabled:hover:bg-teal-700 dark:border-teal-600 dark:bg-teal-700 dark:hover:bg-teal-600 dark:disabled:hover:bg-teal-700`}
        >
          Save and use
        </button>
        <button type="button" className={BUTTON} onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Lists, creates, edits and deletes substitution variants. */
export function DictionaryManager() {
  const available = useDictionary((s) => s.available);
  const custom = useDictionary((s) => s.custom);
  const selectedId = useDictionary((s) => s.selectedId);
  const select = useDictionary((s) => s.select);
  const deleteVariant = useDictionary((s) => s.deleteVariant);
  const [editing, setEditing] = useState<Variant | null>(null);

  if (!available || available.length === 0) return null;
  const baseName = (id: string) => available.find((d) => d.id === id)?.name ?? id;
  const variants = [...BUILT_IN_VARIANTS, ...custom].filter((v) => available.some((d) => d.id === v.baseId));

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold">Substitution variants</h3>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        A variant rewrites every word of a word list, for ciphers that use letters such as þ for “th”. Variants are made
        in your browser in about a second and saved here.
      </p>
      <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {variants.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <div className="min-w-0">
              <p className="font-medium">
                {v.name}
                {v.builtIn && <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">built in</span>}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono">{describeRules(v.rules)}</span> · from {baseName(v.baseId)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={BUTTON}
                disabled={selectedId === v.id}
                onClick={() => void select(v.id, { addLetters: true })}
              >
                {selectedId === v.id ? 'In use' : 'Use'}
              </button>
              {!v.builtIn && (
                <button type="button" className={BUTTON} onClick={() => setEditing(v)}>
                  Edit
                </button>
              )}
              <button
                type="button"
                className={BUTTON}
                onClick={() => setEditing({ id: newVariantId(), name: `${v.name} (copy)`, baseId: v.baseId, rules: v.rules })}
              >
                Copy
              </button>
              {!v.builtIn && (
                <button
                  type="button"
                  className={BUTTON}
                  onClick={() => {
                    if (!window.confirm(`Delete “${v.name}”?`)) return;
                    if (editing?.id === v.id) setEditing(null);
                    deleteVariant(v.id);
                  }}
                >
                  Delete
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {editing ? (
        <VariantEditor key={editing.id} initial={editing} onDone={() => setEditing(null)} />
      ) : (
        <button
          type="button"
          className={BUTTON}
          onClick={() => setEditing({ id: newVariantId(), name: '', baseId: available[0]!.id, rules: [THORN] })}
        >
          New variant
        </button>
      )}
    </div>
  );
}
