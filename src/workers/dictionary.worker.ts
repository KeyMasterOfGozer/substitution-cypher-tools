/// <reference lib="webworker" />
/**
 * Loads word lists off the main thread: from the IndexedDB cache when the
 * cached version matches, otherwise by downloading (then caching) the file.
 * Loaded lists stay in this worker's memory for the matching features.
 */
import { db } from '../db/db.ts';
import { buildPatternIndex, matchWord, type MatchResult, type PatternIndex } from '../core/patterns.ts';
import { parseWordList, wordListLetters, type DictionaryInfo } from '../core/wordlist.ts';
import type { FromWorker, ToWorker } from '../dictionary/protocol.ts';

declare const self: DedicatedWorkerGlobalScope;

/** Pattern indexes of the word lists loaded so far, by dictionary id. */
const loaded = new Map<string, PatternIndex>();

const post = (message: FromWorker) => self.postMessage(message);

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

async function load({ requestId, info, url }: Extract<ToWorker, { type: 'load' }>) {
  const start = performance.now();
  post({ type: 'progress', requestId, phase: 'cache' });
  let text = await readCache(info);
  const fromCache = text !== null;
  let cached = fromCache;
  if (text === null) {
    post({ type: 'progress', requestId, phase: 'download', loaded: 0, total: info.bytes });
    text = await download(requestId, info, url);
  }

  post({ type: 'progress', requestId, phase: 'parse' });
  const list = parseWordList(text);
  if (list.words.length === 0) throw new Error('The word list is empty or unreadable');
  post({ type: 'progress', requestId, phase: 'index' });
  loaded.set(info.id, buildPatternIndex(list.words));
  if (!fromCache) cached = await writeCache(info, text);

  post({
    type: 'ready',
    requestId,
    id: info.id,
    words: list.words.length,
    letters: wordListLetters(list.words),
    sample: list.words.slice(0, 12),
    fromCache,
    cached,
    ms: Math.round(performance.now() - start),
  });
}

function match({ requestId, dictionaryId, shapes, key, limit }: Extract<ToWorker, { type: 'match' }>) {
  const index = loaded.get(dictionaryId);
  if (!index) throw new Error(`Dictionary ${dictionaryId} isn't loaded`);
  const start = performance.now();
  const results: Record<string, MatchResult> = {};
  for (const shape of shapes) results[shape.id] = matchWord(index, shape, key, limit);
  post({ type: 'matches', requestId, results, ms: Math.round(performance.now() - start) });
}

const fail = (requestId: number, error: unknown) =>
  post({ type: 'error', requestId, message: error instanceof Error ? error.message : String(error) });

self.onmessage = (event: MessageEvent<ToWorker>) => {
  const message = event.data;
  if (message.type === 'load') {
    load(message).catch((error: unknown) => fail(message.requestId, error));
  } else if (message.type === 'match') {
    try {
      match(message);
    } catch (error) {
      fail(message.requestId, error);
    }
  }
};
