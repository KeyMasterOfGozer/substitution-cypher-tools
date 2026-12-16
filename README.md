# Substitution Cipher Tools

A browser workspace for solving simple substitution ciphers by hand. Paste in a ciphertext and every letter gets a solution box above it; type a guess into one box and every box over the same cipher letter fills in.

Everything runs locally in your browser. Your text is never sent anywhere.

Live site: https://keymasterofgozer.github.io/substitution-cypher-tools/

## Features

- Solution box over every cipher letter; a guess fills every matching box
- Focus jumps to the next unsolved box; arrow keys, Home/End, Space and Backspace to move
- Same-letter highlighting, and conflict highlighting when two cipher letters share a guess
- Key panel in frequency order with counts and percentages, next to the selected dictionary's letter frequencies (used letters faded), plus the unused plaintext letters
- Letter pairs and doubled letters, compared with the dictionary's
- Plaintext alphabet setting for extra letters such as Þ and Ŋ
- Undo/redo (Ctrl/⌘+Z, Ctrl/⌘+Shift+Z), reset, and copying out the plaintext
- Autosave in the browser (`localStorage`); nothing leaves your machine
- Dictionary picker: an English word-frequency list, downloaded once and kept in the browser (IndexedDB), loaded in a background worker
- Substitution variants: English with thorn (th → þ) and with thorn and eng (ng → ŋ) built in, plus your own rule sets, generated in the browser; rules can have exceptions (keep the th in lighthouse), with suggested compound words to review and an option to keep both spellings; download any list as a text file
- Live word matching: under each cipher word, the number of dictionary words that fit its letter pattern and your guesses; click it for the most common matches, and click a match to fill in the word
- Game mode: match counts stay hidden behind a `?` until you take a hint, and solved words earn points by length, less for each hint
- Configuration section at the top of the page for the dictionary and game mode; it folds away once a dictionary is chosen
- Decode button: solves the puzzle automatically from the dictionary (fewest-matches word first, most common matches first, backing up on dead ends), fills in the most likely solution as one undoable step, lists alternatives, and shows the closest tries when nothing fits; names are allowed as one unknown word
- Save and open puzzle files (JSON), fill in the key from a keyword, and make practice puzzles by encrypting your own text

See [PLAN.md](PLAN.md) for the full plan and milestones.

## Development

Requires Node 22.12 or later (see `.nvmrc`).

```bash
npm install
npm run dev        # start the dev server
npm test           # run the unit tests
npm run build      # type-check and build into dist/
npm run preview    # serve the built site locally
```

## Word lists

Dictionaries live in `public/dictionaries/` with a `manifest.json`. They're trimmed from larger frequency lists with:

```bash
npm run build:wordlist -- --source ../WordSearch/wikipedia-word-frequency/results/enwiki-2023-04-13.txt \
  --id en-wiki-50 --name "English (Wikipedia, words used 50+ times)" --language en --min-count 50
```

See the comment at the top of `scripts/build-wordlist.mjs` for all options. The English list comes from [wikipedia-word-frequency](https://github.com/IlyaSemenov/wikipedia-word-frequency) (MIT), counted from Wikipedia text.

## Deployment

Pushing to `main` runs `.github/workflows/deploy.yml`, which tests, builds and publishes the site to GitHub Pages. In the repo settings, Pages must be set to **Source: GitHub Actions**.

## Layout

- `src/core/`: cipher logic in plain TypeScript, with no React or DOM code
- `src/`: the React app
- `tests/`: Vitest unit tests for `src/core/`

## License

Not chosen yet.
