import type { AskInput, Outcome, Problem, Said, Usage } from '@shared/conversation';
import type { ModelTarget } from '@shared/models';
import type { Findings, ReviewInput } from '@shared/teaching';
import { keyFor, type Secrets } from '@shared/worker-protocol';
import { HarnessError } from './errors';
import { buildConversation } from './graphs/conversation';
import { review } from './graphs/review';
import { createModel, type Fetch } from './models';

/** The tutor as main sees it. Runs in the worker. */
export function createTutor(options: {
  secrets: () => Secrets | null;
  fetch: Fetch;
  onSaid: (said: Said) => void;
}) {
  const running = new Map<string, AbortController>();

  function modelFor(target: ModelTarget) {
    const secrets = options.secrets();
    const key =
      target.provider === 'openrouter'
        ? (secrets?.openRouterKey ?? null)
        : // The key may be for a server used before this one.
          keyFor(target.baseUrl, secrets?.localServerKey);
    return createModel({ target, key, fetch: options.fetch });
  }

  async function ask({ askId, target, ...input }: AskInput): Promise<Outcome> {
    const stop = new AbortController();
    running.set(askId, stop);
    try {
      const graph = buildConversation({
        model: modelFor(target),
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

  /** Looks back at a lesson, with one request. */
  async function reviewLesson({
    reviewId,
    target,
    ...input
  }: ReviewInput): Promise<{ findings: Findings | null; usage: Usage | null }> {
    const stop = new AbortController();
    running.set(reviewId, stop);
    try {
      return await review(input, { model: modelFor(target), signal: stop.signal });
    } catch {
      // Main tries again later.
      return { findings: null, usage: null };
    } finally {
      running.delete(reviewId);
    }
  }

  return { ask, review: reviewLesson, stop: (askId: string) => running.get(askId)?.abort() };
}
