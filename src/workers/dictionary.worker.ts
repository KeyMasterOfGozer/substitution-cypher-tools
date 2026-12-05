/// <reference lib="webworker" />
/**
 * Loads word lists off the main thread: from the IndexedDB cache when the
 * cached version matches, otherwise by downloading (then caching) the file.
 * Loaded lists stay in this worker's memory for the matching features.
 */
import { db } from '../db/db.ts';
import { parseWordList, wordListLetters, type DictionaryInfo, type WordList } from '../core/wordlist.ts';
import type { FromWorker, ToWorker } from '../dictionary/protocol.ts';

declare const self: DedicatedWorkerGlobalScope;

/** Word lists loaded so far, by dictionary id. */
const loaded = new Map<string, WordList>();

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

async function load({ requestId, info, url }: ToWorker) {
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
  loaded.set(info.id, list);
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

self.onmessage = (event: MessageEvent<ToWorker>) => {
  const message = event.data;
  if (message.type === 'load') {
    load(message).catch((error: unknown) =>
      post({
        type: 'error',
        requestId: message.requestId,
        message: error instanceof Error ? error.message : String(error),
      }),
    );
  }
};
