// How `pnpm package` builds the installers. They are unsigned for now.
export default {
  appId: 'com.quanhex.harmony',
  productName: 'SpeakWithHarmony',
  copyright: 'Copyright © 2026 Quanhex LLC',
  artifactName: '${productName}-${version}-${os}-${arch}.${ext}',
  directories: { output: 'dist', buildResources: 'build' },
  files: ['out/**', 'package.json'],
  extraResources: [{ from: 'build/resources', to: 'icons' }],
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    grantFileProtocolExtraPrivileges: false,
  },
  mac: {
    category: 'public.app-category.education',
    icon: 'build/icon.icns',
    target: [{ target: 'dmg', arch: ['arm64', 'x64'] }],
    // A signature for this computer only: Apple Silicon needs one to start an app at all.
    identity: '-',
    hardenedRuntime: false,
  },
  win: { icon: 'build/icon.ico', target: [{ target: 'nsis', arch: ['x64'] }] },
  nsis: { oneClick: true, perMachine: false, deleteAppDataOnUninstall: false },
  linux: {
    category: 'Education',
    maintainer: 'Quanhex LLC <carlos@quanhex.com>',
    icon: 'build/icons',
    target: [
      { target: 'AppImage', arch: ['x64'] },
      { target: 'deb', arch: ['x64'] },
    ],
  },
};
