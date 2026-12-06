/**
 * Page-side access to the dictionary worker. The worker starts on first use.
 */
import type { Key } from '../core/key.ts';
import type { MatchResult, WordShape } from '../core/patterns.ts';
import type { Rule } from '../core/substitutions.ts';
import { parseManifest, type DictionaryInfo, type Manifest } from '../core/wordlist.ts';
import type { BaseSource, DictionarySpec, FromWorker, LoadPhase, ToWorker } from './protocol.ts';

export type LoadProgress = { phase: LoadPhase; loaded?: number; total?: number };
export type LoadResult = Extract<FromWorker, { type: 'ready' }>;
export type PreviewResult = Extract<FromWorker, { type: 'preview' }>;
export type SuggestionsResult = Extract<FromWorker, { type: 'suggestions' }>;
export type DecodeResult = Extract<FromWorker, { type: 'decoded' }>;
export type DecodeProgress = Extract<FromWorker, { type: 'decodeProgress' }>;

const dictionariesUrl = (file: string) => new URL(`dictionaries/${file}`, document.baseURI).href;

/** A base list from the manifest, with its absolute URL. */
export const baseSource = (info: DictionaryInfo): BaseSource => ({ info, url: dictionariesUrl(info.file) });

export async function fetchManifest(): Promise<Manifest> {
  const response = await fetch(dictionariesUrl('manifest.json'));
  if (!response.ok) throw new Error(`Couldn't load the dictionary list (${response.status})`);
  return parseManifest(await response.json());
}

type Reply = Exclude<FromWorker, { type: 'progress' | 'decodeProgress' | 'error' }>;
interface Pending {
  resolve: (result: Reply) => void;
  reject: (error: Error) => void;
  onProgress?: (p: LoadProgress) => void;
  onDecodeProgress?: (p: DecodeProgress) => void;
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
    if (message.type === 'decodeProgress') {
      request.onDecodeProgress?.(message);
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

/** Sends a request and waits for the reply of type `expect`. */
function send<T extends Reply['type']>(
  message: WithoutRequestId<ToWorker>,
  expect: T,
  listeners: Pick<Pending, 'onProgress' | 'onDecodeProgress'> = {},
  requestId = nextRequestId++,
): Promise<Extract<Reply, { type: T }>> {
  return new Promise<Reply>((resolve, reject) => {
    pending.set(requestId, { resolve, reject, ...listeners });
    getWorker().postMessage({ ...message, requestId } as ToWorker);
  }).then((reply) => {
    if (reply.type !== expect) throw new Error('Unexpected reply from the dictionary worker');
    return reply as Extract<Reply, { type: T }>;
  });
}

/** Loads a dictionary in the worker (from cache or by downloading it), applies its rules and indexes it. */
export function loadDictionary(spec: DictionarySpec, onProgress: (p: LoadProgress) => void): Promise<LoadResult> {
  return send({ type: 'load', spec }, 'ready', { onProgress });
}

/** Matches cipher words against a loaded dictionary. */
export async function matchWords(
  dictionaryId: string,
  shapes: WordShape[],
  key: Key,
  limit: number,
): Promise<{ results: Record<string, MatchResult>; ms: number }> {
  const { results, ms } = await send({ type: 'match', dictionaryId, shapes, key, limit }, 'matches');
  return { results, ms };
}

/** What a set of rules would do to a base list (without loading it as a dictionary). */
export function previewRules(base: BaseSource, rules: Rule[]): Promise<PreviewResult> {
  return send({ type: 'preview', base, rules }, 'preview');
}

/** The dictionary's words as "word count" lines. */
export async function exportDictionary(spec: DictionarySpec): Promise<string> {
  return (await send({ type: 'export', spec }, 'exported')).text;
}

/** Possible exceptions (compound words) for the last rule, after the earlier rules are applied. */
export function suggestExceptionsFor(base: BaseSource, rules: Rule[]): Promise<SuggestionsResult> {
  return send({ type: 'suggest', base, rules }, 'suggestions');
}

/**
 * Decodes the cipher words with a loaded dictionary, starting from `key`.
 * `cancel` stops it early; the promise then resolves with what was found.
 */
export function decodeWords(
  dictionaryId: string,
  shapes: WordShape[],
  key: Key,
  options: { maxCandidates: number; timeLimitMs: number },
  onProgress: (p: DecodeProgress) => void,
): { result: Promise<DecodeResult>; cancel: () => void } {
  const requestId = nextRequestId++;
  const result = send({ type: 'decode', dictionaryId, shapes, key, ...options }, 'decoded', { onDecodeProgress: onProgress }, requestId);
  const cancel = () => getWorker().postMessage({ type: 'cancelDecode', requestId: nextRequestId++, target: requestId } satisfies ToWorker);
  return { result, cancel };
}
