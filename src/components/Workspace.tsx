import type { Cell, LetterCell, ParsedCiphertext, Word } from '../core/cipher.ts';
import { readTypedLetter } from '../core/key.ts';
import { usePuzzle } from '../state/store.ts';

/**
 * Shared sizing so letter cells and punctuation cells line up:
 * every cell is a column with a box-height top row and a letter row below.
 */
const BOX = 'h-10 w-8 sm:h-11 sm:w-9';
const LETTER_ROW = 'h-6 leading-6';

function CellView({ cell }: { cell: Cell }) {
  if (cell.kind === 'other') {
    return (
      <span className="flex flex-col items-center" aria-hidden="true">
        <span className={`${BOX} w-auto`} />
        <span className={`${LETTER_ROW} px-0.5 text-slate-500 dark:text-slate-400`}>{cell.char}</span>
      </span>
    );
  }

  return <LetterCellView cell={cell} />;
}

function LetterCellView({ cell }: { cell: LetterCell }) {
  // Each box subscribes only to its own cipher letter's guess, so a guess
  // re-renders just the boxes that share that letter.
  const guess = usePuzzle((s) => s.key[cell.cipher] ?? '');
  const setGuess = usePuzzle((s) => s.setGuess);
  const clearGuess = usePuzzle((s) => s.clearGuess);

  return (
    <span className="flex flex-col items-center">
      <input
        type="text"
        value={guess}
        onChange={(e) => {
          const letter = readTypedLetter(guess, e.target.value);
          if (letter === null) return; // not a letter: keep the old value
          if (letter === '') clearGuess(cell.cipher);
          else setGuess(cell.cipher, letter);
          // Keep the letter selected so the next keystroke replaces it.
          const input = e.target;
          requestAnimationFrame(() => input.select());
        }}
        onKeyDown={(e) => {
          if (e.key === 'Backspace' || e.key === 'Delete') {
            e.preventDefault();
            clearGuess(cell.cipher);
          }
        }}
        onFocus={(e) => e.target.select()}
        onClick={(e) => e.currentTarget.select()}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        aria-label={`Solution for cipher letter ${cell.cipher}, letter ${cell.letterIndex + 1}`}
        data-letter-index={cell.letterIndex}
        className={`${BOX} rounded border border-slate-300 bg-white text-center font-mono text-lg font-semibold uppercase text-teal-700 caret-transparent focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/40 dark:border-slate-600 dark:bg-slate-900 dark:text-teal-300`}
      />
      <span className={`${LETTER_ROW} font-mono text-slate-600 dark:text-slate-400`}>{cell.cipher}</span>
    </span>
  );
}

function WordView({ word }: { word: Word }) {
  // Words wrap as a unit; a word wider than the whole workspace wraps inside itself.
  return (
    <span className="inline-flex max-w-full flex-wrap gap-0.5">
      {word.cells.map((cell, i) => (
        <CellView key={i} cell={cell} />
      ))}
    </span>
  );
}

export function Workspace({ parsed }: { parsed: ParsedCiphertext }) {
  return (
    <div className="space-y-6 font-mono">
      {parsed.lines.map((line, i) =>
        line.words.length === 0 ? (
          <div key={i} className="h-6" aria-hidden="true" />
        ) : (
          <div key={i} className="flex flex-wrap gap-x-4 gap-y-3 sm:gap-x-5">
            {line.words.map((word, j) => (
              <WordView key={j} word={word} />
            ))}
          </div>
        ),
      )}
    </div>
  );
}
