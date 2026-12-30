import { z } from 'zod';

export const modelRefSchema = z.strictObject({
  provider: z.enum(['openrouter', 'local']),
  model: z.string().min(1).max(300),
});
export type ModelRef = z.infer<typeof modelRefSchema>;

/** US dollars per token. The highest price differs for models that cost more at some hours. */
const priceSchema = z.object({
  input: z.number(),
  output: z.number(),
  highestInput: z.number(),
  highestOutput: z.number(),
});

export const modelInfoSchema = z.object({
  provider: z.enum(['openrouter', 'local']),
  id: z.string(),
  name: z.string(),
  /** Tokens. Null when the server doesn't say. */
  contextLength: z.number().nullable(),
  /** How the model can be made to answer in a fixed format. With `none`, only the prompt asks. */
  structured: z.enum(['schema', 'json', 'none']),
  /** Null for local models, which cost nothing. */
  price: priceSchema.nullable(),
  sizeBytes: z.number().nullable(),
  /** It likely doesn't fit in this computer's memory. */
  tooBig: z.boolean(),
  /**
   * Where the text goes. Some models on a local server only pass it on to the internet, and some
   * servers don't say, so `this_computer` is used only when it is certain.
   */
  runs: z.enum(['this_computer', 'elsewhere', 'unknown']),
});
export type ModelInfo = z.infer<typeof modelInfoSchema>;

/**
 * Tokens a model must hold for one turn: her instructions, some recent turns and the answer.
 * LM Studio loads models with 4,096 unless told otherwise, which has to be enough.
 */
export const MIN_CONTEXT = 4_000;
/** What Ollama is asked to hold. More lets her remember more turns, but uses more memory. */
export const OLLAMA_CONTEXT = 8_192;
/** A typical turn, for cost estimates. */
const TYPICAL_TURN = { input: 2_500, output: 250 };

export type ModelProblem = 'small_context' | 'too_big' | 'sends_out';

export function problemsFor(model: ModelInfo): ModelProblem[] {
  const problems: ModelProblem[] = [];
  if (!canTeach(model)) problems.push('small_context');
  if (model.tooBig) problems.push('too_big');
  if (model.provider === 'local' && model.runs === 'elsewhere') problems.push('sends_out');
  return problems;
}

/** Only too little room stops a model. Other problems are warnings. */
export const canTeach = (model: ModelInfo) =>
  model.contextLength === null || model.contextLength >= MIN_CONTEXT;

export const isFree = (model: ModelInfo) =>
  model.price === null || (model.price.highestInput === 0 && model.price.highestOutput === 0);

/** Dollars for 100 replies at the highest price of the day. Null for local models. */
export function costOf100Replies({ price }: ModelInfo): number | null {
  if (!price) return null;
  const { input, output } = TYPICAL_TURN;
  return 100 * (input * price.highestInput + output * price.highestOutput);
}

export const sameModel = (a: ModelRef | null, b: ModelRef | null) =>
  a?.provider === b?.provider && a?.model === b?.model;

/** Everything the interface needs to show and change the AI. */
export const modelOverviewSchema = z.object({
  openRouter: z.object({
    connected: z.boolean(),
    state: z.enum(['current', 'old', 'unavailable', 'off']),
    models: z.array(modelInfoSchema),
  }),
  local: z.object({
    state: z.enum(['running', 'not_running', 'needs_key', 'not_recognized', 'off']),
    models: z.array(modelInfoSchema),
    hasKey: z.boolean(),
  }),
  /** The model that answers. Null when there is none to use yet. */
  chosen: modelRefSchema.nullable(),
  /** True when Harmony picked it. */
  automatic: z.boolean(),
  /** Where the learner's words go. */
  runs: modelInfoSchema.shape.runs,
});
export type ModelOverview = z.infer<typeof modelOverviewSchema>;

/** Where the worker sends requests. */
export const modelTargetSchema = z.object({
  /** False when it runs elsewhere, passes text on, or can't be known. */
  onThisComputer: z.boolean(),
  provider: z.enum(['openrouter', 'ollama', 'openai_compatible']),
  baseUrl: z.url(),
  model: z.string(),
  structured: modelInfoSchema.shape.structured,
  contextLength: z.number().nullable(),
  free: z.boolean(),
});
export type ModelTarget = z.infer<typeof modelTargetSchema>;

/**
 * Where a request goes, as saved with each turn. On a server elsewhere, one model can run right
 * there and the next can pass text on to the internet, so there the model counts too.
 */
export function placeOf({ onThisComputer, provider, baseUrl, model }: ModelTarget): string {
  if (onThisComputer) return 'this_computer';
  return provider === 'openrouter' ? baseUrl : `${baseUrl}#${model}`;
}

/**
 * Whether a turn may be sent again. Someone who talked to a model on their own computer and then
 * connected an online one didn't agree to send it what they said before.
 */
export const maySendAgain = (
  turn: { learnerText: string | null; sentTo: string | null },
  target: ModelTarget,
) => target.onThisComputer || turn.learnerText === null || turn.sentTo === placeOf(target);
