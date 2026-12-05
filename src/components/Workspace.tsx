import { useMemo } from 'react';
import type { Cell, LetterCell, ParsedCiphertext, Word } from '../core/cipher.ts';
import { readTypedLetter } from '../core/key.ts';
import { nextEmptyIndex, stepIndex } from '../core/navigation.ts';
import { shapeOfWord, type WordShape } from '../core/patterns.ts';
import { selectFocusedCipher, usePuzzle } from '../state/store.ts';
import { MatchBadge } from './WordMatches.tsx';

/**
 * Shared sizing so letter cells and punctuation cells line up:
 * every cell is a column with a box-height top row and a letter row below.
 */
const BOX = 'h-10 w-8 sm:h-11 sm:w-9';
const LETTER_ROW = 'h-6 leading-6';

const BOX_SELECTOR = 'input[data-letter-index]';

function boxAt(index: number): HTMLInputElement | null {
  return document.querySelector<HTMLInputElement>(`input[data-letter-index="${index}"]`);
}

export function focusBox(index: number | null) {
  if (index !== null) boxAt(index)?.focus();
}

/**
 * Guesses `letter` for the box at `index`, then moves focus to the next box
 * whose cipher letter has no guess. Shared by typing and the on-screen keyboard.
 */
export function guessAt(index: number, letter: string) {
  const { parsed, setGuess } = usePuzzle.getState();
  const cipher = parsed.letterCiphers[index];
  if (cipher === undefined) return;
  setGuess(cipher, letter);
  const { key } = usePuzzle.getState();
  const next = nextEmptyIndex(parsed.letterCiphers, key, index);
  if (next !== null) {
    focusBox(next);
  } else {
    // Everything is guessed: stay here, letter selected for replacing.
    const input = boxAt(index);
    requestAnimationFrame(() => input?.select());
  }
}

/** Moves focus `delta` boxes from `index`. */
export function moveFocus(index: number, delta: number) {
  focusBox(stepIndex(usePuzzle.getState().parsed.letterCount, index, delta));
}

/**
 * Finds the box visually above (dir = -1) or below (dir = 1) `from`: the
 * nearest row of boxes in that direction, then the box closest horizontally.
 */
