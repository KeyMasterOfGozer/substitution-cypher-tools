# Substitution Cipher Tools

A browser workspace for solving simple substitution ciphers by hand. Paste in a ciphertext and every letter gets a solution box above it; type a guess into one box and every box over the same cipher letter fills in.

Everything runs locally in your browser. Your text is never sent anywhere.

Live site: https://keymasterofgozer.github.io/substitution-cypher-tools/

## Features

- Solution box over every cipher letter; a guess fills every matching box
- Focus jumps to the next unsolved box; arrow keys, Home/End, Space and Backspace to move
- Same-letter highlighting, and conflict highlighting when two cipher letters share a guess
- Key panel with letter counts, and the list of unused plaintext letters
- On-screen keyboard, including extra letters such as Þ and Ŋ added to the plaintext alphabet
- Undo/redo (Ctrl/⌘+Z, Ctrl/⌘+Shift+Z) and reset
- Autosave in the browser (`localStorage`); nothing leaves your machine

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

## Deployment

Pushing to `main` runs `.github/workflows/deploy.yml`, which tests, builds and publishes the site to GitHub Pages. In the repo settings, Pages must be set to **Source: GitHub Actions**.

## Layout

- `src/core/`: cipher logic in plain TypeScript, with no React or DOM code
- `src/`: the React app
- `tests/`: Vitest unit tests for `src/core/`

## License

Not chosen yet.
