import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config';

/** Real requests to a real model, so these run by hand and never in CI. */
export default mergeConfig(
  { resolve: { ...base.resolve } },
  defineConfig({
    test: { include: ['tests/evals/**/*.eval.ts'], environment: 'node', testTimeout: 180_000 },
  }),
);
