import { useId, useRef, useState } from 'react';
import {
  encrypt,
  invertKey,
  keyFromKeyword,
  keyedAlphabet,
  lettersOf,
  parsePuzzleFile,
  randomEncryption,
  toPuzzleFile,
  type KeywordMode,
} from '../core/puzzle.ts';
import { usePuzzle } from '../state/store.ts';
import { BUTTON, INPUT } from './ui.ts';

const PRIMARY = `${BUTTON} border-teal-700 bg-teal-700 text-white hover:bg-teal-800 disabled:hover:bg-teal-700 dark:border-teal-600 dark:bg-teal-700 dark:hover:bg-teal-600 dark:disabled:hover:bg-teal-700`;

/** Copies text, returning a message for the status line. */
export async function copyText(text: string): Promise<string> {
  try {
    await navigator.clipboard.writeText(text);
    return 'Copied.';
  } catch {
    return 'Couldn’t copy; select the text and copy it by hand.';
  }
}

function saveFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group border-t border-slate-200 py-3 first:border-t-0 first:pt-0 last:pb-0 dark:border-slate-800">
      <summary className="cursor-pointer select-none text-sm font-medium">{title}</summary>
      <div className="mt-3 space-y-3 text-sm">{children}</div>
    </details>
  );
}

/** Saves the puzzle (text, key, alphabet) as a JSON file, or opens one. */
function PuzzleFiles() {
  const cipherText = usePuzzle((s) => s.cipherText);
  const loadPuzzle = usePuzzle((s) => s.loadPuzzle);
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  return (
    <Section title="Save or open a puzzle file">
      <p className="text-xs text-slate-500 dark:text-slate-400">
        A puzzle file holds the ciphertext, your guesses and the alphabet, so you can carry on elsewhere or share your
        progress. Opening one replaces the current puzzle (Undo brings it back) and adds any extra letters it uses to the alphabet.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={BUTTON}
          disabled={cipherText.trim() === ''}
          onClick={() => {
            const { cipherText, key, alphabet } = usePuzzle.getState();
            saveFile(`puzzle-${new Date().toISOString().slice(0, 10)}.json`, toPuzzleFile({ cipherText, key, alphabet }), 'application/json');
            setMessage({ text: 'Saved.' });
          }}
        >
          Save puzzle file
        </button>
        <button type="button" className={BUTTON} onClick={() => fileInput.current?.click()}>
          Open puzzle file…
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-label="Puzzle file to open"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              const puzzle = parsePuzzleFile(await file.text());
              loadPuzzle(puzzle);
              setMessage({ text: `Opened ${file.name}.` });
            } catch (error) {
              setMessage({ text: error instanceof Error ? error.message : String(error), error: true });
            }
          }}
        />
      </div>
      <p role="status" aria-live="polite" className={message?.error ? 'text-rose-700 dark:text-rose-300' : 'text-slate-600 dark:text-slate-400'}>
        {message?.text}
      </p>
    </Section>
  );
}

function ModeChoice({ mode, onChange }: { mode: KeywordMode; onChange: (mode: KeywordMode) => void }) {
  const name = useId();
  return (
    <fieldset className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      <legend className="sr-only">Where the keyword goes</legend>
      <label className="flex items-center gap-1.5">
        <input type="radio" name={name} checked={mode === 'cipher'} onChange={() => onChange('cipher')} />
        Keyword starts the cipher alphabet (usual)
      </label>
      <label className="flex items-center gap-1.5">
        <input type="radio" name={name} checked={mode === 'plain'} onChange={() => onChange('plain')} />
        Keyword starts the plain alphabet
      </label>
    </fieldset>
  );
}

