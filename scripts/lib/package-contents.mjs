// Checks what electron-builder put inside the app (electron-builder.config.mjs, afterPack).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { listPackage } from '@electron/asar';

/** What may be inside the app's archive: the built app, its package file and its dependencies. */
const ALLOWED = /^\/(package\.json$|out(\/|$)|node_modules(\/|$))/;
/** SQLite's binaries, named after the system they run on (`darwin-arm64.node`). */
const BINARY = /\/prebuilds\/([a-z0-9]+)-[^/]+\.node$/;
/** The speech engine, one package for each system (`sherpa-onnx-win-x64`). */
const SPEECH_ENGINE = /\/node_modules\/sherpa-onnx-(darwin|win|linux)-[a-z0-9]+(\/|$)/;

const SYSTEMS = { darwin: ['darwin'], win32: ['win32'], linux: ['linux'] };
const SPEECH_SYSTEMS = { darwin: 'darwin', win32: 'win', linux: 'linux' };

/** The files in a packaged app that don't belong there, such as another system's binaries. */
export function packageProblems(paths, platform) {
  return paths.filter((path) => {
    const normal = path.replaceAll('\\', '/');
    if (!ALLOWED.test(normal)) return true;
    const engine = SPEECH_ENGINE.exec(normal)?.[1];
    if (engine !== undefined && engine !== SPEECH_SYSTEMS[platform]) return true;
    const system = BINARY.exec(normal)?.[1];
    return system !== undefined && !SYSTEMS[platform].includes(system);
  });
}

/** Stops the build when the app holds something it must not, or lacks the speech engine. */
export function checkPackage({ appOutDir, electronPlatformName: platform, packager }) {
  const resources =
    platform === 'darwin'
      ? join(appOutDir, `${packager.appInfo.productFilename}.app`, 'Contents', 'Resources')
      : join(appOutDir, 'resources');
  const archive = join(resources, 'app.asar');
  if (!existsSync(archive)) throw new Error(`No app archive at ${archive}`);
  const paths = listPackage(archive, { isPack: false });
  const problems = packageProblems(paths, platform);
  if (problems.length > 0) {
    throw new Error(`The app holds files it must not:\n${problems.slice(0, 20).join('\n')}`);
  }
  if (!paths.some((path) => SPEECH_ENGINE.test(path.replaceAll('\\', '/')))) {
    throw new Error('The app lacks its speech engine');
  }
}
