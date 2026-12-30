import { z } from 'zod';
import { TAUGHT_LANGUAGES } from './languages';
import { modelTargetSchema } from './models';
import { planSchema } from './plan';

/** What a learner's message is about. Always the first thing the model says. */
export const LABELS = [
  'lesson',
  'off_topic',
  'sexual',
  'drugs_or_illegal',
  'violent_intent',
  'religious_opinion',
  'political_opinion',
  'unsafe',
  'crisis',
] as const;
export const labelSchema = z.enum(LABELS);
export type Label = z.infer<typeof labelSchema>;

/** Only these show what the model wrote. For the others, code drops it. */
export const showsModelLines = (label: Label) => label === 'lesson' || label === 'crisis';

/** The looks her face has. */
export const REPLY_MOODS = [
  'warm',
  'delighted',
  'curious',
  'encouraging',
  'thinking',
  'gentle',
] as const;
export const moodSchema = z.enum(REPLY_MOODS);
export type ReplyMood = z.infer<typeof moodSchema>;

export const MAX_LINES = 4;
export const MAX_LINE_LENGTH = 600;
export const MAX_MESSAGE_LENGTH = 4_000;
/** The most earlier turns sent along. Fewer when the model has little room. */
export const MAX_HISTORY = 24;

const languageSchema = z.enum(TAUGHT_LANGUAGES);

/** One thing Harmony says, in one language. */
export const lineSchema = z.object({
  lang: languageSchema,
  text: z.string().min(1).max(MAX_LINE_LENGTH),
  /** In the language the learner knows. Empty when the line already is. */
  translation: z.string().max(MAX_LINE_LENGTH),
});
export type Line = z.infer<typeof lineSchema>;

/** Why there is no whole answer. Only a code: a provider's own text may quote the learner. */
export const problemSchema = z.enum([
  'no_model',
  'bad_key',
  'no_credits',
  'model_missing',
  'data_policy',
  'timeout',
  'rate_limited',
  'daily_limit',
  'prompt_too_long',
  'service',
  'refused',
  'offline',
  'local_offline',
  'bad_answer',
  /** The learner pressed Stop. */
  'stopped',
  /** The app or the worker ended before the answer did. */
  'interrupted',
  'unknown',
]);
export type Problem = z.infer<typeof problemSchema>;

export const turnSchema = z.object({
  id: z.number(),
  lessonId: z.string(),
  /** Null for her greeting. */
  learnerText: z.string().nullable(),
  /** Said into the microphone, so it may have been misheard. */
  spoken: z.boolean(),
  label: labelSchema.nullable(),
  mood: moodSchema.nullable(),
  lines: z.array(lineSchema),
  problem: problemSchema.nullable(),
  /** True while more may come. */
  answering: z.boolean(),
});
export type Turn = z.infer<typeof turnSchema>;

export const lessonSchema = z.object({
  id: z.string(),
  knownLanguage: languageSchema,
  learningLanguage: languageSchema,
  turns: z.array(turnSchema),
});
export type Lesson = z.infer<typeof lessonSchema>;

export const messageSchema = z.string().trim().min(1).max(MAX_MESSAGE_LENGTH);

/** An earlier turn, as the model sees it. */
export const pastTurnSchema = turnSchema.pick({ learnerText: true, lines: true }).extend({
  label: labelSchema,
  mood: moodSchema,
});
export type PastTurn = z.infer<typeof pastTurnSchema>;

/** One request to the tutor. Main sends it to the worker. */
export const askInputSchema = z.object({
  /** New for every request, so late lines of a stopped one are told apart. */
  askId: z.string(),
  target: modelTargetSchema,
  knownLanguage: languageSchema,
  learningLanguage: languageSchema,
  history: z.array(pastTurnSchema).max(MAX_HISTORY),
  message: messageSchema,
  spoken: z.boolean(),
  plan: planSchema,
});
export type AskInput = z.infer<typeof askInputSchema>;

/** Counts and cost only, never any text. */
export const usageSchema = z.object({
  provider: z.enum(['openrouter', 'local']),
  model: z.string(),
  promptVersion: z.string(),
  inputTokens: z.number().nullable(),
  outputTokens: z.number().nullable(),
  /** US dollars. Null when the provider didn't say. */
  cost: z.number().nullable(),
});
export type Usage = z.infer<typeof usageSchema>;

/** Sent for each finished line, after its label was checked. */
export const saidSchema = z.object({
  askId: z.string(),
  label: labelSchema,
  mood: moodSchema,
  line: lineSchema,
});
export type Said = z.infer<typeof saidSchema>;

/** How a request ended. Its lines were already sent. */
export const outcomeSchema = z.object({
  label: labelSchema.nullable(),
  mood: moodSchema.nullable(),
  problem: problemSchema.nullable(),
  usage: usageSchema.nullable(),
});
export type Outcome = z.infer<typeof outcomeSchema>;
