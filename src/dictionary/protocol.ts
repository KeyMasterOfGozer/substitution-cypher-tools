/** Messages between the page and the dictionary worker. */
import type { Key } from '../core/key.ts';
import type { MatchResult, WordShape } from '../core/patterns.ts';
import type { DictionaryInfo } from '../core/wordlist.ts';

export type ToWorker =
  | {
      type: 'load';
      requestId: number;
      info: DictionaryInfo;
      /** Absolute URL of the word-list file. */
      url: string;
    }
  | {
      type: 'match';
      requestId: number;
      dictionaryId: string;
      /** Distinct cipher words to match. */
      shapes: WordShape[];
      key: Key;
      /** How many matching words to return per cipher word. */
      limit: number;
    };

export type LoadPhase = 'cache' | 'download' | 'parse' | 'index';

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
  | {
      type: 'matches';
      requestId: number;
      /** Results by WordShape id. */
      results: Record<string, MatchResult>;
      ms: number;
    }
  | { type: 'error'; requestId: number; message: string };
