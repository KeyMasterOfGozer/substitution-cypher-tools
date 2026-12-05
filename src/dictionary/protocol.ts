/** Messages between the page and the dictionary worker. */
import type { DictionaryInfo } from '../core/wordlist.ts';

export type ToWorker = {
  type: 'load';
  requestId: number;
  info: DictionaryInfo;
  /** Absolute URL of the word-list file. */
  url: string;
};

export type LoadPhase = 'cache' | 'download' | 'parse';

export type FromWorker =
  | { type: 'progress'; requestId: number; phase: LoadPhase; loaded?: number; total?: number }
  | {
      type: 'ready';
      requestId: number;
      id: string;
      words: number;
      letters: string[];
      /** The most frequent words, for a quick sanity check in the UI. */
      sample: string[];
      fromCache: boolean;
      /** Whether the file could be saved for next time. */
      cached: boolean;
      ms: number;
    }
  | { type: 'error'; requestId: number; message: string };
