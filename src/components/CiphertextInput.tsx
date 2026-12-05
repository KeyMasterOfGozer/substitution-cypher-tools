import { useId } from 'react';

/** A short sample puzzle (an original sentence under a random key). */
const EXAMPLE =
  'XVXJH ZOIGM NQB Q BPOVXJ OPSPST,\nWGY YNX JQPS BYPOO TXYB HIG UXY. 2 IGY IR 3 EXIEOX QTJXX!';

interface Props {
  value: string;
  onChange: (value: string) => void;
  onBuild: () => void;
}

export function CiphertextInput({ value, onChange, onBuild }: Props) {
  const id = useId();
  const canBuild = value.trim() !== '';

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (canBuild) onBuild();
      }}
    >
      <label htmlFor={id} className="block text-sm font-medium">
        Ciphertext
      </label>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && canBuild) {
            e.preventDefault();
            onBuild();
          }
        }}
        rows={4}
        spellCheck={false}
        autoCapitalize="characters"
        placeholder="Paste or type the cipher text here"
        className="block w-full resize-y rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-base shadow-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/30 dark:border-slate-700 dark:bg-slate-900"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={!canBuild}
          className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Build workspace
        </button>
        <button
          type="button"
          onClick={() => onChange(EXAMPLE)}
          className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          Load example
        </button>
        <span className="text-xs text-slate-500 dark:text-slate-400">or press Ctrl/⌘ + Enter</span>
      </div>
    </form>
  );
}
