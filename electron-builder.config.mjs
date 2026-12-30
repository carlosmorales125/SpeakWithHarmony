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

// How `pnpm package` builds the installers. They are unsigned for now.
export default {
  appId: 'com.quanhex.harmony',
  productName: 'SpeakWithHarmony',
  copyright: 'Copyright © 2026 Quanhex LLC',
  artifactName: '${productName}-${version}-${os}-${arch}.${ext}',
  directories: { output: 'dist', buildResources: 'build' },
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
    target: [{ target: 'dmg', arch: ['arm64', 'x64'] }],
    // A signature for this computer only: Apple Silicon needs one to start an app at all.
    identity: '-',
    hardenedRuntime: false,
    extendInfo: {
      NSMicrophoneUsageDescription:
        'Harmony listens while you talk to her. The sound stays on this computer and is never saved.',
    },
  },
  win: {
    files: filesWithout('darwin,linux,linuxmusl', 'darwin,linux'),
    icon: 'build/icon.ico',
    target: [{ target: 'nsis', arch: ['x64'] }],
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
