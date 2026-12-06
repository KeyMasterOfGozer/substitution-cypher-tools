/** Messages between the page and the dictionary worker. */
import type { DictionaryFrequencies } from '../core/frequency.ts';
import type { Key } from '../core/key.ts';
import type { MatchResult, WordShape } from '../core/patterns.ts';
import type { DecodedSolution, DecodePass, SolverSolution } from '../core/solver.ts';
import type { Rule, Suggestion } from '../core/substitutions.ts';
import type { DictionaryInfo } from '../core/wordlist.ts';

/** A base word list, where to download it, and where it may be cached. */
export interface BaseSource {
  info: DictionaryInfo;
  /** Absolute URL of the word-list file. */
  url: string;
}

/** What to load: a base list, optionally rewritten by substitution rules. */
export interface DictionarySpec extends BaseSource {
  /** Changes whenever the base list or the rules change; identifies the loaded dictionary. */
  key: string;
  rules: Rule[];
}

export type ToWorker =
  | { type: 'load'; requestId: number; spec: DictionarySpec }
  | {
      type: 'match';
      requestId: number;
      /** The `key` of a loaded DictionarySpec. */
      dictionaryId: string;
      /** Distinct cipher words to match. */
      shapes: WordShape[];
      key: Key;
      /** How many matching words to return per cipher word. */
      limit: number;
    }
  | { type: 'preview'; requestId: number; base: BaseSource; rules: Rule[] }
  | {
      type: 'suggest';
      requestId: number;
      base: BaseSource;
      /** The rules so far; suggestions are for the last one, after the others have been applied. */
      rules: Rule[];
    }
  | { type: 'export'; requestId: number; spec: DictionarySpec }
  | {
      type: 'decode';
      requestId: number;
      dictionaryId: string;
      shapes: WordShape[];
      /** Guesses to start from (kept as they are). */
      key: Key;
      /** Matches tried per word, most frequent first. */
      maxCandidates: number;
      timeLimitMs: number;
    }
  /** Stops the decode started by request `target`; it then replies with what it found. No reply of its own. */
  | { type: 'cancelDecode'; requestId: number; target: number };

/** Why decoding ended. */
export type DecodeEnd = 'done' | 'time' | 'cancelled';

export type LoadPhase = 'cache' | 'download' | 'parse' | 'transform' | 'index';

export type FromWorker =
  | { type: 'progress'; requestId: number; phase: LoadPhase; loaded?: number; total?: number }
  | {
      type: 'ready';
      requestId: number;
      /** The spec's key. */
      id: string;
      words: number;
      letters: string[];
      /** The most frequent words, for a quick sanity check in the UI. */
      sample: string[];
      /** Whether the base list came from this browser (memory or IndexedDB) rather than the network. */
      fromCache: boolean;
      /** Whether the base list could be saved for next time. */
      cached: boolean;
      /** Words the substitution rules changed (0 without rules). */
      changed: number;
      /** Letter and pair frequencies, weighted by how often each word is used. */
      frequencies: DictionaryFrequencies;
      ms: number;
    }
  | {
      type: 'matches';
      requestId: number;
      /** Results by WordShape id. */
      results: Record<string, MatchResult>;
      ms: number;
    }
  | {
      type: 'preview';
      requestId: number;
      words: number;
      changed: number;
      excepted: number;
      extraSpellings: number;
      merged: number;
      dropped: number;
      letters: string[];
      examples: { before: string; after: string }[];
      ms: number;
    }
  | { type: 'exported'; requestId: number; text: string }
  | { type: 'suggestions'; requestId: number; likely: Suggestion[]; possible: Suggestion[]; ms: number }
  | {
      type: 'decodeProgress';
      requestId: number;
      steps: number;
      pass: DecodePass;
      passes: number;
      ms: number;
    }
  | {
      type: 'decoded';
      requestId: number;
      /** Most likely first. */
      solutions: DecodedSolution[];
      /** Best near-solutions, for when there are no solutions. */
      partials: SolverSolution[];
      /** Cipher words no dictionary word fits at all (given the starting guesses). */
      unknown: string[];
      steps: number;
      end: DecodeEnd;
      ms: number;
    }
  | { type: 'error'; requestId: number; message: string };
