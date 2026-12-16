# Substitution Cipher Tools: Project Plan

## Goal

A browser tool for solving simple substitution ciphers by hand. The user enters a ciphertext, and the tool turns it into an interactive workspace modeled on the one at [decipher.wtf](https://decipher.wtf/): every ciphertext letter gets an empty solution box above it. When the user puts a letter in one solution box, every other box over the same ciphertext letter fills in too.

After the first version, the tool grows dictionary-based help: word-frequency lists (including variants such as English written with thorn, Þ, for "th"), and live counts of the dictionary words each cipher word could still be.

## Requirements

These are the project's fixed requirements:

1. **The GUI is browser-based.**
2. **Processing is local, in the browser.** No backend and no network calls besides loading the site's own files. The ciphertext never leaves the user's machine.
3. **Cipher workspace.** Entering a ciphertext builds a workspace of solution boxes, each with its ciphertext letter underneath. Putting a letter in a solution box fills every other solution box that has the same ciphertext letter.

## Decisions so far

| Topic | Decision |
|---|---|
| Hosting | GitHub Pages, from a public GitHub repo |
| Stack | React + Vite + TypeScript, matching the diceroller frontend |
| Already-used letters | Allow them, and highlight the conflict |
| Plaintext alphabet | Configurable, not fixed to A–Z, so letters like Þ and Ŋ can be used. A workspace setting in Part 1, then supplied by the selected dictionary in Part 2 |

Everything else below is a proposal and can change.

## Reference behavior (decipher.wtf)

Notes on how the reference workspace behaves (behavior only; this project will have its own look):

- Each letter is a solution box with its ciphertext letter underneath. Spaces and punctuation (`,` `.`) appear in the text but have no box.
- Lines wrap between words, never in the middle of one.
- The focused box is highlighted, and every other box over the same ciphertext letter gets a lighter highlight.
- Entering a letter fills it in everywhere that ciphertext letter appears. Focus then moves to the next empty box.
- A plaintext letter that's already in use can't be used again: its on-screen key turns gray. (This project allows it instead; see below.)
- It has an on-screen keyboard with a delete key, ←/→ buttons to move between boxes, and a reset button.
- Its hints, "give up" and the solved check are game features for its daily puzzle. They don't apply here, because this tool has no known answer.

## Part 1: the cipher workspace (initial site)

### Input

- A text area where the user pastes or types the ciphertext, plus a button to build the workspace from it.
- Letters are compared case-insensitively and shown in uppercase.
- Line breaks in the input are kept.

### Workspace layout

- One **cell** per character of the ciphertext.
- A letter cell has two parts stacked vertically: an editable one-character **solution box** on top, and the read-only **ciphertext letter** underneath.
- Spaces, digits and punctuation are shown as-is with no box, and they are not part of the key.
- Cells are grouped into words, and lines wrap only between words.
- Text is handled by Unicode code points, not JavaScript string units, so symbols like Þ and Ŋ always count as one letter.

### Plaintext alphabet

- The workspace has a **plaintext alphabet** setting, A–Z by default. The user can add letters such as Þ and Ŋ.
- A solution box accepts any single letter, typed or pasted, including ones outside A–Z.
- No on-screen keyboard (decided): phones bring up their own keyboard and computers have a physical one. Letters like Þ are typed with the system's own tools (e.g. a phone keyboard language that has them, or the macOS Character Viewer) or pasted.
- In Part 2, selecting a dictionary sets the alphabet from that dictionary's letters.

### Linked fill

- The app keeps a single **key**: a mapping from ciphertext letter to plaintext letter.
- Entering a letter in any solution box sets `key[cipherLetter] = letter`, and every box over that ciphertext letter shows it.
- Deleting the letter in a box removes that ciphertext letter from the key, which clears all of its boxes.
- Entering a different letter in a filled box replaces the mapping everywhere.
- The screen is always drawn from the key, so the boxes can never disagree.

### Already-used letters: allow and highlight

In a simple substitution, two ciphertext letters can't share a plaintext letter. Unlike the reference, this tool **allows** it:

- A plaintext letter that's already assigned to another ciphertext letter can still be entered.
- Every box of every ciphertext letter mapped to that plaintext letter gets a **conflict highlight**, distinct from the focus and same-letter highlights.
- The highlight clears as soon as only one ciphertext letter is mapped to that plaintext letter again.
- The key panel marks conflicting letters too.

This lets the user try out a guess without first undoing an earlier one. Blocking or moving the letter could be added later as a setting.

### Navigation and focus

- Clicking a box focuses it.
- After a letter is entered, focus moves to the next empty box.
- Arrow keys and Tab/Shift+Tab move between boxes. Backspace on an empty box moves back.
- The focused box and every box sharing its ciphertext letter are highlighted.

### Supporting panels

- **Key panel**: a table of the current mapping, editable directly, listing unused plaintext letters.
- **Alphabet setting** for adding letters like Þ and Ŋ.
- **Reset** (clear the key, keep the ciphertext) and **undo/redo**.
- **Autosave** of the ciphertext, key and alphabet to the browser's `localStorage` (under a project-specific name), restored on reload. Undo history isn't saved.
- **Rebuilding an edited ciphertext** keeps the guesses for cipher letters that are still in the text, so fixing a typo loses nothing. For a new puzzle, **Reset guesses** clears them (one undoable step).

## Part 2: dictionaries and word matching

### Word-frequency lists

- **Source:** frequency lists such as [IlyaSemenov/wikipedia-word-frequency](https://github.com/IlyaSemenov/wikipedia-word-frequency) (MIT license, counts from Wikipedia), already used in the WordSearch project. Format: one `word count` pair per line, most frequent first.
- **Size:** the full English list (`enwiki-2023-04-13.txt`) has 2.77M words and is 35 MB, mostly rare junk. Measured cutoffs:

  | Keep words with count ≥ | Words | Size | Gzipped |
  |---|---|---|---|
  | 50 | 481k | 6.1 MB | 2.7 MB |
  | 100 | 295k | 3.9 MB | — |
  | 1,000 | 64k | 0.9 MB | — |

- **Build script:** `scripts/build-wordlist.mjs` reads a source list, drops words below a cutoff and words with characters outside the language's alphabet, and writes a trimmed list into `public/dictionaries/`, plus a `manifest.json` listing the available lists. Only these trimmed lists are committed, never the 324 MB source repo.
- **Built (milestone 7):** `en-wiki-50`, English words used 50+ times, made of a–z plus apostrophes and hyphens (so `don't` and `well-known` are kept; accented words and other scripts are dropped): 455,568 words, 5.8 MB, 2.5 MB gzipped. The source is credited in the README and the site footer.

### Loading and caching

- Lists load on demand, the first time they're needed, and the workspace works without one.
- Parsing and indexing run in a **Web Worker**, so the page doesn't freeze.
- Downloaded word lists are saved in the browser's IndexedDB (via Dexie), so each list is downloaded once and later visits are instant. Generated variants are not saved: they're regenerated from the saved base list, which is fast (see below).

### Substitution rule sets (thorn, eng, …)

- A **rule set** is an ordered list of string replacements applied to every word of a base list, for example `th → þ` and `ng → ŋ`.
- A **dictionary** is a base list plus an optional rule set. "English with thorn" = English list + `th → þ`.
- Variants are generated in the browser rather than shipped as extra files. Rewriting the 456k-word list takes about 150 ms (measured in Node); with indexing, switching to a variant takes about a second in the browser. Words that become identical after replacement have their counts added together.
- The plaintext alphabet of the result is the set of letters its words use. Selecting the thorn dictionary sets the workspace alphabet to include Þ.
- Note: a plain `th → þ` also rewrites words like "lighthouse", where t and h are separate sounds. Rules can have exceptions (see below).
- A **dictionary manager** creates, names, edits and deletes rule sets, picks the active dictionary, and downloads a generated list as a file. Arbitrary new substitutions don't need any code changes.
- **Built (milestone 9):** two built-in variants, *English with thorn* (th → þ) and *English with thorn and eng* (th → þ, ng → ŋ), which can be copied but not edited. Custom variants (a name, a base list and ordered rules) are saved in `localStorage`. The editor checks rules (only letters, apostrophes and hyphens), previews how many words change with examples, and offers th → þ / ng → ŋ presets and þ / ŋ insert buttons. Choosing a dictionary adds its letters to the workspace alphabet; it never removes any. Rules were plain replace-all at this point; exceptions came next.
- **Built (after milestone 10): rule exceptions.** Each rule can list exceptions: words, or parts of words, where its `from` is left alone (a `from` that lies fully inside an exception is kept, so `thouse` covers lighthouse, boathouse and outhouse). Exceptions are matched against the word as it is when that rule runs, so they work for any substitution, not only th → þ. A *keep both spellings* option adds the fully replaced spelling as well, so either matches. A *Suggest compound words* button lists words where `from` falls across a split into two common words (both among the 30,000 most common, 3+ letters): "likely" when both parts have 4+ letters (light|house, priest|hood), "less likely" otherwise (fat|her). Suggestions are only hints and need review (feat|hers is not a compound). The built-in variants stay plain replace-all; copy one to add exceptions.

### Live word-match counts

- **Index:** each dictionary word is grouped by its letter **pattern**, the order in which new letters appear: `HELLO` → `ABCCD`, `THAT` → `ABCA`. A cipher word can only be a word with the same pattern, because a substitution keeps letter repeats.
- **Filtering:** a candidate fits the current key when:
  1. every solved position has the same letter as the guess, and
  2. no unsolved position uses a plaintext letter the key already assigns to a different ciphertext letter.
- **Display:** each cipher word gets a badge with its number of matching words, updated on every guess. Clicking or hovering the word shows the matches, most frequent first. A word with 0 matches is flagged, since it points to a wrong guess (or a word missing from the dictionary).
- **Conflicts give 0 matches:** if two ciphertext letters in one word map to the same plaintext letter, no dictionary word can fit, so the word always shows 0. That's expected; the conflict highlight already explains it, and the 0 badge should show it's caused by the conflict.
- **Cost:** in the count ≥ 50 English list, the largest pattern groups are `ABCDE` (32,632 words) and `ABCDEF` (32,060). Python grouped all 481k words by pattern in under 2 seconds (measured). After each guess, only cipher words containing the changed ciphertext letter are refiltered, which should take a few milliseconds each (estimate).
- Clicking a match fills in the whole word as one undoable step (milestone 10).

### More analysis tools

- **Frequency analysis:** count each ciphertext letter, with bigrams and doubled letters, compared with the selected dictionary's letter frequencies.
- **Export/import** of a puzzle and its key as JSON, and copying out the plaintext.
- **Puzzle tools:** build a key from a keyword, and encrypt a plaintext to make practice puzzles.
- **Built (milestone 10):**
  - The key panel lists cipher letters most common first, with count and share. Under it, the selected dictionary's letters, most common first with their share of running text (each word weighted by its count); letters already guessed are faded.
  - A "Letter pairs and doubled letters" section compares the ciphertext's most common pairs and doubles (with what they decode to so far) against the dictionary's.
  - Puzzle files (JSON with the text, key and alphabet) can be saved and opened; opening adds letters to the alphabet but never removes any, since undo doesn't cover the alphabet. "Copy plaintext" copies the text with `_` for unsolved letters.
  - Keyword keys: the keyword (repeats dropped) then the rest of the alphabet, as the cipher or the plain alphabet, filled in as one undoable step.
  - Practice puzzles: encrypt any text with a random key (optionally with no letter standing for itself) or a keyword, then load it as the puzzle.

### Automatic decoding (milestone 11)

The method a person uses with the match counts, done by the computer:

1. Take the unsolved cipher word with the fewest matching dictionary words.
2. Try its matches, most common first. After each try, narrow every other word's matches; if any word is left with none, the try fails and the next match is tried.
3. Otherwise move on to the next word with the fewest matches. When every match for a word fails, back up to the previous word and try its next match.

- **Built:** `src/core/solver.ts` has two parts:
  - **`Solver`:** one search over private copies of the key, so the puzzle and its undo history are untouched. Each word keeps its own shrinking match list, and only the new guesses are checked after each try. It branches on at most the first N matches of a word (default 100; 25–250 can be chosen), but the "left with none" test always uses the full count. It runs in slices, so the worker yields between them, a Stop request gets through, and live matching keeps working. Time limit: 30 seconds.
  - **`Decoder`:** runs the search in passes. The full 455k list is full of rare junk ("byutv", "wir"), so the first pass uses only the 20,000 most common words, then 100,000, then all of them. After that, one unknown word (a name) is allowed. A pass with a bigger list and a pass with one more unknown word count as the same level. All solutions are compared on one score: the sum of log₂ ranks, plus 17 for each unknown word, so common words plus one name beat every word known but some of them junk. A word that matches nothing in the whole list doesn't use up the allowance; one that only rarer words fit does. After its first solution, a pass keeps looking for up to 5,000 more tries (up to 1,000 solutions) and ranks what it finds. Decoding also runs one level past the first that finds solutions, because a reading with one word rarer than the list allows can beat junk that fits it ("All that glitters": "glitters" is ranked 113,556th). Each solution is listed once.
  - **Results:** the most likely solution is filled in as one undoable step, with alternatives below ("Use this"). If nothing fits, it shows the best near-solutions instead: the points where a try failed, with any word that had only one match left filled in. Words that no dictionary word fits at all are listed.
  - **Measured on the 455k English list:** 20 sample sentences, each under 3 different keys, with no guesses to start from: 99.1% of letters right, 42 of 60 exactly right (the rest miss only letters used just in a name). About 1 second on average, 6–7 seconds at worst. Names such as Zebulon and Philomena come out right.
  - **Limits:**
    - Words with the same letter pattern can't be told apart without context (dog/god, wet/met), so the most common one wins and the other is in the alternatives.
    - Very short texts are ambiguous.
    - Several names in a short text leave too few letters pinned down, so the result can be junk; the near-solutions are the better guide then.

### Game mode (milestone 12)

An optional mode, switched on under Configuration, that makes the match counts cost something.

- **Hints:** every word's count starts as a `?`. Clicking it shows the count (first hint). Clicking the count offers the matching words (second hint), with the cost on the button. A revealed count stays live as guesses change. Nothing hidden shows in the tooltip, label or badge colour.
- **Points:** 10 for each letter after the first (5 for a one-letter word); a repeated word counts once. Showing the count takes 20% off that word, and showing the words another 40%, so a five-letter word is worth 40, then 32, then 16. The numbers are in `SCORING` in `src/core/game.ts`.
- **Solved:** there's no known answer, so a word is solved when it's filled in, has no conflict and reads as a dictionary word. The list has every one- and two-letter combination and 61% of the three-letter ones, so short words must also be common: the top 5,000 for two or three letters, the top 50,000 for four. Any word of five or more letters counts. One-letter, uncommon and unknown words (names) score once the puzzle is complete: every letter guessed, no conflicts, and no more than one word, or a fifth of them, missing from the dictionary. The finished message names the uncommon ones, since one could be a wrong guess.
- **Score:** always worked out from the current guesses, so changing a guess takes its points back and nothing can be earned twice.
- **Hints aren't refunded:** they're saved per puzzle text (the last 20 puzzles), apart from the undo history. Undo, reloading and turning the mode off and on keep them; *Start over* clears them along with the guesses, and can't be undone (undo would bring the guesses back without their hints). Fixing a typo in the ciphertext keeps them too.
- **Decode** is off in game mode, and a puzzle that has been decoded doesn't score until it's started over. Looking at the counts with game mode off isn't tracked.

## Technical approach

- **Hosting:** GitHub Pages from a public repo. A GitHub Actions workflow (GitHub's standard Pages workflow) builds the site and publishes it on every push to `main`, free for public repos. Vite's `base` is set to `/substitution-cypher-tools/` for the Pages URL. Hosting only serves the static files, so the ciphertext still never leaves the browser.
- **Stack**, mirroring diceroller's frontend:
  - React, Vite, TypeScript.
  - Zustand for the shared state (ciphertext, key, active dictionary, undo history).
  - `localStorage` (via Zustand's persist middleware) for autosaving the current puzzle; Dexie (IndexedDB) for cached dictionaries and, later, saved puzzles.
  - Tailwind CSS, plus Radix UI for popovers, tooltips and dialogs.
- **Pure core:** the cipher, pattern, matching, frequency and substitution logic lives in `src/core/` as plain TypeScript with no React, so it can be tested on its own and would survive a change of UI framework.
- **Tests:** Vitest for `src/core/`.
- **Local development:** `npm run dev` (Vite dev server), `npm test`, `npm run build`.

### Proposed layout

```
substitution-cypher-tools/
├── .github/workflows/deploy.yml   # build + publish to GitHub Pages
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
├── public/
│   └── dictionaries/              # trimmed word lists + manifest.json
├── scripts/
│   └── build-wordlist.mjs         # trims source frequency lists
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── core/                      # pure TypeScript, no React
│   │   ├── cipher.ts              # parse text, key edits, conflicts
│   │   ├── patterns.ts            # letter patterns, index, matching
│   │   ├── substitutions.ts       # rule sets, generating variants
│   │   └── frequency.ts
│   ├── workers/
│   │   └── dictionary.worker.ts   # load, transform, index lists
│   ├── state/
│   │   └── store.ts               # Zustand store
│   ├── db/
│   │   └── db.ts                  # Dexie schema
│   └── components/                # Workspace, KeyPanel, DictionaryPanel,
│                                  # WordMatches, DictionaryManager, ...
├── tests/                         # Vitest specs for src/core
├── PLAN.md
└── README.md
```

## Milestones

**Part 1: initial site** (done)

1. **Skeleton:** Vite + React + TypeScript, Tailwind, Vitest, README. Create the public GitHub repo, add the Pages workflow, and turn Pages on, so every later milestone goes live as soon as it's pushed.
2. **Parse and render:** ciphertext input → cells with boxes and ciphertext letters, wrapping between words.
3. **Linked fill:** the key in the store, entering and clearing letters, every matching box updating.
4. **Navigation:** auto-advance, arrow keys, Backspace, focus and same-letter highlighting.
5. **Conflicts:** detect plaintext letters mapped from more than one ciphertext letter, and highlight them.
6. **Panels:** plaintext alphabet setting, key panel, reset, undo/redo, autosave. (An on-screen keyboard was built, then removed.)

**Part 2: dictionaries**

7. **Word lists** (done): the build script, the trimmed English list, loading in the worker, caching in IndexedDB.
8. **Word matching** (done): pattern index, per-word match counts, match list on click (a badge under each word opens it).
9. **Substitutions** (done): rule sets, generated variants (English with Þ, with Ŋ), the dictionary manager, setting the workspace alphabet from the selected dictionary.
10. **Analysis and polish** (done): frequency analysis, export/import, puzzle tools, mobile layout, accessibility.

**Part 3: automatic decoding**

11. **Decode button** (done): word-level backtracking search with common words first, the best solution filled in, alternatives listed, and near-solutions when nothing fits.

**Part 4: game**

12. **Game mode** (done): hidden match counts, hints that cost points, a score by word length, and the Configuration section at the top of the page.

## Open questions

- **Ciphertext symbols:** should digits or symbols in the ciphertext ever be treated as cipher letters, or only letters?
- **Apostrophes and hyphens:** is `don't` one word for matching, and should word lists keep such words?
- **Frequency cutoff:** is count ≥ 50 the right default, or should the user be able to pick a smaller, faster list?
- ~~**Substitution exceptions:**~~ Answered: keeping the th in compounds like lighthouse is better. Built as per-rule exceptions with suggested compound words and a keep-both option (a pronunciation dictionary such as CMUdict was considered but not chosen, since it only works for English th).
- **Other base languages:** the source repo also has German, French, Swedish and others. Should any of them ship in the first dictionary release?
