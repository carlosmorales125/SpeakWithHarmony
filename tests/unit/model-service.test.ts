import { beforeEach, describe, expect, it } from 'vitest';
import type { LocalServer } from '@shared/local-server';
import type { ModelInfo } from '@shared/models';
import { DEFAULT_SETTINGS, type Settings } from '@shared/settings';
import type { LocalServerKey } from '@shared/worker-protocol';
import type { LocalModelList } from '../../src/main/services/local-models';
import type { ModelList } from '../../src/main/services/model-catalog';
import { PREFERRED_FREE_MODELS } from '../../src/main/services/model-defaults';
import { ModelService } from '../../src/main/services/model-service';

const free = PREFERRED_FREE_MODELS[0]!;
const info = (id: string, changes: Partial<ModelInfo> = {}): ModelInfo => ({
  provider: 'openrouter',
  id,
  name: id,
  contextLength: 200_000,
  structured: 'schema',
  price: { input: 0, output: 0, highestInput: 0, highestOutput: 0 },
  sizeBytes: null,
  tooBig: false,
  runs: 'elsewhere',
  ...changes,
});
const localInfo = (id: string, changes: Partial<ModelInfo> = {}) =>
  info(id, { provider: 'local', price: null, sizeBytes: 2e9, runs: 'this_computer', ...changes });

let settings: Settings;
let cloud: ModelList;
let local: LocalModelList;
let connected: boolean;
let key: LocalServerKey | null;
let keysUsed: (string | null)[];
let listed: number;
let service: ModelService;

beforeEach(() => {
  settings = { ...DEFAULT_SETTINGS };
  const price = { input: 1e-6, output: 1e-6, highestInput: 1e-6, highestOutput: 1e-6 };
  cloud = { state: 'current', models: [info(free), info('a/paid', { price })] };
  local = { state: 'running', models: [localInfo('llama3.2:latest')] };
  connected = true;
  key = null;
  keysUsed = [];
  listed = 0;
  service = new ModelService({
    openRouterUrl: 'https://openrouter.ai',
    settings: {
      get: () => settings,
      update: (patch) => (settings = { ...settings, ...patch }),
    },
    isConnected: () => connected,
    catalog: {
      list: () => {
        listed += 1;
        return Promise.resolve(cloud);
      },
    },
    local: {
      list: (_server, used) => {
        keysUsed.push(used);
        return Promise.resolve(local);
      },
    },
    secrets: {
      get localServerKey() {
        return key;
      },
      setLocalServerKey: (value) => {
        key = value;
        return Promise.resolve();
      },
    },
    onSecretsChange: () => {},
  });
});

describe('the model that answers', () => {
  it('is nothing before any AI is connected, and OpenRouter is not contacted', async () => {
    connected = false;
    expect(await service.overview()).toMatchObject({ chosen: null, automatic: true });
    expect(await service.target()).toBeNull();
    expect(listed).toBe(0);
  });
  it('is a free OpenRouter model at first', async () => {
    expect(await service.overview()).toMatchObject({
      chosen: { provider: 'openrouter', model: free },
      automatic: true,
      runs: 'elsewhere',
    });
  });
  it('is local when a local server is set up, even with OpenRouter connected', async () => {
    settings.use_local = true;
    expect(await service.overview()).toMatchObject({
      chosen: { provider: 'local', model: 'llama3.2:latest' },
      runs: 'this_computer',
    });
  });
  it.each<[string, LocalModelList]>([
    ['has stopped', { state: 'not_running', models: [] }],
    ['has no model', { state: 'running', models: [] }],
    [
      'has only a model that is too big',
      { state: 'running', models: [localInfo('xl', { tooBig: true })] },
    ],
    ['only passes text on', { state: 'running', models: [localInfo('c', { runs: 'elsewhere' })] }],
  ])('never goes online by itself when the local server %s', async (_why, list) => {
    settings.use_local = true;
    local = list;
    expect((await service.overview()).chosen).toBeNull();
    expect(await service.target()).toBeNull();
    // Picking an online model is a clear choice.
    settings.model = { provider: 'openrouter', model: free };
    expect(await service.target()).toMatchObject({ provider: 'openrouter' });
  });
  it('is the one the person picked, also while the list is unavailable', async () => {
    settings.model = { provider: 'openrouter', model: 'a/paid' };
    cloud = { state: 'unavailable', models: [] };
    expect(await service.overview()).toMatchObject({ chosen: settings.model, automatic: false });
    expect(await service.target()).toMatchObject({ model: 'a/paid', free: false });
  });
  it('falls back when the picked model’s provider is off', async () => {
    settings.model = { provider: 'local', model: 'llama3.2:latest' };
    expect(await service.overview()).toMatchObject({
      chosen: { provider: 'openrouter' },
      automatic: true,
    });
  });
  it('never calls a picked local model private unless that is certain', async () => {
    settings.use_local = true;
    settings.model = { provider: 'local', model: 'picked' };
    for (const runs of ['elsewhere', 'unknown'] as const) {
      local.models = [localInfo('picked', { runs })];
      expect((await service.overview()).runs).toBe(runs);
    }
    local.models = [];
    expect((await service.overview()).runs).toBe('unknown');
  });
});

