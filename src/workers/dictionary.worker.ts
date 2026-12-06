/// <reference lib="webworker" />
/**
 * Loads word lists off the main thread: from the IndexedDB cache when the
 * cached version matches, otherwise by downloading (then caching) the file.
 * Substitution variants are generated here from the base list (fast enough
 * that they aren't cached), and loaded lists are indexed for matching.
 */
import { db } from '../db/db.ts';
import { dictionaryFrequencies } from '../core/frequency.ts';
import { buildPatternIndex, matchWord, type MatchResult, type PatternIndex } from '../core/patterns.ts';
import { Decoder } from '../core/solver.ts';
import { suggestExceptions, transformWordList, type Rule } from '../core/substitutions.ts';
import {
  parseWordList,
  serializeWordList,
  wordListLetters,
  type DictionaryInfo,
  type WordList,
} from '../core/wordlist.ts';
import type { BaseSource, DictionarySpec, FromWorker, LoadPhase, ToWorker } from '../dictionary/protocol.ts';

declare const self: DedicatedWorkerGlobalScope;

const post = (message: FromWorker) => self.postMessage(message);

// ---- Base lists ------------------------------------------------------------

interface LoadedBase {
  list: WordList;
  fromCache: boolean;
  cached: boolean;
}

/** A base list read (or being read), and the requests waiting to hear its progress. */
interface BaseEntry {
  promise: Promise<LoadedBase>;
  settled: boolean;
  watchers: Set<number>;
}

/** Parsed base lists by id@version, kept so rule edits never re-read them. */
const bases = new Map<string, BaseEntry>();
const MAX_BASES = 2;

async function readCache(info: DictionaryInfo): Promise<string | null> {
  try {
    const row = await db.wordLists.get(info.id);
    return row && row.version === info.version ? row.text : null;
  } catch {
    return null; // IndexedDB unavailable (e.g. some private modes): just download
  }
}

async function writeCache(info: DictionaryInfo, text: string): Promise<boolean> {
  try {
    await db.wordLists.put({ id: info.id, version: info.version, text, savedAt: Date.now() });
    return true;
  } catch {
    return false; // out of quota or unavailable: still usable this session
  }
}

type Report = (phase: LoadPhase, loaded?: number, total?: number) => void;

