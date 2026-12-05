import { useEffect, useRef, useState } from 'react';
import { toSymbols } from '../core/cipher.ts';
import type { WordShape } from '../core/patterns.ts';
import { useMatches } from '../state/matches.ts';
import { usePuzzle } from '../state/store.ts';

/** The guesses that turn the cipher word into `word` (matches always line up letter for letter). */
function guessesFor(shape: WordShape, word: string): Record<string, string> {
  const letters = toSymbols(word);
  const guesses: Record<string, string> = {};
  shape.ciphers.forEach((cipher, i) => {
    if (cipher !== null && letters[i]) guesses[cipher] = letters[i]!;
  });
  return guesses;
}

/**
 * The number of dictionary words a cipher word could still be, as a small
 * button under the word. Clicking it lists the matches, most frequent first.
 */
export function MatchBadge({ shape, posKey }: { shape: WordShape; posKey: string }) {
  const result = useMatches((s) => s.results[shape.id]);
  const isOpen = useMatches((s) => s.openWord === posKey);
  const setOpenWord = useMatches((s) => s.setOpenWord);
  const hasConflict = usePuzzle((s) => shape.ciphers.some((c) => c !== null && s.conflicted.has(c)));
  const setGuesses = usePuzzle((s) => s.setGuesses);
  const wrapper = useRef<HTMLSpanElement>(null);
  const badge = useRef<HTMLButtonElement>(null);
  const [alignRight, setAlignRight] = useState(false);

  // Close on Escape or a click elsewhere.
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setOpenWord(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenWord(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, setOpenWord]);

  if (!result) return null;
  const { count, top } = result;

  const tone =
    count === 0
      ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
      : count === 1
        ? 'border-teal-300 bg-teal-50 font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200'
        : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300';
  const label =
    count === 0
      ? hasConflict
        ? 'No matching words, because two letters in this word share a guess'
        : 'No matching words in the dictionary'
      : `${count.toLocaleString()} matching ${count === 1 ? 'word' : 'words'}: ${top.slice(0, 5).join(', ')}${count > 5 ? '…' : ''}`;

  return (
    <span ref={wrapper} className="relative">
      <button
        ref={badge}
        type="button"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setAlignRight(rect.left > window.innerWidth / 2);
          setOpenWord(isOpen ? null : posKey);
        }}
        title={label}
        aria-label={label}
        aria-expanded={isOpen}
        className={`rounded-full border px-1.5 font-sans text-[11px] leading-4 tabular-nums hover:brightness-95 ${tone}`}
      >
        {count === 0 && hasConflict ? '0 · conflict' : count.toLocaleString()}
      </button>
      {isOpen && (
        <div
          role="dialog"
          aria-label={`Words matching ${shape.id}`}
          className={`absolute top-6 z-20 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-slate-200 bg-white p-3 text-left font-sans shadow-lg dark:border-slate-700 dark:bg-slate-900 ${
            alignRight ? 'right-0' : 'left-0'
          }`}
        >
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
            {count === 0
              ? hasConflict
                ? 'No words fit: two cipher letters in this word have the same guess.'
                : 'No dictionary word fits this word with the current guesses.'
              : count > top.length
                ? `The ${top.length} most common of ${count.toLocaleString()} matching words:`
                : `${count.toLocaleString()} matching ${count === 1 ? 'word' : 'words'}, most common first:`}
            {top.length > 0 && ' Click one to fill it in.'}
          </p>
          {top.length > 0 && (
            <ul className="-mx-1 flex max-h-60 flex-wrap gap-y-0.5 overflow-y-auto font-mono text-sm">
              {top.map((word) => (
                <li key={word}>
                  <button
                    type="button"
                    onClick={() => {
                      setGuesses(guessesFor(shape, word));
                      setOpenWord(null);
                      // The list (and this button) goes away; keep keyboard focus nearby.
                      badge.current?.focus();
                    }}
                    aria-label={`Fill in ${word}`}
                    className="rounded px-1 hover:bg-teal-100 hover:text-teal-900 focus:bg-teal-100 focus:text-teal-900 focus:outline-none dark:hover:bg-teal-900 dark:hover:text-teal-100 dark:focus:bg-teal-900 dark:focus:text-teal-100"
                  >
                    {word}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </span>
  );
}
