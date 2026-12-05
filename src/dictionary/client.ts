/**
 * Page-side access to the dictionary worker. The worker starts on first use.
 */
import type { Key } from '../core/key.ts';
import type { MatchResult, WordShape } from '../core/patterns.ts';
import { parseManifest, type DictionaryInfo, type Manifest } from '../core/wordlist.ts';
import type { FromWorker, LoadPhase, ToWorker } from './protocol.ts';

export type LoadProgress = { phase: LoadPhase; loaded?: number; total?: number };
export type LoadResult = Extract<FromWorker, { type: 'ready' }>;
export type MatchesResult = Extract<FromWorker, { type: 'matches' }>;

const dictionariesUrl = (file: string) => new URL(`dictionaries/${file}`, document.baseURI).href;

export async function fetchManifest(): Promise<Manifest> {
  const response = await fetch(dictionariesUrl('manifest.json'));
  if (!response.ok) throw new Error(`Couldn't load the dictionary list (${response.status})`);
  return parseManifest(await response.json());
}

type Final = Extract<FromWorker, { type: 'ready' | 'matches' }>;
interface Pending {
  resolve: (result: Final) => void;
  reject: (error: Error) => void;
  onProgress?: (p: LoadProgress) => void;
}

let worker: Worker | null = null;
let nextRequestId = 1;
const pending = new Map<number, Pending>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/dictionary.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<FromWorker>) => {
    const message = event.data;
    const request = pending.get(message.requestId);
    if (!request) return;
    if (message.type === 'progress') {
      request.onProgress?.({ phase: message.phase, loaded: message.loaded, total: message.total });
      return;
    }
    pending.delete(message.requestId);
    if (message.type === 'error') request.reject(new Error(message.message));
    else request.resolve(message);
  };
  worker.onerror = (event) => {
    for (const request of pending.values()) request.reject(new Error(event.message || 'Dictionary worker failed'));
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

/** Distributes `Omit` over a union, so each message type keeps its own fields. */
type WithoutRequestId<T> = T extends unknown ? Omit<T, 'requestId'> : never;

function send(message: WithoutRequestId<ToWorker>, onProgress?: (p: LoadProgress) => void): Promise<Final> {
  const requestId = nextRequestId++;
  return new Promise((resolve, reject) => {
    pending.set(requestId, { resolve, reject, onProgress });
    getWorker().postMessage({ ...message, requestId } as ToWorker);
  });
}

/** Loads a dictionary in the worker (from cache or by downloading it) and indexes it. */
export async function loadDictionary(
  info: DictionaryInfo,
  onProgress: (p: LoadProgress) => void,
): Promise<LoadResult> {
  const result = await send({ type: 'load', info, url: dictionariesUrl(info.file) }, onProgress);
  if (result.type !== 'ready') throw new Error('Unexpected reply from the dictionary worker');
  return result;
}

/** Matches cipher words against a loaded dictionary. */
export async function matchWords(
  dictionaryId: string,
  shapes: WordShape[],
  key: Key,
  limit: number,
): Promise<{ results: Record<string, MatchResult>; ms: number }> {
  const result = await send({ type: 'match', dictionaryId, shapes, key, limit });
  if (result.type !== 'matches') throw new Error('Unexpected reply from the dictionary worker');
  return { results: result.results, ms: result.ms };
}
