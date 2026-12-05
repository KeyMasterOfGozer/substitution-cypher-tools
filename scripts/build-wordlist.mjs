#!/usr/bin/env node
/**
 * Trims a word-frequency list into a dictionary the site can load, and
 * records it in public/dictionaries/manifest.json.
 *
 * Input: one "word count" pair per line, most frequent first, as produced by
 * https://github.com/IlyaSemenov/wikipedia-word-frequency.
 *
 * Usage:
 *   node scripts/build-wordlist.mjs --source <file> --id en-wiki-50 \
 *     --name "English (Wikipedia, 50+ uses)" --language en --min-count 50 \
 *     [--letters a-z] [--punctuation "'-"] [--source-name ...] [--source-url ...] [--license ...]
 *
 * Words are lowercased. A word is kept only when its count is at least
 * --min-count and it is made of --letters (a character class body, default
 * a-z) plus the --punctuation characters (default apostrophe and hyphen),
 * starting and ending with a letter.
 */
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'dictionaries');
const MANIFEST = join(OUT_DIR, 'manifest.json');

const { values: opts } = parseArgs({
  options: {
    source: { type: 'string' },
    id: { type: 'string' },
    name: { type: 'string' },
    language: { type: 'string', default: 'en' },
    'min-count': { type: 'string', default: '50' },
    letters: { type: 'string', default: 'a-z' },
    punctuation: { type: 'string', default: "'-" },
    'source-name': { type: 'string', default: 'wikipedia-word-frequency' },
    'source-url': { type: 'string', default: 'https://github.com/IlyaSemenov/wikipedia-word-frequency' },
    license: { type: 'string', default: 'MIT (word counts from Wikipedia text)' },
  },
});

for (const required of ['source', 'id', 'name']) {
  if (!opts[required]) {
    console.error(`Missing --${required}. See the usage notes at the top of this script.`);
    process.exit(1);
  }
}
if (!/^[a-z0-9-]+$/.test(opts.id)) {
  console.error('--id may only contain a-z, 0-9 and hyphens.');
  process.exit(1);
}
const minCount = Number(opts['min-count']);
if (!Number.isInteger(minCount) || minCount < 1) {
  console.error('--min-count must be a positive whole number.');
  process.exit(1);
}

const escapeClass = (s) => s.replace(/[\\\]^-]/g, '\\$&');
const L = `[${opts.letters}]`;
const P = opts.punctuation ? `[${escapeClass(opts.punctuation)}]` : null;
const wordPattern = P ? new RegExp(`^${L}(?:(?:${L}|${P})*${L})?$`, 'u') : new RegExp(`^${L}+$`, 'u');

const lines = [];
let read = 0;
let belowCutoff = 0;
let rejected = 0;
const seen = new Set();

const input = createInterface({ input: createReadStream(opts.source, 'utf8'), crlfDelay: Infinity });
for await (const line of input) {
  read++;
  const [rawWord, rawCount, extra] = line.trim().split(/\s+/);
  const count = Number(rawCount);
  if (!rawWord || extra !== undefined || !Number.isInteger(count)) {
    rejected++;
    continue;
  }
  if (count < minCount) {
    belowCutoff++;
    continue;
  }
  const word = rawWord.toLocaleLowerCase(opts.language);
  if (!wordPattern.test(word) || seen.has(word)) {
    rejected++;
    continue;
  }
  seen.add(word);
  lines.push(`${word} ${count}`);
}

const text = lines.join('\n') + '\n';
const file = `${opts.id}.txt`;
writeFileSync(join(OUT_DIR, file), text);

const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : { dictionaries: [] };
const entry = {
  id: opts.id,
  name: opts.name,
  language: opts.language,
  file,
  words: lines.length,
  bytes: Buffer.byteLength(text),
  version: createHash('sha256').update(text).digest('hex').slice(0, 16),
  minCount,
  letters: opts.letters,
  punctuation: opts.punctuation,
  source: { name: opts['source-name'], url: opts['source-url'], file: basename(opts.source), license: opts.license },
};
manifest.dictionaries = [...manifest.dictionaries.filter((d) => d.id !== opts.id), entry].sort((a, b) =>
  a.id.localeCompare(b.id),
);
writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');

console.log(
  `${file}: kept ${lines.length.toLocaleString()} of ${read.toLocaleString()} lines ` +
    `(${belowCutoff.toLocaleString()} below ${minCount}, ${rejected.toLocaleString()} rejected), ` +
    `${(entry.bytes / 1e6).toFixed(1)} MB, version ${entry.version}`,
);
