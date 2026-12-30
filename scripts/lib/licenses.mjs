// The open-source licenses of everything Harmony ships, for About Harmony → Open-source licenses.
// A Vite plugin records the packages each bundle uses; the renderer's build writes
// `licenses.json` with those, the packages shipped unbundled, and Electron.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import process from 'node:process';

const LICENSE_FILE = /^(?:licen[cs]e|copying|ofl)(?:[.-].*)?$/i;

/** The folder of the package a module comes from, or null for the app's own code. */
export function packageOf(id) {
  const path = id.replace(/^\0/, '').replace(/\?.*$/, '');
  const at = path.lastIndexOf(`node_modules${sep}`);
  if (at === -1) return null;
  const rest = path.slice(at + `node_modules${sep}`.length).split(sep);
  const parts = rest[0]?.startsWith('@') ? 2 : 1;
  if (rest.length < parts || rest[0] === '.pnpm') return null;
  return path.slice(0, at + `node_modules${sep}`.length) + rest.slice(0, parts).join(sep);
}

/** A package's name, version, license and the text of its license file. */
export function readLicense(folder) {
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
  } catch {
    return null;
  }
  if (!manifest.name || !manifest.version) return null;
  const file = readdirSync(folder)
    .filter((name) => LICENSE_FILE.test(name))
    .sort((a, b) => a.length - b.length)[0];
  const license =
    typeof manifest.license === 'string' ? manifest.license : (manifest.license?.type ?? 'UNKNOWN');
  return {
    name: manifest.name,
    version: manifest.version,
    license,
    text: file ? readFileSync(join(folder, file), 'utf8').trim() : null,
  };
}

/** Packages that ship in `node_modules`, unbundled: the production dependencies and theirs. */
function shippedUnbundled(root) {
  const output = execFileSync('pnpm', ['licenses', 'list', '--prod', '--json'], {
    cwd: root,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  return Object.values(JSON.parse(output)).flatMap((packages) =>
    packages.flatMap(({ paths }) => paths),
  );
}

/** The speech models people download, and the libraries inside the speech engine's binaries. */
const SPEECH = [
  ['Supertonic 3 (Supertone Inc.)', '3', 'BigScience Open RAIL-M', 'supertonic-3.txt'],
  ['Whisper small (OpenAI), converted for sherpa-onnx', 'small', 'MIT', 'whisper.txt'],
  ['Silero VAD', '4', 'MIT', 'silero-vad.txt'],
  ['sherpa-onnx (k2-fsa)', '1.13.8', 'Apache-2.0', 'sherpa-onnx.txt'],
  ['ONNX Runtime (Microsoft)', '1', 'MIT', 'onnxruntime.txt'],
];

const seen = new Set();

/** Records the packages a bundle uses. With `write`, also writes `licenses.json` into it. */
export function licenses({ root, write = false }) {
  return {
    name: 'harmony-licenses',
    apply: 'build',
    // Every module, CSS included (fonts arrive as CSS).
    transform(_code, id) {
      const folder = packageOf(id);
      if (folder) seen.add(folder);
      return null;
    },
    generateBundle() {
      if (!write) return;
      const folders = new Set([...seen, ...shippedUnbundled(root)]);
      // Electron itself, and the fonts, whose CSS is inlined.
      const { devDependencies = {} } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
      for (const name of ['electron', ...Object.keys(devDependencies)]) {
        if (name !== 'electron' && !/^@fontsource(?:-variable)?\//.test(name)) continue;
        const folder = join(root, 'node_modules', ...name.split('/'));
        if (existsSync(folder)) folders.add(folder);
      }
      const list = new Map();
      for (const folder of folders) {
        const entry = readLicense(folder);
        if (entry) list.set(`${entry.name}@${entry.version}`, entry);
      }
      for (const [name, version, license, file] of SPEECH) {
        const text = readFileSync(join(root, 'legal/licenses', file), 'utf8').trim();
        list.set(name, { name, version, license, text });
      }
      const sorted = [...list.values()].sort((a, b) => a.name.localeCompare(b.name));
      this.emitFile({ type: 'asset', fileName: 'licenses.json', source: JSON.stringify(sorted) });
    },
  };
}
