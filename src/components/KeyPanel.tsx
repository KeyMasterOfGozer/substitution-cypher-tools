import { useMemo } from 'react';
import { letterCounts, unusedLetters } from '../core/alphabet.ts';
import { readTypedLetter } from '../core/key.ts';
import { selectFocusedCipher, usePuzzle } from '../state/store.ts';
import { AlphabetSetting } from './AlphabetSetting.tsx';

function KeyEntry({ cipher, count }: { cipher: string; count: number }) {
  const guess = usePuzzle((s) => s.key[cipher] ?? '');
  const inConflict = usePuzzle((s) => s.conflicted.has(cipher));
  const isFocused = usePuzzle((s) => selectFocusedCipher(s) === cipher);
  const setGuess = usePuzzle((s) => s.setGuess);
  const clearGuess = usePuzzle((s) => s.clearGuess);

  return (
    <label
      className={[
        'flex flex-col items-center gap-0.5 rounded-md border px-1 py-1',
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
        onFocus={(e) => e.target.select()}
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
      <span className="text-[10px] leading-3 text-slate-400 dark:text-slate-500" title={`${cipher} appears ${count} times`}>
        ×{count}
      </span>
    </label>
  );
}

/** The current key: every cipher letter in the text with its guess, plus the unused plaintext letters. */
export function KeyPanel() {
  const parsed = usePuzzle((s) => s.parsed);
  const key = usePuzzle((s) => s.key);
  const alphabet = usePuzzle((s) => s.alphabet);

  const counts = useMemo(() => letterCounts(parsed), [parsed]);
  const ciphers = useMemo(
    () => [...parsed.cipherLetters].sort((a, b) => a.localeCompare(b, 'en')),
    [parsed],
  );
  const unused = unusedLetters(alphabet, key);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="mb-2 text-sm font-semibold">Key</h2>
        <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
          Cipher letters in the text, with how often each appears. Type here to guess without hunting for a box.
        </p>
        <div className="flex flex-wrap gap-1">
          {ciphers.map((cipher) => (
            <KeyEntry key={cipher} cipher={cipher} count={counts.get(cipher) ?? 0} />
          ))}
        </div>
      </div>
      <div className="text-sm">
        <span className="font-medium">Unused plaintext letters: </span>
        {unused.length === 0 ? (
          <span className="text-slate-500 dark:text-slate-400">none</span>
        ) : (
          <span className="font-mono tracking-wider text-slate-700 dark:text-slate-300">{unused.join(' ')}</span>
        )}
      </div>
      <AlphabetSetting />
    </div>
  );
}
