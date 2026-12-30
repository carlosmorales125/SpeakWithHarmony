import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import type { BaseMessage, UsageMetadata } from '@langchain/core/messages';
import { ChatOllama } from '@langchain/ollama';
import { ChatOpenAICompletions } from '@langchain/openai';
import { z } from 'zod';
import type { Usage } from '@shared/conversation';
import type { ModelTarget } from '@shared/models';
import { explain, HarnessError } from './errors';
import { estimateTokens } from './tokens';

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export interface ModelRequest {
  /** For example `conversation.v1`. Recorded with every request. */
  promptVersion: string;
  messages: BaseMessage[];
  /** The JSON Schema the answer must follow. */
  format: Record<string, unknown>;
  signal: AbortSignal;
  onText: (piece: string) => void;
}

/** What the graph sees. It never learns which provider answers. */
export interface Model {
  /** Tokens it can hold, or null when the server doesn't say. */
  contextLength: number | null;
  /** Sends exactly one request. It is never repeated: free models have a daily limit. */
  stream(request: ModelRequest): Promise<Usage>;
}

export interface ModelOptions {
  target: ModelTarget;
  key: string | null;
  fetch: Fetch;
  /** How long a model may send nothing before Harmony gives up. */
  silenceMs?: number;
}

/** Local models may need minutes to load. */
const SILENCE_MS = { cloud: 60_000, local: 5 * 60_000 };
/** A local model is stopped after this many tokens, because small ones can loop. */
const RUNAWAY_TOKENS = 4_000;

const keyReplySchema = z.object({
  data: z.object({ free_model_daily_requests: z.object({ remaining: z.number() }) }),
});

/** LangChain's own counter downloads its tables from the internet. */
class OpenAiChat extends ChatOpenAICompletions {
  override getNumTokens(content: unknown): Promise<number> {
    return Promise.resolve(
      estimateTokens(typeof content === 'string' ? content : JSON.stringify(content)),
    );
  }
}

/** Compares parsed addresses, because the Ollama client writes out the port even when it is 443. */
function isWithin(url: string, base: string): boolean {
  const [asked, allowed] = [new URL(url), new URL(base)];
  const folder = allowed.pathname.replace(/\/*$/, '/');
  return asked.origin === allowed.origin && asked.pathname.startsWith(folder);
}

/**
 * A fetch for one request to one server. Anything for another address is refused, so a library
 * can't contact its own servers. Only the headers named here are sent: the libraries add some that
 * describe the learner's computer, or that come from its environment variables.
 */
export function fetchOnlyFrom(
  base: string,
  fetch: Fetch,
  signal: AbortSignal,
  own: Record<string, string> = {},
): typeof globalThis.fetch {
  return async (input, init = {}) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!isWithin(url, base)) throw new Error('Refused to contact another server');
    const theirs = new Headers(init.headers);
    const headers = new Headers({ ...own, 'user-agent': 'SpeakWithHarmony' });
    for (const name of ['accept', 'content-type']) {
      const value = theirs.get(name);
      if (value) headers.set(name, value);
    }
    // The Ollama client notices a cancelled request only when the next words arrive.
    const signals = init.signal ? [signal, init.signal] : [signal];
    return fetch(url, { ...init, headers, redirect: 'error', signal: AbortSignal.any(signals) });
  };
}