describe('target', () => {
  it('describes OpenRouter', async () => {
    expect(await service.target()).toEqual({
      provider: 'openrouter',
      baseUrl: 'https://openrouter.ai/api/v1',
      model: free,
      structured: 'schema',
      contextLength: 200_000,
      free: true,
      onThisComputer: false,
    });
  });
  it('asks Ollama for a fixed context, up to what the model can hold', async () => {
    settings.use_local = true;
    expect(await service.target()).toMatchObject({
      ...{ provider: 'ollama', contextLength: 8_192, onThisComputer: true },
    });
    local.models = [localInfo('cloud', { runs: 'elsewhere' })];
    settings.model = { provider: 'local', model: 'cloud' };
    expect(await service.target()).toMatchObject({ onThisComputer: false });
    settings.model = null;
    local.models = [localInfo('small', { contextLength: 6_000 })];
    expect(await service.target()).toMatchObject({ contextLength: 6_000 });
  });
  it.each<[LocalServer, string]>([
    [{ kind: 'lmstudio', address: 'http://localhost:1234' }, 'http://localhost:1234/v1'],
    [{ kind: 'lmstudio', address: 'http://localhost:1234/v1' }, 'http://localhost:1234/v1'],
    [{ kind: 'custom', address: 'http://localhost:8080/v1' }, 'http://localhost:8080/v1'],
  ])('uses the OpenAI address of %j', async (local_server, baseUrl) => {
    settings = { ...settings, use_local: true, local_server };
    expect(await service.target()).toMatchObject({ provider: 'openai_compatible', baseUrl });
  });
});

describe('setLocalServer', () => {
  it('saves a checked address and turns local models on', async () => {
    expect(await service.setLocalServer({ kind: 'custom', address: 'localhost:9/v1/' })).toBe('ok');
    expect(settings).toMatchObject({
      use_local: true,
      local_server: { kind: 'custom', address: 'http://localhost:9/v1' },
    });
  });
  it('refuses an unsafe address and changes nothing', async () => {
    const before = settings;
    const server = { kind: 'custom', address: 'http://ai.example.com' } as const;
    expect(await service.setLocalServer(server)).toBe('needs_https');
    expect(settings).toBe(before);
  });
  it('forgets a local model that was picked on another server', async () => {
    settings.model = { provider: 'local', model: 'llama3.2:latest' };
    await service.setLocalServer({ kind: 'ollama', address: 'localhost:11434' });
    expect(settings.model).not.toBeNull();
    await service.setLocalServer({ kind: 'lmstudio', address: 'localhost:1234' });
    expect(settings.model).toBeNull();
  });
  it('never sends a key to a different server than the one it was entered for', async () => {
    await service.setLocalServer({ kind: 'custom', address: 'http://localhost:9/v1', key: 'k' });
    const bound = { address: 'http://localhost:9/v1', key: 'k' };
    expect(key).toEqual(bound);
    await service.setLocalServer({ kind: 'custom', address: 'http://localhost:9/v1' });
    expect(key).toEqual(bound);
    await service.setLocalServer({ kind: 'custom', address: 'https://other.example.com/v1' });
    expect(key).toBeNull();
  });
  it('does not use a key whose address is not the current one', async () => {
    settings.use_local = true;
    key = { address: 'http://localhost:9/v1', key: 'k' };
    await service.overview();
    expect(keysUsed).toEqual([null]);
  });
});
