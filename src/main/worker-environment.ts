/** Read by the AI libraries. They could name the learner's account, or change where requests go. */
const FOR_LIBRARIES = /^(OPENAI|OLLAMA|LANGCHAIN|LANGSMITH|LANGGRAPH)_/i;

/** LangChain reports to its makers when these are on. */
const TRACING_OFF = {
  LANGSMITH_TRACING_V2: 'false',
  LANGSMITH_TRACING: 'false',
  LANGCHAIN_TRACING_V2: 'false',
  LANGCHAIN_TRACING: 'false',
};

/** What the worker gets of the computer's environment variables. */
export function workerEnvironment(
  env: NodeJS.ProcessEnv,
  { isPackaged }: { isPackaged: boolean },
): NodeJS.ProcessEnv {
  const kept = Object.entries(env).filter(
    ([name]) => !FOR_LIBRARIES.test(name) && !(isPackaged && /^HARMONY_/i.test(name)),
  );
  return { ...Object.fromEntries(kept), ...TRACING_OFF };
}
