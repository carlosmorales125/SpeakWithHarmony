// `node scripts/check-locales.mjs es fr` lists what is wrong with these translations of the app,
// and with `--site` first, of the website.
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { localeProblems } from './lib/check-locales.mjs';

const [first, ...rest] = process.argv.slice(2);
const folder = first === '--site' ? 'site/src/i18n' : 'src/renderer/src/locales';
const read = (code) => JSON.parse(readFileSync(`${folder}/${code}.json`, 'utf8'));
for (const code of first === '--site' ? rest : [first, ...rest]) {
  const problems = localeProblems(read('en'), read(code));
  console.log(`${code}: ${problems.length === 0 ? 'fine' : `\n  ${problems.join('\n  ')}`}`);
  if (problems.length > 0) process.exitCode = 1;
}
