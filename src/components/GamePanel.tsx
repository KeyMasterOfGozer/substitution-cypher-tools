import { useId } from 'react';
import { SCORING } from '../core/game.ts';
import { useDictionary } from '../state/dictionary.ts';
import { useGame, useRound, useScore } from '../state/game.ts';
import { BUTTON } from './ui.ts';

const { perLetter, oneLetter, percentLeft } = SCORING;

/** Turns game mode on or off, with its rules. */
export function GameSetting() {
  const id = useId();
  const enabled = useGame((s) => s.enabled);
  const setEnabled = useGame((s) => s.setEnabled);
  return (
    <div className="space-y-2 text-sm">
      <h3 className="text-sm font-semibold">Game mode</h3>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          aria-describedby={id}
          className="accent-teal-600"
        />
        Hide the match counts and keep score
      </label>
      <p id={id} className="text-xs text-slate-500 dark:text-slate-400">
        Each word’s match count is hidden behind a <strong>?</strong> until you take a hint. Decode is off.
      </p>
      <details className="text-xs text-slate-600 dark:text-slate-300">
        <summary className="cursor-pointer select-none font-medium">How scoring works</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            A solved word is worth {perLetter} points for each letter after the first ({oneLetter} for a one-letter
            word). A repeated word counts once.
          </li>
          <li>
            First hint on a word, its match count: {percentLeft[0] - percentLeft[1]}% of that word’s points. Second
            hint, the matching words: another {percentLeft[1] - percentLeft[2]}%.
          </li>
          <li>
            The tool doesn’t know the answer, so a word counts as solved when it’s filled in and reads as a dictionary
            word. Change a guess and the points go too.
          </li>
          <li>
            Very short or uncommon words, and names, score once the whole puzzle is finished, because almost any two or
            three letters are in the dictionary.
          </li>
          <li>Hints aren’t given back by Undo, or by turning game mode off and on.</li>
        </ul>
      </details>
    </div>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The score, hints used and what's left, shown above the puzzle in game mode. */
export function Scoreboard() {
  const enabled = useGame((s) => s.enabled);
  const restart = useGame((s) => s.restart);
  const { decoded } = useRound();
  const s = useScore();
  const ready = useDictionary((d) => d.status.state === 'ready');
  if (!enabled) return null;

  let note: string | null = null;
  if (!ready) note = 'Choose a dictionary under Configuration to play.';
  else if (decoded) note = 'This puzzle was decoded automatically, so it doesn’t score. Start over to play it.';
  else if (s.complete) 
    note =
      s.unsure.length === 0
        ? 'Puzzle complete! Every word is in the dictionary.'
        : `Puzzle complete! Worth a second look, as uncommon words or names: ${s.unsure.join(', ')}.`;
  else if (s.allGuessed)
    note = `Every letter is guessed, but ${plural(s.unknown, 'word')} ${s.unknown === 1 ? 'isn’t' : 'aren’t'} in the dictionary, so something may be off.`;
  else if (s.waiting > 0)
    note = `${plural(s.waiting, 'filled-in word')} not scored yet: short, uncommon or not a word. Right ones score when the puzzle is finished.`;

  return (
    <section
      aria-label="Score"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4 text-sm ${
        ready && s.complete && !decoded
          ? 'border-teal-400 bg-teal-50 dark:border-teal-700 dark:bg-teal-950/60'
          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/50'
      }`}
    >
      <div role="status" aria-live="polite" className="space-y-0.5">
        {ready && !decoded && (
          <p>
            <span className="text-lg font-bold tabular-nums">{s.score}</span>{' '}
            <span className="text-slate-600 dark:text-slate-300">of {s.possible} points</span>
            <span className="ml-3 text-xs text-slate-500 dark:text-slate-400">
              {s.countHints === 0
                ? 'No hints used'
                : `Hints: ${plural(s.countHints, 'count')}${s.listHints > 0 ? `, ${plural(s.listHints, 'word list')}` : ''} (−${s.hintCost} points)`}
            </span>
          </p>
        )}
        {note && <p className="text-xs text-slate-600 dark:text-slate-300">{note}</p>}
      </div>
      <button type="button" className={BUTTON} onClick={restart} title="Clear the guesses, hints and score for this puzzle (can’t be undone)">
        Start over
      </button>
    </section>
  );
}
