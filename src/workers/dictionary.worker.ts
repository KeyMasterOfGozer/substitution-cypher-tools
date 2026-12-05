/// <reference lib="webworker" />
/**
 * Loads word lists off the main thread: from the IndexedDB cache when the
 * cached version matches, otherwise by downloading (then caching) the file.
 * Substitution variants are generated here from the base list (fast enough
 * that they aren't cached), and loaded lists are indexed for matching.
 */
import { db } from '../db/db.ts';
import { buildPatternIndex, matchWord, type MatchResult, type PatternIndex } from '../core/patterns.ts';
import { transformWordList, type Rule } from '../core/substitutions.ts';
import {
  parseWordList,
  serializeWordList,
  wordListLetters,
  type DictionaryInfo,
  type WordList,
} from '../core/wordlist.ts';
import type { BaseSource, DictionarySpec, FromWorker, ToWorker } from '../dictionary/protocol.ts';

declare const self: DedicatedWorkerGlobalScope;

const post = (message: FromWorker) => self.postMessage(message);

// ---- Base lists ------------------------------------------------------------

interface LoadedBase {
  list: WordList;
  fromCache: boolean;
  cached: boolean;
}

/** Parsed base lists by id@version, kept so rule edits never re-read them. */
const bases = new Map<string, Promise<LoadedBase>>();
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

async function download(requestId: number, info: DictionaryInfo, url: string): Promise<string> {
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
      post({ type: 'progress', requestId, phase: 'download', loaded: loadedChars, total: info.bytes });
    }
  }
  return chunks.join('');
}

async function readBase(requestId: number, { info, url }: BaseSource): Promise<LoadedBase> {
  post({ type: 'progress', requestId, phase: 'cache' });
  let text = await readCache(info);
  const fromCache = text !== null;
  if (text === null) {
    post({ type: 'progress', requestId, phase: 'download', loaded: 0, total: info.bytes });
    text = await download(requestId, info, url);
  }
  post({ type: 'progress', requestId, phase: 'parse' });
  const list = parseWordList(text);
  if (list.words.length === 0) throw new Error('The word list is empty or unreadable');
  const cached = fromCache || (await writeCache(info, text));
  return { list, fromCache, cached };
}

/** The parsed base list, from memory, the cache or the network. Concurrent requests share one read. */
async function getBase(requestId: number, source: BaseSource): Promise<LoadedBase> {
  const id = `${source.info.id}@${source.info.version}`;
  const existing = bases.get(id);
  if (existing) {
    const base = await existing;
    return { ...base, fromCache: true, cached: true };
  }
  const promise = readBase(requestId, source);
  bases.set(id, promise);
  promise.catch(() => bases.delete(id));
  while (bases.size > MAX_BASES) bases.delete(bases.keys().next().value!);
  return promise;
}

function applyRulesTo(requestId: number, list: WordList, rules: Rule[]) {
  if (rules.length === 0) return { list, changed: 0, merged: 0, dropped: 0, examples: [] };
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
    merged: result.merged,
    dropped: result.dropped,
    letters: wordListLetters(result.list.words),
    examples: result.examples,
    ms: Math.round(performance.now() - start),
  });
}

async function exportList({ requestId, spec }: Extract<ToWorker, { type: 'export' }>) {
  let list = loaded.get(spec.key)?.list;
  if (!list) list = applyRulesTo(requestId, (await getBase(requestId, spec)).list, spec.rules).list;
  post({ type: 'exported', requestId, text: serializeWordList(list) });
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
  }
}

self.onmessage = (event: MessageEvent<ToWorker>) => {
  const message = event.data;
  handle(message).catch((error: unknown) => fail(message.requestId, error));
};
