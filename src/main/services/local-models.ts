import { z } from 'zod';
import { checkAddress, DEFAULT_ADDRESSES, type LocalServer } from '@shared/local-server';
import type { ModelInfo } from '@shared/models';

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export interface LocalModelList {
  state: 'running' | 'not_running' | 'needs_key' | 'not_recognized';
  models: ModelInfo[];
}

interface Options {
  fetch: Fetch;
  /** Bytes of memory in this computer. */
  totalMemory: number;
  defaults?: { ollama: string; lmstudio: string };
}

const REQUEST_TIMEOUT_MS = 5_000;
/** The rest is needed by the system, other apps and the text being worked on. */
const USABLE_MEMORY = 0.75;

const ollamaTags = z.object({
  models: z.array(
    z.object({
      name: z.string(),
      size: z.number(),
      remote_host: z.string().optional(),
      remote_model: z.string().optional(),
    }),
  ),
});
const ollamaShow = z.object({
  capabilities: z.array(z.string()).default([]),
  model_info: z.record(z.string(), z.unknown()).default({}),
});
const lmStudioModels = z.object({
  models: z.array(
    z.object({
      type: z.string(),
      key: z.string(),
      display_name: z.string(),
      size_bytes: z.number().nullish(),
      max_context_length: z.number().nullish(),
      loaded_instances: z
        .array(z.object({ config: z.object({ context_length: z.number() }) }))
        .default([]),
    }),
  ),
});
const openAiModels = z.object({ data: z.array(z.object({ id: z.string() })) });

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

/** LM Studio has its own API next to the OpenAI one, so either address works. */
const withoutVersion = (address: string) => address.replace(/\/v1$/, '');

const authorization = (key: string | null): Record<string, string> =>
  key ? { authorization: `Bearer ${key}` } : {};

/** Another computer may be private too, but Harmony can't promise it. */
function placeOf(address: string): ModelInfo['runs'] {
  const checked = checkAddress(address);
  return checked.ok && checked.scope === 'this_computer' ? 'this_computer' : 'unknown';
}

/** Talks to model servers on the user's computer or network. Chat requests go through the worker. */
export class LocalModels {
  constructor(private readonly options: Options) {}

  async list(server: LocalServer, key: string | null): Promise<LocalModelList> {
    try {
      return { state: 'running', models: await this.read(server, key) };
    } catch (error) {
      if (error instanceof HttpError && [401, 403].includes(error.status)) {
        return { state: 'needs_key', models: [] };
      }
      const answered =
        error instanceof HttpError || error instanceof z.ZodError || error instanceof SyntaxError;
      return { state: answered ? 'not_recognized' : 'not_running', models: [] };
    }
  }

  /** Looks for servers on their usual addresses on this computer. */
  async detect(): Promise<{ kind: 'ollama' | 'lmstudio'; address: string }[]> {
    const { ollama, lmstudio } = this.options.defaults ?? DEFAULT_ADDRESSES;
    const servers = [
      { kind: 'ollama', address: ollama },
      { kind: 'lmstudio', address: lmstudio },
    ] as const;
    const lists = await Promise.all(servers.map((server) => this.list(server, null)));
    return servers.filter((_, index) => lists[index]!.state === 'running');
  }

  private read(server: LocalServer, key: string | null): Promise<ModelInfo[]> {
    switch (server.kind) {
      case 'ollama':
        return this.readOllama(server.address, key);
      case 'lmstudio':
        return this.readLmStudio(withoutVersion(server.address), key);
      case 'custom':
        return this.readOpenAi(server.address, key);
    }
  }

  private async readOllama(address: string, key: string | null): Promise<ModelInfo[]> {
    const { models } = ollamaTags.parse(await this.request(`${address}/api/tags`, key));
    const described = await Promise.all(
      models.map(async ({ name, size, remote_host, remote_model }) => {
        const cloud = remote_host || remote_model || /[:-]cloud$/.test(name);
        const show = await this.request(`${address}/api/show`, key, { model: name })
          .then((reply) => ollamaShow.parse(reply))
          .catch(() => null);
        if (show && !show.capabilities.includes('completion')) return [];
        const context = Object.entries(show?.model_info ?? {}).find(([field]) =>
          field.endsWith('.context_length'),
        )?.[1];
        return this.describe(name, {
          name: name.replace(/:latest$/, ''),
          contextLength: typeof context === 'number' ? context : null,
          structured: 'schema',
          sizeBytes: size,
          runs: cloud ? 'elsewhere' : placeOf(address),
        });
      }),
    );
    return described.flat();
  }

  private async readLmStudio(address: string, key: string | null): Promise<ModelInfo[]> {
    const reply = lmStudioModels.parse(await this.request(`${address}/api/v1/models`, key));
    return reply.models
      .filter(({ type }) => type === 'llm')
      .map((model) => {
        return this.describe(model.key, {
          name: model.display_name,
          // A loaded model keeps the size it was loaded with.
          contextLength:
            model.loaded_instances[0]?.config.context_length ?? model.max_context_length ?? null,
          structured: 'schema',
          sizeBytes: model.size_bytes ?? null,
          runs: placeOf(address),
        });
      });
  }

  private async readOpenAi(address: string, key: string | null): Promise<ModelInfo[]> {
    const { data } = openAiModels.parse(await this.request(`${address}/models`, key));
    return data.map(({ id }) => {
      return this.describe(id, {
        name: id,
        contextLength: null,
        // These servers don't say which formats they accept, and refuse ones they don't know.
        structured: 'none',
        sizeBytes: null,
        // It may be a relay to a service on the internet.
        runs: 'unknown',
      });
    });
  }

  private describe(
    id: string,
    known: Pick<ModelInfo, 'name' | 'contextLength' | 'structured' | 'sizeBytes' | 'runs'>,
  ): ModelInfo {
    const tooBig = (known.sizeBytes ?? 0) > this.options.totalMemory * USABLE_MEMORY;
    return { provider: 'local', id, price: null, tooBig, ...known };
  }

  private async request(url: string, key: string | null, body?: unknown): Promise<unknown> {
    const response = await this.options.fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: authorization(key),
      ...(body ? { body: JSON.stringify(body) } : {}),
      // A server must not be able to pass requests on to another address.
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new HttpError(response.status);
    return response.json();
  }
}
