import { describe, expect, it } from 'vitest';
import { canTeach, costOf100Replies, problemsFor, type ModelInfo } from '@shared/models';
import { chooseModel, PREFERRED_FREE_MODELS } from '../../src/main/services/model-defaults';

const free = (id: string, changes: Partial<ModelInfo> = {}): ModelInfo => ({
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
const local = (id: string, sizeBytes: number, changes: Partial<ModelInfo> = {}) =>
  free(id, { provider: 'local', price: null, sizeBytes, runs: 'this_computer', ...changes });
const paid = free('a/paid', {
  price: { input: 1e-6, output: 2e-6, highestInput: 2e-6, highestOutput: 4e-6 },
});

describe('problemsFor', () => {
  it('accepts the 4,096 tokens LM Studio loads models with, and nothing much smaller', () => {
    expect(problemsFor(local('a', 1, { contextLength: 4_096 }))).toEqual([]);
    expect(problemsFor(local('a', 1, { contextLength: 2_048 }))).toEqual(['small_context']);
    expect(canTeach(local('a', 1, { contextLength: null }))).toBe(true);
  });
  it('warns about size, and about local models that run on the internet', () => {
    expect(problemsFor(local('a', 1, { tooBig: true, runs: 'elsewhere' }))).toEqual([
      'too_big',
      'sends_out',
    ]);
    expect(problemsFor(free('a'))).toEqual([]);
  });
});

it('estimates a cost from the highest price of the day, and none for local models', () => {
  expect(costOf100Replies(paid)).toBeCloseTo(100 * (2_500 * 2e-6 + 250 * 4e-6));
  expect(costOf100Replies(local('a', 1))).toBeNull();
});

describe('chooseModel', () => {
  const router = free('openrouter/free');
  const preferred = PREFERRED_FREE_MODELS[0]!;

  it('prefers the listed free models, then the largest context', () => {
    const big = free('x/big:free', { contextLength: 900_000 });
    const small = free('x/small:free');
    expect(chooseModel([small, big, router, free(preferred), paid])).toBe(preferred);
    expect(chooseModel([small, big, router, paid])).toBe('x/big:free');
  });
  it('uses the free router only when nothing else fits, and never a paid model', () => {
    expect(chooseModel([router, free('x/weak:free', { structured: 'none' }), paid])).toBe(
      'openrouter/free',
    );
    expect(chooseModel([paid])).toBeNull();
  });
  it('picks the largest local model that fits this computer', () => {
    const models = [local('s', 2e9), local('m', 6e9), local('xl', 24e9, { tooBig: true })];
    expect(chooseModel(models)).toBe('m');
  });
  it('never picks a model that sends the words to the internet through a local server', () => {
    expect(chooseModel([local('big:cloud', 9e9, { runs: 'elsewhere' })])).toBeNull();
  });
});