function createChat(
  options: ModelOptions,
  signal: AbortSignal,
  format: Record<string, unknown>,
): BaseChatModel {
  const { target, key } = options;
  const openRouter = target.provider === 'openrouter';
  const fetch = fetchOnlyFrom(target.baseUrl, options.fetch, signal, {
    ...(key ? { authorization: `Bearer ${key}` } : {}),
    ...(openRouter
      ? { 'http-referer': 'https://speakwithharmony.com', 'x-title': 'SpeakWithHarmony' }
      : {}),
  });

  if (target.provider === 'ollama') {
    return new ChatOllama({
      baseUrl: target.baseUrl,
      model: target.model,
      fetch,
      maxRetries: 0,
      // Stays in memory while the learner thinks and types.
      keepAlive: '10m',
      // Alex measured 28 seconds with thinking and 0.3 without, for the same answer.
      think: false,
      numPredict: RUNAWAY_TOKENS,
      ...(target.contextLength ? { numCtx: target.contextLength } : {}),
      ...(target.structured === 'none'
        ? {}
        : { format: target.structured === 'schema' ? format : 'json' }),
    });
  }

  const responseFormat = {
    schema: {
      type: 'json_schema',
      json_schema: { name: 'answer', strict: true, schema: format },
    },
    json: { type: 'json_object' },
    none: undefined,
  }[target.structured];
  return new OpenAiChat({
    model: target.model,
    // The client insists on a key. The real one is added in `fetchOnlyFrom`.
    apiKey: 'none',
    maxRetries: 0,
    // Not for OpenRouter: hidden reasoning counts too, and not every company takes the setting.
    ...(openRouter ? {} : { maxTokens: RUNAWAY_TOKENS }),
    configuration: { baseURL: target.baseUrl, fetch },
    modelKwargs: {
      ...(responseFormat ? { response_format: responseFormat } : {}),
      // Otherwise OpenRouter may pick a company that ignores the format.
      ...(openRouter ? { provider: { require_parameters: true } } : {}),
    },
  });
}

export function createModel(options: ModelOptions): Model {
  const { target } = options;
  const local = target.provider !== 'openrouter';
  const silenceMs = options.silenceMs ?? (local ? SILENCE_MS.local : SILENCE_MS.cloud);

  /** Free models have a limit per minute and one per day. Only the account page tells them apart. */
  async function dailyLimitReached(signal: AbortSignal): Promise<boolean> {
    if (local || !target.free || !options.key) return false;
    try {
      const response = await options.fetch(`${target.baseUrl}/key`, {
        headers: { authorization: `Bearer ${options.key}`, 'user-agent': 'SpeakWithHarmony' },
        redirect: 'error',
        signal,
      });
      const { data } = keyReplySchema.parse(await response.json());
      return data.free_model_daily_requests.remaining <= 0;
    } catch {
      return false;
    }
  }

  return {
    contextLength: target.contextLength,
    async stream({ promptVersion, messages, format, signal: stop, onText }) {
      const silence = new AbortController();
      const giveUp = () => silence.abort();
      let timer = setTimeout(giveUp, silenceMs);
      const signal = AbortSignal.any([stop, silence.signal]);
      let tokens: UsageMetadata | undefined;
      let cost: number | undefined;
      try {
        const chat = createChat(options, signal, format);
        for await (const chunk of await chat.stream(messages, { signal })) {
          clearTimeout(timer);
          timer = setTimeout(giveUp, silenceMs);
          signal.throwIfAborted();
          if (chunk.text) onText(chunk.text);
          tokens = chunk.usage_metadata ?? tokens;
          cost = (chunk.response_metadata.usage as { cost?: number } | undefined)?.cost ?? cost;
        }
        // Some clients end quietly when they are stopped, which must not look like an answer.
        signal.throwIfAborted();
      } catch (error) {
        stop.throwIfAborted();
        if (silence.signal.aborted) throw new HarnessError('timeout');
        const problem = explain(error, { local });
        if (problem.code === 'rate_limited' && (await dailyLimitReached(stop))) {
          throw new HarnessError('daily_limit');
        }
        throw problem;
      } finally {
        clearTimeout(timer);
      }
      return {
        provider: local ? 'local' : 'openrouter',
        model: target.model,
        promptVersion,
        inputTokens: tokens?.input_tokens ?? null,
        outputTokens: tokens?.output_tokens ?? null,
        cost: local ? 0 : (cost ?? null),
      };
    },
  };
}
