import { z } from 'zod';

/** The levels of the Common European Framework. */
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export const levelSchema = z.enum(LEVELS);
export type Level = z.infer<typeof levelSchema>;

export const SKILLS = ['speaking', 'listening', 'reading', 'writing'] as const;
export const skillSchema = z.enum(SKILLS);
export type Skill = z.infer<typeof skillSchema>;

/** What an activity is for. Methods are only compared with others for the same goal. */
export const GOALS = ['speaking', 'reading', 'writing', 'words_and_grammar'] as const;
export const goalSchema = z.enum(GOALS);
export type Goal = z.infer<typeof goalSchema>;

/** Each one is a file in `src/main/teaching/methods`. */
export const METHODS = [
  ...(['conversation', 'tasks', 'shadowing', 'retelling'] as const),
  ...(['stories', 'writing', 'recall', 'explanation'] as const),
] as const;
export const methodSchema = z.enum(METHODS);
export type Method = z.infer<typeof methodSchema>;

/** The same as in the method files, for the window. */
export const METHODS_FOR: Record<Goal, readonly Method[]> = {
  speaking: ['conversation', 'tasks', 'shadowing', 'retelling'],
  reading: ['stories'],
  writing: ['writing'],
  words_and_grammar: ['recall', 'explanation'],
};

/** What the learner said about a method. */
export const preferencesSchema = z.partialRecord(methodSchema, z.enum(['more', 'less']));
export type Preferences = z.infer<typeof preferencesSchema>;

/** Why Harmony picked an activity. The learner can always see it. */
export const reasonSchema = z.enum([
  'start',
  'balance',
  'due',
  'liked',
  'works',
  'variety',
  'asked',
]);
export type Reason = z.infer<typeof reasonSchema>;

export const activitySchema = z.object({
  method: methodSchema,
  goal: goalSchema,
  reason: reasonSchema,
});
export type Activity = z.infer<typeof activitySchema>;

const MAX_ITEM = 200;
/** A word, phrase or pattern to remember, and what it means in the known language. */
export const itemTextSchema = z.object({
  text: z.string().trim().min(1).max(MAX_ITEM),
  meaning: z.string().trim().min(1).max(MAX_ITEM),
});
export type ItemText = z.infer<typeof itemTextSchema>;

/** What code planned for one answer. The model carries it out. */
export const planSchema = z.object({
  method: methodSchema,
  level: levelSchema.nullable(),
  /** Which of the activity's turns this is, from 1. */
  turn: z.number().int().min(1),
  of: z.number().int().min(1),
  practise: z.array(itemTextSchema).max(10),
});
export type Plan = z.infer<typeof planSchema>;
