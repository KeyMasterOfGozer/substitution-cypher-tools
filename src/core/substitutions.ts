/**
 * Substitution rule sets: ordered string replacements applied to every word
 * of a base list, e.g. th → þ and ng → ŋ, to make variant dictionaries.
 * Pure functions only.
 */
import { isLetter, toSymbols } from './cipher.ts';
import type { WordList } from './wordlist.ts';

/** Replace every `from` with `to` (both lowercase, like the word lists). */
export interface Rule {
  from: string;
  to: string;
}

/** A dictionary made from a base word list plus substitution rules. */
export interface Variant {
  id: string;
  name: string;
  /** Id of the base list in the manifest. */
  baseId: string;
  rules: Rule[];
  /** Shipped with the site; can be copied but not edited or deleted. */
  builtIn?: boolean;
}

export const THORN: Rule = { from: 'th', to: 'þ' };
export const ENG: Rule = { from: 'ng', to: 'ŋ' };

export const BUILT_IN_VARIANTS: readonly Variant[] = Object.freeze([
  { id: 'en-wiki-50+thorn', name: 'English with thorn', baseId: 'en-wiki-50', rules: [THORN], builtIn: true },
  {
    id: 'en-wiki-50+thorn+eng',
    name: 'English with thorn and eng',
    baseId: 'en-wiki-50',
    rules: [THORN, ENG],
    builtIn: true,
  },
]);

/** Symbols allowed inside dictionary words besides letters. */
const WORD_PUNCTUATION = new Set(["'", '-']);

const isWordSymbol = (s: string) => isLetter(s) || WORD_PUNCTUATION.has(s);

/** Trims, lowercases and Unicode-normalizes both sides of a rule. */
export function normalizeRule(rule: Rule): Rule {
  const clean = (s: string) => s.trim().normalize('NFC').toLowerCase();
  return { from: clean(rule.from), to: clean(rule.to) };
}

export interface RuleProblem {
  /** Index of the rule in the list. */
  index: number;
  message: string;
}

/** Problems that stop a rule list from being used (rules are normalized first). */
export function ruleProblems(rules: readonly Rule[]): RuleProblem[] {
  const problems: RuleProblem[] = [];
  rules.forEach((raw, index) => {
    const rule = normalizeRule(raw);
    if (rule.from === '') {
      problems.push({ index, message: 'Say what to replace.' });
      return;
    }
    if (!toSymbols(rule.from).every(isWordSymbol)) {
      problems.push({ index, message: 'Only letters, apostrophes and hyphens can be replaced.' });
    }
    if (!toSymbols(rule.to).every(isWordSymbol)) {
      problems.push({ index, message: 'Replace with letters, apostrophes or hyphens only.' });
    }
    if (rule.from === rule.to) problems.push({ index, message: 'This rule changes nothing.' });
  });
  return problems;
}

/** Applies the rules in order; each rule sees the result of the ones before it. */
export function applyRules(word: string, rules: readonly Rule[]): string {
  let result = word;
  for (const { from, to } of rules) {
    if (from !== '' && result.includes(from)) result = result.replaceAll(from, to);
  }
  return result;
}

export interface TransformResult {
  list: WordList;
  /** Words the rules changed. */
  changed: number;
  /** Words that became the same as another word (their counts were added together). */
  merged: number;
  /** Words removed because nothing was left of them. */
  dropped: number;
  /** The most frequent changed words. */
  examples: { before: string; after: string }[];
}

/**
 * Applies the rules to every word. Words that end up identical are merged,
 * adding their counts, and the result is sorted by count again (ties keep
 * the base list's order).
 */
export function transformWordList(list: WordList, rules: readonly Rule[], exampleLimit = 12): TransformResult {
  const clean = rules.map(normalizeRule).filter((r) => r.from !== '');
  const order: string[] = [];
  const totals = new Map<string, number>();
  const examples: { before: string; after: string }[] = [];
  let changed = 0;
  let dropped = 0;

  for (let i = 0; i < list.words.length; i++) {
    const before = list.words[i]!;
    const after = applyRules(before, clean);
    if (after !== before) {
      changed++;
      if (examples.length < exampleLimit) examples.push({ before, after });
    }
    if (after === '') {
      dropped++;
      continue;
    }
    const total = totals.get(after);
    if (total === undefined) order.push(after);
    totals.set(after, (total ?? 0) + list.counts[i]!);
  }

  const entries = order.map((word, position) => ({ word, count: totals.get(word)!, position }));
  entries.sort((a, b) => b.count - a.count || a.position - b.position);
  const kept = list.words.length - dropped;
  return {
    list: { words: entries.map((e) => e.word), counts: entries.map((e) => e.count) },
    changed,
    merged: kept - entries.length,
    dropped,
    examples,
  };
}

/** "th → þ, ng → ŋ" */
export function describeRules(rules: readonly Rule[]): string {
  return rules.map((r) => `${r.from} → ${r.to || '(nothing)'}`).join(', ');
}

/** A short, stable hash (FNV-1a), for telling rule-set revisions apart. */
export function shortHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/** Reads saved variants defensively: anything malformed is skipped. */
export function readVariants(value: unknown): Variant[] {
  if (!Array.isArray(value)) return [];
  const variants: Variant[] = [];
  for (const v of value) {
    if (typeof v !== 'object' || v === null) continue;
    const { id, name, baseId, rules } = v as Record<string, unknown>;
    if (typeof id !== 'string' || typeof name !== 'string' || typeof baseId !== 'string' || !Array.isArray(rules)) {
      continue;
    }
    const cleanRules = rules.filter(
      (r): r is Rule => typeof r === 'object' && r !== null && typeof r.from === 'string' && typeof r.to === 'string',
    );
    variants.push({ id, name, baseId, rules: cleanRules.map((r) => ({ from: r.from, to: r.to })) });
  }
  return variants;
}