function verticalNeighbor(from: HTMLElement, dir: 1 | -1): HTMLInputElement | null {
  const rect = from.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const boxes = Array.from(document.querySelectorAll<HTMLInputElement>(BOX_SELECTOR)).map((el) => {
    const r = el.getBoundingClientRect();
    return { el, x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });

  let rowY: number | null = null;
  for (const b of boxes) {
    const distance = (b.y - cy) * dir;
    if (distance > rect.height / 2 && (rowY === null || distance < (rowY - cy) * dir)) rowY = b.y;
  }
  if (rowY === null) return null;

  let best: { el: HTMLInputElement; dx: number } | null = null;
  for (const b of boxes) {
    if (Math.abs(b.y - rowY) > rect.height / 2) continue;
    const dx = Math.abs(b.x - cx);
    if (best === null || dx < best.dx) best = { el: b.el, dx };
  }
  return best?.el ?? null;
}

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
  // Each box subscribes only to its own cipher letter's state, so a change
  // re-renders just the boxes that share that letter.
  const guess = usePuzzle((s) => s.key[cell.cipher] ?? '');
  const sameAsFocused = usePuzzle((s) => selectFocusedCipher(s) === cell.cipher);
  const inConflict = usePuzzle((s) => s.conflicted.has(cell.cipher));
  const clearGuess = usePuzzle((s) => s.clearGuess);
  const setFocusedIndex = usePuzzle((s) => s.setFocusedIndex);

  const index = cell.letterIndex;
  const moveBy = (delta: number) => moveFocus(index, delta);

  return (
    <span className="flex flex-col items-center">
      <input
        type="text"
        value={guess}
        onChange={(e) => {
          const letter = readTypedLetter(guess, e.target.value);
          if (letter === null) return; // not a letter: keep the old value
          if (letter === '') clearGuess(cell.cipher);
          else guessAt(index, letter);
        }}
        onKeyDown={(e) => {
          switch (e.key) {
            case 'Backspace':
              e.preventDefault();
              if (guess) clearGuess(cell.cipher);
              else moveBy(-1);
              break;
            case 'Delete':
              e.preventDefault();
              clearGuess(cell.cipher);
              break;
            case 'ArrowLeft':
              e.preventDefault();
              moveBy(-1);
              break;
            case 'ArrowRight':
            case ' ':
              e.preventDefault();
              moveBy(1);
              break;
            case 'ArrowUp':
            case 'ArrowDown': {
              e.preventDefault();
              verticalNeighbor(e.currentTarget, e.key === 'ArrowUp' ? -1 : 1)?.focus();
              break;
            }
            case 'Home':
              e.preventDefault();
              focusBox(0);
              break;
            case 'End':
              e.preventDefault();
              focusBox(usePuzzle.getState().parsed.letterCount - 1);
              break;
          }
        }}
        onFocus={(e) => {
          setFocusedIndex(index);
          e.target.select();
        }}
        onBlur={(e) => {
          // Moving to another box sets its own letter; only clear when leaving the workspace.
          if (!(e.relatedTarget instanceof HTMLElement && e.relatedTarget.matches(BOX_SELECTOR))) {
            setFocusedIndex(null);
          }
        }}
        onClick={(e) => e.currentTarget.select()}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        aria-label={`Solution for cipher letter ${cell.cipher}, letter ${index + 1}${
          inConflict ? ', conflicts with another cipher letter' : ''
        }`}
        aria-invalid={inConflict || undefined}
        data-letter-index={index}
        data-conflict={inConflict || undefined}
        className={[
          BOX,
          'rounded border text-center font-mono text-lg font-semibold uppercase caret-transparent',
          'focus:outline-none focus:ring-2',
          inConflict
            ? [
                // Conflict: rose border and text, on top of the focus / same-letter background.
                'border-2 border-rose-500 text-rose-700 dark:border-rose-400 dark:text-rose-300',
                'focus:border-rose-600 focus:ring-rose-500/50 dark:focus:border-rose-300',
                sameAsFocused ? 'bg-rose-100 dark:bg-rose-950' : 'bg-rose-50 dark:bg-rose-950/50',
                'focus:bg-rose-200 dark:focus:bg-rose-900',
              ].join(' ')
            : [
                'text-teal-700 dark:text-teal-300',
                'focus:border-teal-600 focus:bg-teal-100 focus:ring-teal-600/50',
                'dark:focus:border-teal-400 dark:focus:bg-teal-900/70',
                sameAsFocused
                  ? 'border-teal-400 bg-teal-50 dark:border-teal-600 dark:bg-teal-950'
                  : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900',
              ].join(' '),
        ].join(' ')}
      />
      <span
        className={`${LETTER_ROW} font-mono ${
          sameAsFocused ? 'font-bold text-teal-700 dark:text-teal-300' : 'text-slate-600 dark:text-slate-400'
        }`}
      >
        {cell.cipher}
      </span>
    </span>
  );
}

function WordView({ word, shape, posKey }: { word: Word; shape: WordShape | null; posKey: string }) {
  // Words wrap as a unit; a word wider than the whole workspace wraps inside itself.
  return (
    <span className="inline-flex max-w-full flex-col items-start gap-0.5">
      <span className="inline-flex max-w-full flex-wrap gap-0.5">
        {word.cells.map((cell, i) => (
          <CellView key={i} cell={cell} />
        ))}
      </span>
      {shape && <MatchBadge shape={shape} posKey={posKey} />}
    </span>
  );
}

export function Workspace({ parsed }: { parsed: ParsedCiphertext }) {
  const shapes = useMemo(() => parsed.lines.map((line) => line.words.map((w) => shapeOfWord(w.cells))), [parsed]);
  return (
    <div className="space-y-6 font-mono">
      {parsed.lines.map((line, i) =>
        line.words.length === 0 ? (
          <div key={i} className="h-6" aria-hidden="true" />
        ) : (
          <div key={i} className="flex flex-wrap gap-x-4 gap-y-3 sm:gap-x-5">
            {line.words.map((word, j) => (
              <WordView key={j} word={word} shape={shapes[i]?.[j] ?? null} posKey={`${i}:${j}`} />
            ))}
          </div>
        ),
      )}
    </div>
  );
}
