import type { AskInput, Outcome, Problem, Said } from '@shared/conversation';
import { keyFor, type Secrets } from '@shared/worker-protocol';
import { HarnessError } from './errors';
import { buildConversation } from './graphs/conversation';
import { createModel, type Fetch } from './models';

/** The tutor as main sees it. Runs in the worker. */
export function createTutor(options: {
  secrets: () => Secrets | null;
  fetch: Fetch;
  onSaid: (said: Said) => void;
}) {
  const running = new Map<string, AbortController>();

  async function ask({ askId, target, ...input }: AskInput): Promise<Outcome> {
    const stop = new AbortController();
    running.set(askId, stop);
    try {
      const secrets = options.secrets();
      const key =
        target.provider === 'openrouter'
          ? (secrets?.openRouterKey ?? null)
          : // The key may be for a server used before this one.
            keyFor(target.baseUrl, secrets?.localServerKey);
      const graph = buildConversation({
        model: createModel({ target, key, fetch: options.fetch }),
        signal: stop.signal,
        onLine: (said) => {
          if (!stop.signal.aborted) options.onSaid({ askId, ...said });
        },
      });
      const { outcome } = await graph.invoke({ request: input }, { signal: stop.signal });
      return outcome;
    } catch (error) {
      let problem: Problem = 'unknown';
      if (stop.signal.aborted) problem = 'stopped';
      else if (error instanceof HarnessError) problem = error.code;
      // Only the kind goes to the log: a message could quote the learner.
      else console.error(`The tutor failed (${error instanceof Error ? error.name : 'unknown'})`);
      return { label: null, mood: null, problem, usage: null };
    } finally {
      running.delete(askId);
    }
  }

  return { ask, stop: (askId: string) => running.get(askId)?.abort() };
}
