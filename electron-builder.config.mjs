/** What goes into the app's archive: of SQLite, only what it needs at run time. */
const APP_FILES = [
  'out/**',
  'package.json',
  '!node_modules/better-sqlite3/{deps,src}/**',
  '!node_modules/node-addon-api/**',
];

/** SQLite brings a binary for every system. Each installer keeps its own. */
const filesWithout = (systems) => [...APP_FILES, `!**/prebuilds/{${systems}}-*.node`];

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
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    grantFileProtocolExtraPrivileges: false,
  },
  mac: {
    files: filesWithout('win32,linux,linuxmusl'),
    category: 'public.app-category.education',
    icon: 'build/icon.icns',
    target: [{ target: 'dmg', arch: ['arm64', 'x64'] }],
    // A signature for this computer only: Apple Silicon needs one to start an app at all.
    identity: '-',
    hardenedRuntime: false,
  },
  win: {
    files: filesWithout('darwin,linux,linuxmusl'),
    icon: 'build/icon.ico',
    target: [{ target: 'nsis', arch: ['x64'] }],
  },
  nsis: { oneClick: true, perMachine: false, deleteAppDataOnUninstall: false },
  linux: {
    files: filesWithout('darwin,win32,linuxmusl'),
    category: 'Education',
    maintainer: 'Quanhex LLC <carlos@quanhex.com>',
    icon: 'build/icons',
    target: [
      { target: 'AppImage', arch: ['x64'] },
      { target: 'deb', arch: ['x64'] },
    ],
  },
};
