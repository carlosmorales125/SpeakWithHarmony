import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { builderConfig } from '../../electron-builder.config.mjs';
import { packageProblems } from '../../scripts/lib/package-contents.mjs';

const APPLE = { APPLE_API_KEY: '/k.p8', APPLE_API_KEY_ID: 'id', APPLE_API_ISSUER: 'issuer' };
const AZURE = {
  AZURE_TENANT_ID: 't',
  AZURE_CLIENT_ID: 'c',
  AZURE_CLIENT_SECRET: 's',
  AZURE_SIGNING_ENDPOINT: 'https://eus.codesigning.azure.net',
  AZURE_SIGNING_ACCOUNT: 'quanhex',
  AZURE_CERTIFICATE_PROFILE: 'harmony',
};

describe('the installer config', () => {
  it('signs nothing for real without secrets', () => {
    const { mac, win, extraMetadata } = builderConfig({});
    expect(mac).toMatchObject({ identity: '-', hardenedRuntime: false, notarize: false });
    expect(win).not.toHaveProperty('azureSignOptions');
    expect(extraMetadata).toEqual({ harmonySigned: { darwin: false, win32: false } });
  });

  it('signs and notarizes when everything for it is there', () => {
    const { mac, extraMetadata } = builderConfig({ CSC_LINK: 'base64', ...APPLE });
    expect(mac).toMatchObject({ hardenedRuntime: true, notarize: true });
    expect(mac.identity).toBeUndefined();
    expect(extraMetadata).toEqual({ harmonySigned: { darwin: true, win32: false } });
    expect(builderConfig({ CSC_LINK: 'base64' }).mac.notarize).toBe(false);
    expect(builderConfig(AZURE).extraMetadata).toEqual({
      harmonySigned: { darwin: false, win32: true },
    });
    expect(builderConfig(AZURE).win).toHaveProperty('azureSignOptions');
    expect(builderConfig({ ...AZURE, AZURE_CLIENT_SECRET: '' }).win).not.toHaveProperty(
      'azureSignOptions',
    );
  });

  it('only ever makes drafts, in her own repository', () => {
    expect(builderConfig({}).publish).toEqual([
      {
        ...{ provider: 'github', owner: 'carlosmorales125', repo: 'SpeakWithHarmony' },
        releaseType: 'draft',
      },
    ]);
  });

  it('lets a signed build use the microphone, and load only its own code', () => {
    const plist = readFileSync('build/entitlements.mac.plist', 'utf8');
    expect(plist).toContain('com.apple.security.device.audio-input');
    expect(plist).not.toContain('disable-library-validation');
  });
});

it('finds what must not be in the app', () => {
  const good = [
    '/package.json',
    '/out/main/index.js',
    '/node_modules/better-sqlite3/prebuilds/win32-x64.node',
    '\\node_modules\\sherpa-onnx-win-x64\\sherpa-onnx.node',
    '/node_modules/sherpa-onnx-node/package.json',
  ];
  const bad = [
    '/.env',
    '/docs/plan.md',
    '/node_modules/better-sqlite3/prebuilds/linux-x64.node',
    '/node_modules/sherpa-onnx-darwin-arm64/libonnxruntime.dylib',
  ];
  expect(packageProblems([...good, ...bad], 'win32')).toEqual(bad);
});
