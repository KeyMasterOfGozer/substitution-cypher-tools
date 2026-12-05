/**
 * Core cipher logic. Pure TypeScript: no React, no DOM.
 */

/**
 * Splits text into Unicode code points, so a letter such as Þ or Ŋ (or any
 * character outside the Basic Multilingual Plane) is always one symbol.
 */
export function toSymbols(text: string): string[] {
  return Array.from(text);
}

/** True when the symbol is a letter in any script (A–Z, Þ, Ŋ, Ж, ...). */
export function isLetter(symbol: string): boolean {
  return /^\p{L}$/u.test(symbol);
}

/**
 * Uppercases a letter for display and comparison. A letter whose uppercase
 * form is more than one symbol (ß → SS) is kept as it is, so a letter always
 * stays a single symbol.
 */
export function normalizeLetter(symbol: string): string {
  const upper = symbol.toLocaleUpperCase('en');
  return toSymbols(upper).length === 1 ? upper : symbol;
}

/** True for spaces, tabs and other whitespace (line breaks are handled separately). */
function isWhitespace(symbol: string): boolean {
  return /^\s$/u.test(symbol);
}

/** A ciphertext letter: gets a solution box. */
export interface LetterCell {
  kind: 'letter';
  /** The ciphertext letter, uppercased. */
  cipher: string;
  /** Position among all letter cells in the text, starting at 0. */
  letterIndex: number;
}

/** Anything else inside a word (digits, punctuation): shown as-is, no box. */
export interface OtherCell {
  kind: 'other';
  char: string;
}

export type Cell = LetterCell | OtherCell;

/** A run of non-whitespace characters. Lines wrap only between words. */
export interface Word {
  cells: Cell[];
}

/** One line of the original text. An empty line has no words. */
export interface Line {
  words: Word[];
}

export interface ParsedCiphertext {
  lines: Line[];
  /** Total number of letter cells. */
  letterCount: number;
  /** Distinct ciphertext letters, in order of first appearance. */
  cipherLetters: string[];
  /** The ciphertext letter of every letter cell, indexed by `letterIndex`. */
  letterCiphers: string[];
}

/**
 * Turns ciphertext into lines of words of cells.
 *
 * - Line breaks are kept; blank lines at the very start and end are dropped.
 * - Runs of spaces or tabs separate words.
 * - Letters (any script) become letter cells, uppercased; everything else
 *   stays attached to its word as an "other" cell.
 */
export function parseCiphertext(text: string): ParsedCiphertext {
  const rawLines = text.replace(/\r\n?/g, '\n').split('\n');
  while (rawLines.length > 0 && rawLines[0]!.trim() === '') rawLines.shift();
  while (rawLines.length > 0 && rawLines[rawLines.length - 1]!.trim() === '') rawLines.pop();

  const lines: Line[] = [];
  const seen = new Set<string>();
  const cipherLetters: string[] = [];
  const letterCiphers: string[] = [];
  let letterIndex = 0;

  for (const rawLine of rawLines) {
    const words: Word[] = [];
    let cells: Cell[] = [];

    for (const symbol of toSymbols(rawLine)) {
      if (isWhitespace(symbol)) {
        if (cells.length > 0) words.push({ cells });
        cells = [];
      } else if (isLetter(symbol)) {
        const cipher = normalizeLetter(symbol);
        cells.push({ kind: 'letter', cipher, letterIndex: letterIndex++ });
        letterCiphers.push(cipher);
        if (!seen.has(cipher)) {
          seen.add(cipher);
          cipherLetters.push(cipher);
        }
      } else {
        cells.push({ kind: 'other', char: symbol });
      }
    }
    if (cells.length > 0) words.push({ cells });
    lines.push({ words });
  }

  return { lines, letterCount: letterIndex, cipherLetters, letterCiphers };
}
