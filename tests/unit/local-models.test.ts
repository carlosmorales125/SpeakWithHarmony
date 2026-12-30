import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalModels } from '../../src/main/services/local-models';
import { startModelServer, type ModelServer } from '../fixtures/local-server';

let stub: ModelServer;
let local: LocalModels;

beforeEach(async () => {
  stub = await startModelServer();
  local = new LocalModels({
    fetch: (url, init) => fetch(url, init),
    totalMemory: 16e9,
    defaults: { ollama: stub.url, lmstudio: 'http://127.0.0.1:1' },
  });
});
afterEach(() => stub.close());

describe('Ollama', () => {
  it('lists writing models with what each can do', async () => {
    const list = await local.list({ kind: 'ollama', address: stub.url }, null);
    expect(list).toMatchObject({
      state: 'running',
      models: [
        {
          provider: 'local',
          id: 'llama3.2:latest',
          contextLength: 131_072,
          structured: 'schema',
          price: null,
          tooBig: false,
          runs: 'this_computer',
        },
        { id: 'huge:latest', tooBig: true },
      ],
    });
  });

  it('tells cloud models from local ones', async () => {
    stub.state.installed = ['llama3.2:latest', 'gpt-oss:120b-cloud', 'renamed:latest'];
    const { models } = await local.list({ kind: 'ollama', address: stub.url }, null);
    expect(models.map(({ runs }) => runs)).toEqual(['this_computer', 'elsewhere', 'elsewhere']);
  });

  it('makes no promise about a server on another computer', async () => {
    const elsewhere = new LocalModels({
      fetch: (url, init) => fetch(url.replace('http://192.168.1.4:11434', stub.url), init),
      totalMemory: 16e9,
    });
    const server = { kind: 'ollama', address: 'http://192.168.1.4:11434' } as const;
    const { models } = await elsewhere.list(server, null);
    expect(models.map(({ runs }) => runs)).toEqual(['unknown', 'unknown']);
  });
});

describe('LM Studio', () => {
  it('uses the context of the loaded copy, with or without /v1 in the address', async () => {
    stub.state.speaks.ollama = false;
    for (const address of [stub.url, `${stub.url}/v1`]) {
      const { models } = await local.list({ kind: 'lmstudio', address }, null);
      expect(models).toMatchObject([
        {
          id: 'google/gemma-4-26b-a4b',
          name: 'Gemma 4 26B A4B',
          contextLength: 4096,
          structured: 'schema',
          tooBig: true,
        },
      ]);
    }
  });
});

describe('other servers', () => {
  const server = () => ({ kind: 'custom', address: `${stub.url}/v1` }) as const;

  it('asks for no format they might refuse', async () => {
    expect((await local.list(server(), null)).models).toMatchObject([
      { id: 'my-model', structured: 'none', contextLength: null, runs: 'unknown' },
    ]);
  });

  it('sends the key when there is one, and says when it is refused', async () => {
    stub.state.requiredKey = 'secret';
    expect((await local.list(server(), null)).state).toBe('needs_key');
    expect((await local.list(server(), 'secret')).state).toBe('running');
  });
});

it('says when no server answers', async () => {
  const list = await local.list({ kind: 'ollama', address: 'http://127.0.0.1:1' }, null);
  expect(list).toEqual({ state: 'not_running', models: [] });
});

it('says when something else answers at the address', async () => {
  stub.state.speaks = { ollama: false, lmstudio: false, openai: false };
  const list = await local.list({ kind: 'ollama', address: stub.url }, null);
  expect(list).toEqual({ state: 'not_recognized', models: [] });
});

it('finds servers on their usual addresses', async () => {
  expect(await local.detect()).toEqual([{ kind: 'ollama', address: stub.url }]);
});
