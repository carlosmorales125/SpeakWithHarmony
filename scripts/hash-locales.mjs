// Notes which English texts the translations were made from. Run it after every translation of a
// changed English text is updated: `node scripts/hash-locales.mjs`.
import { readFileSync, writeFileSync } from 'node:fs';
import { flatten, hashOf } from './lib/check-locales.mjs';

const folder = 'src/renderer/src/locales';
const english = flatten(JSON.parse(readFileSync(`${folder}/en.json`, 'utf8')));
const hashes = Object.fromEntries([...english].map(([key, text]) => [key, hashOf(text)]));
writeFileSync(`${folder}/translated-from.json`, `${JSON.stringify(hashes, null, 2)}\n`);
