# Substitution Cipher Tools

A browser workspace for solving simple substitution ciphers by hand. Paste in a ciphertext and every letter gets a solution box above it; type a guess into one box and every box over the same cipher letter fills in.

Everything runs locally in your browser. Your text is never sent anywhere.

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
