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

/** Uppercases a letter for display and comparison. */
export function normalizeLetter(symbol: string): string {
  return symbol.toLocaleUpperCase('en');
}
