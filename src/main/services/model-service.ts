import { checkAddress, type LocalServer } from '@shared/local-server';
import {
  isFree,
  OLLAMA_CONTEXT,
  type ModelInfo,
  type ModelOverview,
  type ModelRef,
  type ModelTarget,
} from '@shared/models';
import type { Settings } from '@shared/settings';
import { keyFor } from '@shared/worker-protocol';
import type { LocalModels } from './local-models';
import type { ModelCatalog } from './model-catalog';
import { chooseModel } from './model-defaults';
import type { SecretsService } from './secrets-service';

interface Options {
  openRouterUrl: string;
  settings: { get: () => Settings; update: (patch: Partial<Settings>) => unknown };
  isConnected: () => boolean;
  catalog: Pick<ModelCatalog, 'list'>;
  local: Pick<LocalModels, 'list'>;
  secrets: Pick<SecretsService, 'localServerKey' | 'setLocalServerKey'>;
  onSecretsChange: () => void;
}

/** Brings both providers together, and decides which model answers. */
export class ModelService {
  constructor(private readonly options: Options) {}

  async overview(): Promise<ModelOverview> {
    const { use_local, local_server, model: picked } = this.options.settings.get();
    const key = keyFor(local_server.address, this.options.secrets.localServerKey);
    const connected = this.options.isConnected();
    const [cloud, local] = await Promise.all([
      connected ? this.options.catalog.list() : { state: 'off' as const, models: [] },
      use_local
        ? this.options.local.list(local_server, key)
        : { state: 'off' as const, models: [] },
    ]);
    const usable = { openrouter: connected, local: use_local };

    let chosen: ModelRef | null = picked && usable[picked.provider] ? picked : null;
    const automatic = chosen === null;
    if (!chosen) {
      // Someone who set up a local server expects their words to stay there. When it stops or has
      // no model that fits, nothing goes online instead: that takes picking an online model.
      const provider = use_local ? 'local' : 'openrouter';
      const model = chooseModel(use_local ? local.models : cloud.models);
      if (model) chosen = { provider, model };
    }
    const info = this.find(chosen, [...local.models, ...cloud.models]);
    return {
      openRouter: { connected, ...cloud },
      local: { ...local, hasKey: key !== null },
      chosen,
      automatic,
      // Nothing is promised about a local model that isn't in the list.
      runs: info?.runs ?? (chosen?.provider === 'openrouter' ? 'elsewhere' : 'unknown'),
    };
  }

  /** Where the worker should send the next request. Null when no model can be used. */
  async target(): Promise<ModelTarget | null> {
    const { local_server: server } = this.options.settings.get();
    const { chosen, openRouter, local } = await this.overview();
    // The models listed must be those of the server that gets the request.
    if (this.options.settings.get().local_server.address !== server.address) return this.target();
    if (!chosen) return null;
    const info = this.find(chosen, [...local.models, ...openRouter.models]);
    const checked = checkAddress(server.address);
    const common = {
      model: chosen.model,
      structured: info?.structured ?? ('none' as const),
      contextLength: info?.contextLength ?? null,
      free: info !== null && isFree(info),
      onThisComputer:
        info?.runs === 'this_computer' && checked.ok && checked.scope === 'this_computer',
    };
    if (chosen.provider === 'openrouter') {
      return { provider: 'openrouter', baseUrl: `${this.options.openRouterUrl}/api/v1`, ...common };
    }
    if (server.kind === 'ollama') {
      const contextLength = Math.min(OLLAMA_CONTEXT, common.contextLength ?? Infinity);
      return { provider: 'ollama', baseUrl: server.address, ...common, contextLength };
    }
    const baseUrl =
      server.kind === 'lmstudio' ? `${server.address.replace(/\/v1$/, '')}/v1` : server.address;
    return { provider: 'openai_compatible', baseUrl, ...common };
  }

  /**
   * Leave `key` out to keep the current one. It is dropped when the address changes: a key must
   * reach only the server it was entered for.
   */
  async setLocalServer(
    input: LocalServer & { key?: string | undefined },
  ): Promise<'ok' | 'invalid' | 'needs_https'> {
    const checked = checkAddress(input.address);
    if (!checked.ok) return checked.reason;
    const { local_server: before, model } = this.options.settings.get();
    if (input.key !== undefined || before.address !== checked.url) {
      const key = input.key?.trim();
      await this.options.secrets.setLocalServerKey(key ? { address: checked.url, key } : null);
      this.options.onSecretsChange();
    }
    const moved = before.address !== checked.url || before.kind !== input.kind;
    this.options.settings.update({
      use_local: true,
      local_server: { kind: input.kind, address: checked.url },
      // The other server may not have the model that was picked.
      ...(moved && model?.provider === 'local' ? { model: null } : {}),
    });
    return 'ok';
  }

  private find(ref: ModelRef | null, models: ModelInfo[]): ModelInfo | null {
    return (
      models.find(({ provider, id }) => provider === ref?.provider && id === ref.model) ?? null
    );
  }
}
