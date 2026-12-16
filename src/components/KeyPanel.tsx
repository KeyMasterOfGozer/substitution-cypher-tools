import { useMemo } from 'react';
import { unusedLetters } from '../core/alphabet.ts';
import { cipherLetterFrequencies, formatShare, type Share } from '../core/frequency.ts';
import { readTypedLetter } from '../core/key.ts';
import { selectedChoice, useDictionary } from '../state/dictionary.ts';
import { selectFocusedCipher, usePuzzle } from '../state/store.ts';
import { AlphabetSetting } from './AlphabetSetting.tsx';
import { PairAnalysis } from './PairAnalysis.tsx';

/** Shared width so the key entries and the dictionary letters line up. */
const CELL = 'w-10 shrink-0';

function KeyEntry({ cipher, count, share }: { cipher: string; count: number; share: number }) {
  const guess = usePuzzle((s) => s.key[cipher] ?? '');
  const inConflict = usePuzzle((s) => s.conflicted.has(cipher));
  const isFocused = usePuzzle((s) => selectFocusedCipher(s) === cipher);
  const setGuess = usePuzzle((s) => s.setGuess);
  const clearGuess = usePuzzle((s) => s.clearGuess);
  const setFocusedKeyCipher = usePuzzle((s) => s.setFocusedKeyCipher);

  return (
    <label
      className={[
        `${CELL} flex flex-col items-center gap-0.5 rounded-md border py-1`,
        isFocused
          ? 'border-teal-400 bg-teal-50 dark:border-teal-600 dark:bg-teal-950'
          : 'border-transparent',
      ].join(' ')}
    >
      <input
        type="text"
        value={guess}
        data-key-cipher={cipher}
        onChange={(e) => {
          const letter = readTypedLetter(guess, e.target.value);
          if (letter === null) return;
          if (letter === '') clearGuess(cipher);
          else setGuess(cipher, letter);
          const input = e.target;
          requestAnimationFrame(() => input.select());
        }}
        onKeyDown={(e) => {
          if (e.key === 'Backspace' || e.key === 'Delete') {
            e.preventDefault();
            clearGuess(cipher);
          }
        }}
        onFocus={(e) => {
          setFocusedKeyCipher(cipher);
          e.target.select();
        }}
        onBlur={() => {
          // Clear only our own letter, in case another entry has already set its own.
          if (usePuzzle.getState().focusedKeyCipher === cipher) setFocusedKeyCipher(null);
        }}
        onClick={(e) => e.currentTarget.select()}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        aria-label={`Guess for cipher letter ${cipher}${inConflict ? ', conflicts with another cipher letter' : ''}`}
        aria-invalid={inConflict || undefined}
        className={[
          'h-9 w-8 rounded border text-center font-mono text-base font-semibold uppercase caret-transparent',
          'focus:outline-none focus:ring-2',
          inConflict
            ? 'border-2 border-rose-500 bg-rose-50 text-rose-700 focus:ring-rose-500/50 dark:border-rose-400 dark:bg-rose-950/50 dark:text-rose-300'
            : 'border-slate-300 bg-white text-teal-700 focus:border-teal-600 focus:ring-teal-600/50 dark:border-slate-600 dark:bg-slate-900 dark:text-teal-300',
        ].join(' ')}
      />
      <span className="font-mono text-sm text-slate-600 dark:text-slate-400">{cipher}</span>
      <span
        className="text-center text-[10px] leading-3 text-slate-500 tabular-nums dark:text-slate-400"
        title={`${cipher} appears ${count} ${count === 1 ? 'time' : 'times'} (${formatShare(share)} of the letters)`}
      >
        ×{count}
        <br />
        {formatShare(share)}
      </span>
    </label>
  );
}

/**
 * The selected dictionary's letters, most common first, with their share of
 * running text. Letters already guessed are dimmed, so the bright ones are
 * the likely candidates still left.
 */
function DictionaryLetters() {
  const status = useDictionary((s) => s.status);
  const name = useDictionary((s) => selectedChoice(s)?.name);
  const key = usePuzzle((s) => s.key);

  if (status.state !== 'ready') {
    return (
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {status.state === 'loading'
          ? 'Loading the dictionary’s letter frequencies…'
          : 'Choose a dictionary under Configuration to compare with its letter frequencies.'}
      </p>
    );
  }
  const used = new Set(Object.values(key));
  const letters: Share[] = status.result.frequencies.letters;
  return (
    <div>
      <p className="mb-1 text-xs text-slate-500 dark:text-slate-400">
        Letters in the dictionary ({name}), most common first. Letters you’ve already used are faded.
      </p>
      <div role="list" className="flex flex-wrap gap-1" aria-label="Dictionary letter frequencies">
        {letters.map(({ item, share }) => {
          const isUsed = used.has(item);
          return (
            <span
              key={item}
              role="listitem"
              className={`${CELL} flex flex-col items-center rounded-md py-1 ${isUsed ? 'opacity-35' : ''}`}
              title={`${item}: ${formatShare(share)} of letters in the dictionary${isUsed ? ' (already used)' : ''}`}
            >
              <span className={`font-mono text-sm font-semibold ${isUsed ? 'line-through' : 'text-teal-700 dark:text-teal-300'}`}>
                {item}
              </span>
              <span className="text-[10px] leading-3 text-slate-500 tabular-nums dark:text-slate-400">
                {formatShare(share)}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** The current key: every cipher letter in the text with its guess, plus the unused plaintext letters. */
export function KeyPanel() {
  const parsed = usePuzzle((s) => s.parsed);
  const key = usePuzzle((s) => s.key);
  const alphabet = usePuzzle((s) => s.alphabet);

  const frequencies = useMemo(() => cipherLetterFrequencies(parsed), [parsed]);
  const unused = unusedLetters(alphabet, key);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="mb-2 text-sm font-semibold">Key</h2>
        <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
          Cipher letters in the text, most common first, with how often each appears. Type here to guess without hunting
          for a box.
        </p>
        <div className="flex flex-wrap gap-1">
          {frequencies.map(({ item, count, share }) => (
            <KeyEntry key={item} cipher={item} count={count} share={share} />
          ))}
        </div>
      </div>
      <DictionaryLetters />
      <div className="text-sm">
        <span className="font-medium">Unused plaintext letters: </span>
        {unused.length === 0 ? (
          <span className="text-slate-500 dark:text-slate-400">none</span>
        ) : (
          <span className="font-mono tracking-wider text-slate-700 dark:text-slate-300">{unused.join(' ')}</span>
        )}
      </div>
      <PairAnalysis />
      <AlphabetSetting />
    </div>
  );
}
