// How `pnpm package` and the release workflow build the installers (electron-builder).
// Signing is optional: without the secrets below they are unsigned, which the download page
// explains. Tested in tests/unit/builder-config.test.ts.
//
// macOS: CSC_LINK (a Developer ID Application certificate, .p12 in base64) and CSC_KEY_PASSWORD
//   sign; APPLE_API_KEY (path to the .p8 file), APPLE_API_KEY_ID and APPLE_API_ISSUER notarize.
// Windows: Azure Trusted Signing with the variables in AZURE.
import process from 'node:process';
import { translateMicrophoneQuestion } from './scripts/lib/mac-texts.mjs';
import { checkPackage } from './scripts/lib/package-contents.mjs';

/** What goes into the app's archive: of SQLite, only what it needs at run time. */
const APP_FILES = [
  'out/**',
  'package.json',
  '!node_modules/better-sqlite3/{deps,src}/**',
  '!node_modules/node-addon-api/**',
];

/**
 * SQLite and the speech engine bring a binary for every system. Each installer keeps its own. The
 * speech engine has one package for each, such as `sherpa-onnx-win-x64`.
 */
const filesWithout = (systems, speechSystems) => [
  ...APP_FILES,
  `!**/prebuilds/{${systems}}-*.node`,
  `!**/node_modules/sherpa-onnx-{${speechSystems}}-*{,/**}`,
];

const AZURE = [
  'AZURE_TENANT_ID',
  'AZURE_CLIENT_ID',
  'AZURE_CLIENT_SECRET',
  'AZURE_SIGNING_ENDPOINT',
  'AZURE_SIGNING_ACCOUNT',
  'AZURE_CERTIFICATE_PROFILE',
];

export function builderConfig(env = process.env) {
  const macSigned = Boolean(env.CSC_LINK || env.CSC_NAME);
  const notarize =
    macSigned && Boolean(env.APPLE_API_KEY && env.APPLE_API_KEY_ID && env.APPLE_API_ISSUER);
  const azure = AZURE.every((name) => env[name]);
  return {
    appId: 'com.quanhex.harmony',
    productName: 'SpeakWithHarmony',
    copyright: 'Copyright © 2026 Quanhex LLC',
    artifactName: '${productName}-${version}-${os}-${arch}.${ext}',
    directories: { output: 'dist', buildResources: 'build' },
    // Read by the app: on these systems only a signed copy installs updates itself.
    extraMetadata: { harmonySigned: { darwin: macSigned, win32: azure } },
    publish: [
      {
        ...{ provider: 'github', owner: 'carlosmorales125', repo: 'SpeakWithHarmony' },
        releaseType: 'draft',
      },
    ],
    // SQLite and the speech engine ship ready-made binaries, so nothing is compiled here.
    npmRebuild: false,
    // Before signing.
    afterPack(context) {
      checkPackage(context);
      translateMicrophoneQuestion(context);
    },
    files: APP_FILES,
    extraResources: [
      { from: 'src/main/db/migrations', to: 'migrations' },
      { from: 'build/resources', to: 'icons' },
    ],
    // The speech engine loads its own libraries from beside it.
    asarUnpack: ['**/*.node', '**/node_modules/sherpa-onnx-*/**'],
    electronFuses: {
      runAsNode: false,
      enableNodeOptionsEnvironmentVariable: false,
      enableNodeCliInspectArguments: false,
      enableEmbeddedAsarIntegrityValidation: true,
      onlyLoadAppFromAsar: true,
      grantFileProtocolExtraPrivileges: false,
    },
    mac: {
      files: filesWithout('win32,linux,linuxmusl', 'win,linux'),
      category: 'public.app-category.education',
      icon: 'build/icon.icns',
      target: [
        { target: 'dmg', arch: ['arm64', 'x64'] },
        // Updates install from the zip.
        { target: 'zip', arch: ['arm64', 'x64'] },
      ],
      // Without a Developer ID, a signature for this computer only: Apple Silicon needs one to
      // start an app at all.
      identity: macSigned ? undefined : '-',
      hardenedRuntime: macSigned,
      ...(macSigned && {
        entitlements: 'build/entitlements.mac.plist',
        entitlementsInherit: 'build/entitlements.mac.plist',
      }),
      notarize,
      extendInfo: {
        NSMicrophoneUsageDescription:
          'Harmony listens while you talk to her. The sound stays on this computer and is never saved.',
      },
    },
    win: {
      files: filesWithout('darwin,linux,linuxmusl', 'darwin,linux'),
      icon: 'build/icon.ico',
      target: [{ target: 'nsis', arch: ['x64'] }],
      ...(azure && {
        azureSignOptions: {
          publisherName: 'Quanhex LLC',
          endpoint: env.AZURE_SIGNING_ENDPOINT,
          codeSigningAccountName: env.AZURE_SIGNING_ACCOUNT,
          certificateProfileName: env.AZURE_CERTIFICATE_PROFILE,
        },
      }),
    },
    nsis: { oneClick: true, perMachine: false, deleteAppDataOnUninstall: false },
    linux: {
      files: filesWithout('darwin,win32,linuxmusl', 'darwin,win'),
      category: 'Education',
      maintainer: 'Quanhex LLC <carlos@quanhex.com>',
      icon: 'build/icons',
      target: [
        { target: 'AppImage', arch: ['x64'] },
        { target: 'deb', arch: ['x64'] },
      ],
    },
  };
}

export default builderConfig();
