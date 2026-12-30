import { expect, it } from 'vitest';
import { workerEnvironment } from '../../src/main/worker-environment';

it('keeps settings for AI libraries away from the worker, and tracing off', () => {
  const env = workerEnvironment(
    {
      PATH: '/bin',
      HTTPS_PROXY: 'http://proxy',
      OPENAI_ORG_ID: 'x',
      OpenAI_Log: 'debug',
      OLLAMA_BASE_URL: 'http://elsewhere',
      LANGSMITH_API_KEY: 'x',
      LANGCHAIN_TRACING_V2: 'true',
      HARMONY_TEST_VOICE: '1',
    },
    { isPackaged: true },
  );
  expect(env).toEqual({
    PATH: '/bin',
    HTTPS_PROXY: 'http://proxy',
    LANGSMITH_TRACING: 'false',
    LANGSMITH_TRACING_V2: 'false',
    LANGCHAIN_TRACING: 'false',
    LANGCHAIN_TRACING_V2: 'false',
  });
});
