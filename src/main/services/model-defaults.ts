import { canTeach, isFree, type ModelInfo } from '@shared/models';

/**
 * Tried first, in this order, when the live list still offers them for free (checked 2026-12-29).
 * How well they teach each language hasn't been measured yet: that needs the evals.
 */
export const PREFERRED_FREE_MODELS = ['z-ai/glm-5.3:free', 'nvidia/nemotron-3.5-super-vl:free'];

/** Picks any free model for each request, so answers vary. Only for when nothing else is left. */
const FREE_ROUTER = 'openrouter/free';

/** Picks a default from one provider's models. It never picks one that costs money. */
export function chooseModel(models: ModelInfo[]): string | null {
  const able = models.filter((model) => isFree(model) && canTeach(model));
  const local = able
    // Never one that is too big, or that may send the learner's words to the internet unasked.
    .filter(({ provider, tooBig, runs }) => provider === 'local' && !tooBig && runs !== 'elsewhere')
    .sort((a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0));
  if (local[0]) return local[0].id;

  const cloud = able.filter(
    (model) => model.provider === 'openrouter' && model.structured === 'schema',
  );
  const preferred = PREFERRED_FREE_MODELS.find((id) => cloud.some((model) => model.id === id));
  if (preferred) return preferred;
  const largest = cloud
    .filter((model) => model.id !== FREE_ROUTER)
    .sort((a, b) => (b.contextLength ?? 0) - (a.contextLength ?? 0));
  return largest[0]?.id ?? cloud[0]?.id ?? null;
}
