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
  /**
   * Words, or parts of words, where this rule doesn't apply: a `from` that
   * lies inside one of them is left alone ("lighthouse" or "thouse" keeps
   * the th of lighthouse). Matched against the word as it is when this rule
   * runs, after any earlier rules.
   */
  except?: string[];
  /** For words an exception covers, keep both spellings in the dictionary (match either). */
  keepBoth?: boolean;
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

const clean = (s: string) => s.trim().normalize('NFC').toLowerCase();

/**
 * Trims, lowercases and Unicode-normalizes a rule. Exceptions are cleaned
 * and de-duplicated; empty optional fields are left out.
 */
export function normalizeRule(rule: Rule): Rule {
  const result: Rule = { from: clean(rule.from), to: clean(rule.to) };
  const except = [...new Set((rule.except ?? []).map(clean).filter((e) => e !== ''))];
  if (except.length > 0) {
    result.except = except;
    if (rule.keepBoth) result.keepBoth = true;
  }
  return result;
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
    const useless = (rule.except ?? []).filter((e) => !e.includes(rule.from));
    if (useless.length > 0) {
      problems.push({
        index,
        message: `Exceptions must contain “${rule.from}”: ${useless.map((e) => `“${e}”`).join(', ')}.`,
      });
    }
  });
  return problems;
}

/** Character ranges [start, end) of the word covered by the exceptions. */
function protectedRanges(word: string, except: readonly string[]): [number, number][] {
  const ranges: [number, number][] = [];
  for (const e of except) {
    for (let at = word.indexOf(e); at !== -1; at = word.indexOf(e, at + 1)) ranges.push([at, at + e.length]);
  }
  return ranges;
}

/** Applies one rule; with `honorExceptions` false it replaces every occurrence. */
export function applyRule(word: string, rule: Rule, honorExceptions = true): string {
  const { from, to } = rule;
  if (from === '' || !word.includes(from)) return word;
  const ranges = honorExceptions && rule.except?.length ? protectedRanges(word, rule.except) : [];
  if (ranges.length === 0) return word.replaceAll(from, to);
  let out = '';
  let i = 0;
  while (i < word.length) {
    if (word.startsWith(from, i)) {
      const end = i + from.length;
      out += ranges.some(([s, e]) => s <= i && end <= e) ? from : to;
      i = end;
    } else {
      out += word[i];
      i++;
    }
  }
  return out;
}

/** Applies the rules in order (each sees the result of the ones before it), honoring exceptions. */
export function applyRules(word: string, rules: readonly Rule[]): string {
  let result = word;
  for (const rule of rules) result = applyRule(result, rule);
  return result;
}

/**
 * Every spelling a word ends up with: normally one, but a "keep both" rule
 * whose exception applies adds the fully replaced spelling too. The first
 * spelling is the one that honors every exception.
 */
export function applyRulesAll(word: string, rules: readonly Rule[]): string[] {
  let forms = [word];
  for (const rule of rules) {
    const next = new Set<string>();
    for (const form of forms) {
      next.add(applyRule(form, rule));
      if (rule.keepBoth) next.add(applyRule(form, rule, false));
    }
    forms = [...next];
  }
  return forms;
}

