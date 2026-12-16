import { useEffect, useRef, useState } from 'react';
import { toSymbols } from '../core/cipher.ts';
import { nextHintCost, wordPoints } from '../core/game.ts';
import type { WordShape } from '../core/patterns.ts';
import { useGame, useRound, useScore } from '../state/game.ts';
import { useMatches } from '../state/matches.ts';
import { usePuzzle } from '../state/store.ts';
import { BUTTON } from './ui.ts';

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
 *
 * In game mode it starts as a "?": one click reveals the count, and the list
 * behind the count is a second hint. Nothing hidden may show up in the
 * colour, tooltip or label either.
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
  const gameMode = useGame((s) => s.enabled);
  const reveal = useGame((s) => s.reveal);
  const round = useRound();
  const score = useScore();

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

  const level = gameMode ? (round.hints[shape.id] ?? 0) : 2;
  const solved = gameMode && score.solved.has(shape.id);
  const points = round.decoded ? null : wordPoints(shape, level);
  const nextCost = nextHintCost(shape, level);
  const cost = round.decoded ? '' : ` (−${nextCost} ${nextCost === 1 ? 'point' : 'points'})`;
  const showCount = level >= 1 && !solved;

  const tone = solved
    ? 'border-teal-600 bg-teal-600 font-semibold text-white dark:border-teal-500 dark:bg-teal-700'
    : !showCount
      ? 'border-amber-300 bg-amber-50 font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200'
      : count === 0
      ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
      : count === 1
        ? 'border-teal-300 bg-teal-50 font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200'
        : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300';
  const matching = `${count.toLocaleString()} matching ${count === 1 ? 'word' : 'words'}`;
  const label = solved
    ? `Solved${points === null ? '' : `: ${points} points`}`
    : !showCount
      ? `Hint for ${shape.id}: show how many words fit${cost}`
      : count === 0
        ? hasConflict
          ? 'No matching words, because two letters in this word share a guess'
          : 'No matching words in the dictionary'
        : level === 1
          ? `${matching}. Next hint: show the words${cost}`
          : `${matching}: ${top.slice(0, 5).join(', ')}${count > 5 ? '…' : ''}`;

  return (
    <span ref={wrapper} className="relative">
      <button
        ref={badge}
        type="button"
        onClick={(e) => {
          if (solved) return; // still a button, so keyboard focus isn't lost when the word is solved
          if (!showCount) {
            reveal(shape.id, 1);
            return;
          }
          const rect = e.currentTarget.getBoundingClientRect();
          setAlignRight(rect.left > window.innerWidth / 2);
          setOpenWord(isOpen ? null : posKey);
        }}
        title={label}
        aria-label={label}
        aria-expanded={showCount ? isOpen : undefined}
        aria-disabled={solved || undefined}
        className={`rounded-full border px-1.5 font-sans text-[11px] leading-4 tabular-nums ${solved ? 'cursor-default' : 'hover:brightness-95'} ${tone}`}
      >
        {solved
          ? `✓${points === null ? '' : ` +${points}`}`
          : !showCount
            ? '?'
            : count === 0 && hasConflict
              ? '0 · conflict'
              : count.toLocaleString()}
      </button>
      {isOpen && showCount && (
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
              : level === 1
                ? `${matching}. Seeing the most common ones is a second hint.`
                : count > top.length
                ? `The ${top.length} most common of ${count.toLocaleString()} matching words:`
                : `${count.toLocaleString()} matching ${count === 1 ? 'word' : 'words'}, most common first:`}
            {level === 2 && top.length > 0 && ' Click one to fill it in.'}
          </p>
          {level === 1 && count > 0 && (
            <button
              type="button"
              className={BUTTON}
              onClick={() => {
                reveal(shape.id, 2);
                badge.current?.focus(); // this button goes away
              }}
            >
              Show the words{cost}
            </button>
          )}
          {level === 2 && top.length > 0 && (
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
