/**
 * Page-side access to the dictionary worker. The worker starts on first use.
 */
import { parseManifest, type DictionaryInfo, type Manifest } from '../core/wordlist.ts';
import type { FromWorker, LoadPhase, ToWorker } from './protocol.ts';

export type LoadProgress = { phase: LoadPhase; loaded?: number; total?: number };
export type LoadResult = Extract<FromWorker, { type: 'ready' }>;

const dictionariesUrl = (file: string) => new URL(`dictionaries/${file}`, document.baseURI).href;

export async function fetchManifest(): Promise<Manifest> {
  const response = await fetch(dictionariesUrl('manifest.json'));
  if (!response.ok) throw new Error(`Couldn't load the dictionary list (${response.status})`);
  return parseManifest(await response.json());
}

let worker: Worker | null = null;
let nextRequestId = 1;
const pending = new Map<
  number,
  { resolve: (r: LoadResult) => void; reject: (e: Error) => void; onProgress: (p: LoadProgress) => void }
>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/dictionary.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<FromWorker>) => {
    const message = event.data;
    const request = pending.get(message.requestId);
    if (!request) return;
    if (message.type === 'progress') {
      request.onProgress({ phase: message.phase, loaded: message.loaded, total: message.total });
    } else {
      pending.delete(message.requestId);
      if (message.type === 'ready') request.resolve(message);
      else request.reject(new Error(message.message));
    }
  };
  worker.onerror = (event) => {
    for (const request of pending.values()) request.reject(new Error(event.message || 'Dictionary worker failed'));
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

/** Loads a dictionary in the worker (from cache or by downloading it). */
export function loadDictionary(info: DictionaryInfo, onProgress: (p: LoadProgress) => void): Promise<LoadResult> {
  const requestId = nextRequestId++;
  return new Promise((resolve, reject) => {
    pending.set(requestId, { resolve, reject, onProgress });
    const message: ToWorker = { type: 'load', requestId, info, url: dictionariesUrl(info.file) };
    getWorker().postMessage(message);
  });
}