export interface TransformResult {
  list: WordList;
  /** Words the rules changed. */
  changed: number;
  /** Words left (at least partly) as they were because of an exception. */
  excepted: number;
  /** Extra spellings added by "keep both" rules. */
  extraSpellings: number;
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
 * the base list's order). A word kept in two spellings counts fully for each.
 */
export function transformWordList(list: WordList, rules: readonly Rule[], exampleLimit = 12): TransformResult {
  const cleanRules = rules.map(normalizeRule).filter((r) => r.from !== '');
  const hasExceptions = cleanRules.some((r) => r.except);
  const order: string[] = [];
  const totals = new Map<string, number>();
  const examples: { before: string; after: string }[] = [];
  let changed = 0;
  let excepted = 0;
  let extraSpellings = 0;
  let dropped = 0;
  let added = 0;

  for (let i = 0; i < list.words.length; i++) {
    const before = list.words[i]!;
    const forms = applyRulesAll(before, cleanRules);
    const after = forms[0]!;
    if (after !== before) {
      changed++;
      if (examples.length < exampleLimit) examples.push({ before, after });
    }
    if (hasExceptions) {
      let loose = before;
      for (const rule of cleanRules) loose = applyRule(loose, rule, false);
      if (loose !== after) excepted++;
    }
    extraSpellings += forms.length - 1;
    for (const form of forms) {
      if (form === '') {
        dropped++;
        continue;
      }
      added++;
      const total = totals.get(form);
      if (total === undefined) order.push(form);
      totals.set(form, (total ?? 0) + list.counts[i]!);
    }
  }

  const entries = order.map((word, position) => ({ word, count: totals.get(word)!, position }));
  entries.sort((a, b) => b.count - a.count || a.position - b.position);
  return {
    list: { words: entries.map((e) => e.word), counts: entries.map((e) => e.count) },
    changed,
    excepted,
    extraSpellings,
    merged: added - entries.length,
    dropped,
    examples,
  };
}

export interface Suggestion {
  word: string;
  count: number;
  /** The two words it splits into, with the split inside the rule's `from`. */
  parts: [string, string];
}

export interface SuggestOptions {
  /** A part counts as a word if it's among this many most common words. */
  commonWords?: number;
  /** Shortest part that counts. */
  minPart?: number;
  /** Parts at least this long make a "likely" compound (shorter ones are only "possible"). */
  likelyPart?: number;
  /** Most suggestions per group. */
  limit?: number;
}

/**
 * Words that may be compounds where the rule's `from` spans the join, such
 * as light|house for th: the word splits, inside the `from`, into two common
 * words. That's only a hint (fat|her is not a compound), so these are for the
 * user to review. "Likely" ones have longer parts; most frequent words first.
 * Words the rule's exceptions already cover are skipped.
 */
export function suggestExceptions(
  list: WordList,
  rawRule: Rule,
  { commonWords = 30000, minPart = 3, likelyPart = 4, limit = 150 }: SuggestOptions = {},
): { likely: Suggestion[]; possible: Suggestion[] } {
  const rule = normalizeRule(rawRule);
  const { from } = rule;
  const likely: Suggestion[] = [];
  const possible: Suggestion[] = [];
  if (from.length < 2) return { likely, possible }; // a split must fall inside `from`

  const common = new Set(list.words.slice(0, commonWords).filter((w) => w.length >= minPart));
  for (let i = 0; i < list.words.length; i++) {
    if (likely.length >= limit && possible.length >= limit) break;
    const word = list.words[i]!;
    if (!word.includes(from)) continue;
    const ranges = protectedRanges(word, rule.except ?? []);
    let best: { parts: [string, string]; isLikely: boolean } | null = null;
    for (let at = word.indexOf(from); at !== -1 && !best?.isLikely; at = word.indexOf(from, at + 1)) {
      if (ranges.some(([s, e]) => s <= at && at + from.length <= e)) continue;
      for (let k = 1; k < from.length; k++) {
        const a = word.slice(0, at + k);
        const b = word.slice(at + k);
        if (!common.has(a) || !common.has(b)) continue;
        const isLikely = Math.min(a.length, b.length) >= likelyPart;
        if (!best || isLikely) best = { parts: [a, b], isLikely };
        if (isLikely) break;
      }
    }
    if (!best) continue;
    const group = best.isLikely ? likely : possible;
    if (group.length < limit) group.push({ word, count: list.counts[i]!, parts: best.parts });
  }
  return { likely, possible };
}

/** "th → þ (2 exceptions), ng → ŋ" */
export function describeRules(rules: readonly Rule[]): string {
  return rules
    .map((r) => {
      const n = r.except?.length ?? 0;
      const note = n === 0 ? '' : ` (${n} ${n === 1 ? 'exception' : 'exceptions'}${r.keepBoth ? ', both kept' : ''})`;
      return `${r.from} → ${r.to || '(nothing)'}${note}`;
    })
    .join(', ');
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
    variants.push({
      id,
      name,
      baseId,
      rules: cleanRules.map((r) => {
        const rule: Rule = { from: r.from, to: r.to };
        const except = Array.isArray(r.except) ? r.except.filter((e): e is string => typeof e === 'string') : [];
        if (except.length > 0) rule.except = except;
        if (r.keepBoth === true) rule.keepBoth = true;
        return rule;
      }),
    });
  }
  return variants;
}