/** The plain and cipher alphabets a keyword gives, lined up. */
function AlphabetPair({ keyword, mode, alphabet }: { keyword: string; mode: KeywordMode; alphabet: readonly string[] }) {
  const keyed = keyedAlphabet(keyword, alphabet);
  const plain = mode === 'cipher' ? alphabet : keyed;
  const cipher = mode === 'cipher' ? keyed : alphabet;
  return (
    <div className="overflow-x-auto">
      <table className="font-mono text-xs">
        <tbody>
          <tr>
            <th scope="row" className="pr-2 text-left font-sans font-medium text-slate-500 dark:text-slate-400">
              Plain
            </th>
            {plain.map((l, i) => (
              <td key={i} className="w-4 text-center">
                {l}
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row" className="pr-2 text-left font-sans font-medium text-slate-500 dark:text-slate-400">
              Cipher
            </th>
            {cipher.map((l, i) => (
              <td key={i} className="w-4 text-center font-semibold text-teal-700 dark:text-teal-300">
                {l}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Fills in the key from a guessed keyword. */
function KeywordKey() {
  const id = useId();
  const parsed = usePuzzle((s) => s.parsed);
  const alphabet = usePuzzle((s) => s.alphabet);
  const setGuesses = usePuzzle((s) => s.setGuesses);
  const [keyword, setKeyword] = useState('');
  const [mode, setMode] = useState<KeywordMode>('cipher');
  const [message, setMessage] = useState('');

  const hasText = parsed.letterCount > 0;
  return (
    <Section title="Fill in the key from a keyword">
      <p className="text-xs text-slate-500 dark:text-slate-400">
        For keyword ciphers: the keyword (repeated letters dropped) followed by the rest of the alphabet. Filling in sets
        a guess for every cipher letter in the text (Undo takes it back).
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="text-xs font-medium">
          Keyword
        </label>
        <input
          id={id}
          value={keyword}
          onChange={(e) => {
            setKeyword(e.target.value);
            setMessage('');
          }}
          spellCheck={false}
          autoComplete="off"
          placeholder="e.g. ZEBRAS"
          className={`${INPUT} w-40 font-mono uppercase`}
        />
        <button
          type="button"
          className={PRIMARY}
          disabled={!hasText || keyword.trim() === ''}
          onClick={() => {
            const key = keyFromKeyword(keyword, alphabet, mode);
            const guesses = Object.fromEntries(parsed.cipherLetters.filter((c) => key[c]).map((c) => [c, key[c]!]));
            setGuesses(guesses);
            const filled = Object.keys(guesses).length;
            setMessage(`Filled in ${filled} of ${parsed.cipherLetters.length} cipher letters.`);
          }}
        >
          Fill in the key
        </button>
      </div>
      <ModeChoice mode={mode} onChange={setMode} />
      <AlphabetPair keyword={keyword} mode={mode} alphabet={alphabet} />
      <p role="status" aria-live="polite" className="text-slate-600 dark:text-slate-400">
        {hasText ? message : 'Build a workspace first.'}
      </p>
    </Section>
  );
}

/** Encrypts a plaintext to make a practice puzzle. */
function PracticePuzzle() {
  const ids = useId();
  const alphabet = usePuzzle((s) => s.alphabet);
  const loadPuzzle = usePuzzle((s) => s.loadPuzzle);
  const [plaintext, setPlaintext] = useState('');
  const [keyword, setKeyword] = useState('');
  const [noSelf, setNoSelf] = useState(true);
  const [ciphertext, setCiphertext] = useState('');
  const [message, setMessage] = useState('');

  const outside = keyword.trim() ? lettersOf(plaintext).filter((l) => !alphabet.includes(l)) : [];

  return (
    <Section title="Make a practice puzzle">
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Type or paste any text and encrypt it with a random key (or a keyword), then solve it here.
      </p>
      <label htmlFor={`${ids}-text`} className="sr-only">
        Plaintext to encrypt
      </label>
      <textarea
        id={`${ids}-text`}
        value={plaintext}
        onChange={(e) => setPlaintext(e.target.value)}
        rows={3}
        placeholder="Plaintext to encrypt"
        className={`${INPUT} block w-full resize-y font-mono`}
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2 text-xs font-medium">
          Keyword (optional)
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            spellCheck={false}
            autoComplete="off"
            placeholder="random key"
            className={`${INPUT} w-36 font-mono uppercase`}
          />
        </label>
        {!keyword.trim() && (
          <label className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={noSelf} onChange={(e) => setNoSelf(e.target.checked)} />
            No letter stands for itself
          </label>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={PRIMARY}
          disabled={plaintext.trim() === ''}
          onClick={() => {
            const encryption = keyword.trim()
              ? invertKey(keyFromKeyword(keyword, alphabet, 'cipher'))
              : randomEncryption(lettersOf(plaintext), noSelf);
            setCiphertext(encrypt(plaintext, encryption));
            setMessage('');
          }}
        >
          Encrypt
        </button>
        <button
          type="button"
          className={BUTTON}
          disabled={ciphertext === ''}
          onClick={() => {
            loadPuzzle({ cipherText: ciphertext });
            setMessage('Loaded as the current puzzle (Undo brings the old one back).');
            document.querySelector('[aria-label="Cipher workspace"]')?.scrollIntoView({ behavior: 'smooth' });
          }}
        >
          Solve it here
        </button>
        <button
          type="button"
          className={BUTTON}
          disabled={ciphertext === ''}
          onClick={async () => setMessage(await copyText(ciphertext))}
        >
          Copy
        </button>
      </div>
      {outside.length > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          Not in the alphabet, so left as they are: <span className="font-mono">{outside.join(' ')}</span>
        </p>
      )}
      {ciphertext && (
        <pre aria-label="Encrypted text" className="whitespace-pre-wrap break-words rounded-md bg-slate-100 p-3 font-mono dark:bg-slate-800">
          {ciphertext}
        </pre>
      )}
      <p role="status" aria-live="polite" className="text-slate-600 dark:text-slate-400">
        {message}
      </p>
    </Section>
  );
}

/** Puzzle files, keyword keys and practice puzzles. */
export function Tools() {
  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold">Tools</h2>
      <PuzzleFiles />
      <KeywordKey />
      <PracticePuzzle />
    </div>
  );
}