async function download(report: Report, info: DictionaryInfo, url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed: ${response.status} ${response.statusText}`);
  if (!response.body) return response.text();

  // Count decoded bytes against the manifest's (uncompressed) size for progress.
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const chunks: string[] = [];
  let loadedChars = 0;
  let lastReport = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loadedChars += value.length;
    const now = performance.now();
    if (now - lastReport > 100) {
      lastReport = now;
      report('download', loadedChars, info.bytes);
    }
  }
  return chunks.join('');
}

async function readBase(report: Report, { info, url }: BaseSource): Promise<LoadedBase> {
  report('cache');
  let text = await readCache(info);
  const fromCache = text !== null;
  if (text === null) {
    report('download', 0, info.bytes);
    text = await download(report, info, url);
  }
  report('parse');
  const list = parseWordList(text);
  if (list.words.length === 0) throw new Error('The word list is empty or unreadable');
  const cached = fromCache || (await writeCache(info, text));
  return { list, fromCache, cached };
}

/**
 * The parsed base list, from memory, the cache or the network. A request
 * that arrives while the list is still being read joins that read and gets
 * its progress too.
 */
async function getBase(requestId: number, source: BaseSource): Promise<LoadedBase> {
  const id = `${source.info.id}@${source.info.version}`;
  const existing = bases.get(id);
  if (existing?.settled) return { ...(await existing.promise), fromCache: true, cached: true };
  if (existing) {
    existing.watchers.add(requestId);
    return existing.promise;
  }
  const watchers = new Set([requestId]);
  const report: Report = (phase, loaded, total) => {
    for (const watcher of watchers) post({ type: 'progress', requestId: watcher, phase, loaded, total });
  };
  const entry: BaseEntry = { promise: readBase(report, source), settled: false, watchers };
  bases.set(id, entry);
  entry.promise.then(
    () => (entry.settled = true),
    () => bases.delete(id),
  );
  while (bases.size > MAX_BASES) bases.delete(bases.keys().next().value!);
  return entry.promise;
}

function applyRulesTo(requestId: number, list: WordList, rules: Rule[]) {
  if (rules.length === 0) return { list, changed: 0, excepted: 0, extraSpellings: 0, merged: 0, dropped: 0, examples: [] };
  post({ type: 'progress', requestId, phase: 'transform' });
  return transformWordList(list, rules);
}

// ---- Loaded dictionaries ---------------------------------------------------

interface LoadedDictionary {
  list: WordList;
  index: PatternIndex;
}

/**
 * Indexed dictionaries by spec key. Each holds a few hundred thousand
 * strings, so only the latest couple are kept (two, so a slow older load
 * can't push out the one just selected).
 */
const loaded = new Map<string, LoadedDictionary>();
const MAX_LOADED = 2;

async function load({ requestId, spec }: { requestId: number; spec: DictionarySpec }) {
  const start = performance.now();
  const base = await getBase(requestId, spec);
  const { list, changed } = applyRulesTo(requestId, base.list, spec.rules);
  post({ type: 'progress', requestId, phase: 'index' });
  loaded.delete(spec.key);
  loaded.set(spec.key, { list, index: buildPatternIndex(list.words) });
  while (loaded.size > MAX_LOADED) loaded.delete(loaded.keys().next().value!);

  post({
    type: 'ready',
    requestId,
    id: spec.key,
    words: list.words.length,
    letters: wordListLetters(list.words),
    sample: list.words.slice(0, 12),
    fromCache: base.fromCache,
    cached: base.cached,
    changed,
    frequencies: dictionaryFrequencies(list),
    ms: Math.round(performance.now() - start),
  });
}

function match({ requestId, dictionaryId, shapes, key, limit }: Extract<ToWorker, { type: 'match' }>) {
  const dictionary = loaded.get(dictionaryId);
  if (!dictionary) throw new Error('That dictionary isn’t loaded');
  const start = performance.now();
  const results: Record<string, MatchResult> = {};
  for (const shape of shapes) results[shape.id] = matchWord(dictionary.index, shape, key, limit);
  post({ type: 'matches', requestId, results, ms: Math.round(performance.now() - start) });
}

async function preview({ requestId, base: source, rules }: Extract<ToWorker, { type: 'preview' }>) {
  const start = performance.now();
  const base = await getBase(requestId, source);
  const result = applyRulesTo(requestId, base.list, rules);
  post({
    type: 'preview',
    requestId,
    words: result.list.words.length,
    changed: result.changed,
    excepted: result.excepted,
    extraSpellings: result.extraSpellings,
    merged: result.merged,
    dropped: result.dropped,
    letters: wordListLetters(result.list.words),
    examples: result.examples,
    ms: Math.round(performance.now() - start),
  });
}

async function suggest({ requestId, base: source, rules }: Extract<ToWorker, { type: 'suggest' }>) {
  const start = performance.now();
  const rule = rules[rules.length - 1];
  if (!rule) throw new Error('No rule to suggest exceptions for');
  const base = await getBase(requestId, source);
  const { list } = applyRulesTo(requestId, base.list, rules.slice(0, -1));
  const { likely, possible } = suggestExceptions(list, rule);
  post({ type: 'suggestions', requestId, likely, possible, ms: Math.round(performance.now() - start) });
}

async function exportList({ requestId, spec }: Extract<ToWorker, { type: 'export' }>) {
  let list = loaded.get(spec.key)?.list;
  if (!list) list = applyRulesTo(requestId, (await getBase(requestId, spec)).list, spec.rules).list;
  post({ type: 'exported', requestId, text: serializeWordList(list) });
}

// ---- Decoding --------------------------------------------------------------

/** Decodes asked to stop (by request id). */
const cancelled = new Set<number>();

/** Lets queued messages (a cancel, live match requests) run between slices. */
const yieldToMessages = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function decode({ requestId, dictionaryId, shapes, key, maxCandidates, timeLimitMs }: Extract<ToWorker, { type: 'decode' }>) {
  const dictionary = loaded.get(dictionaryId);
  if (!dictionary) throw new Error('That dictionary isn’t loaded');
  const start = performance.now();
  const unknown = shapes.filter((s) => matchWord(dictionary.index, s, key, 0).count === 0).map((s) => s.id);
  const decoder = new Decoder(dictionary.index, shapes, key, { maxCandidates });
  let end: 'done' | 'time' | 'cancelled' = 'done';
  let lastReport = 0;
  // Slices of about 40 ms, so a Stop request and live match updates get through.
  while (!decoder.run(Infinity, performance.now() + 40)) {
    const now = performance.now();
    if (cancelled.has(requestId)) end = 'cancelled';
    else if (now - start > timeLimitMs) end = 'time';
    if (end !== 'done') {
      decoder.stop();
      break;
    }
    if (now - lastReport > 150) {
      lastReport = now;
      post({
        type: 'decodeProgress',
        requestId,
        steps: decoder.steps,
        pass: decoder.pass,
        passes: decoder.passes.length,
        ms: Math.round(now - start),
      });
    }
    await yieldToMessages();
  }
  cancelled.delete(requestId);
  post({
    type: 'decoded',
    requestId,
    solutions: decoder.solutions.slice(0, 10),
    partials: decoder.partials(),
    unknown,
    steps: decoder.steps,
    end,
    ms: Math.round(performance.now() - start),
  });
}

// ---- Messages --------------------------------------------------------------

const fail = (requestId: number, error: unknown) =>
  post({ type: 'error', requestId, message: error instanceof Error ? error.message : String(error) });

async function handle(message: ToWorker) {
  switch (message.type) {
    case 'load':
      return load(message);
    case 'match':
      return match(message);
    case 'preview':
      return preview(message);
    case 'export':
      return exportList(message);
    case 'suggest':
      return suggest(message);
    case 'decode':
      return decode(message);
    case 'cancelDecode':
      cancelled.add(message.target);
      return;
  }
}

self.onmessage = (event: MessageEvent<ToWorker>) => {
  const message = event.data;
  handle(message).catch((error: unknown) => fail(message.requestId, error));
};
