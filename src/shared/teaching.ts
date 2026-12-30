import { z } from 'zod';
import { lineSchema } from './conversation';
import { TAUGHT_LANGUAGES, type TaughtLanguage } from './languages';
import { modelTargetSchema } from './models';
import { itemTextSchema, levelSchema, skillSchema } from './plan';

export * from './plan';

const languageSchema = z.enum(TAUGHT_LANGUAGES);

/** The most turns and items in one review. */
export const MAX_REVIEW_TURNS = 40;
export const MAX_REVIEW_ITEMS = 20;
export const MAX_NEW_ITEMS = 8;

/** One request about a finished lesson, or a finished part of it. */
export const reviewInputSchema = z.object({
  reviewId: z.string(),
  target: modelTargetSchema,
  knownLanguage: languageSchema,
  learningLanguage: languageSchema,
  turns: z
    .array(
      z.object({
        learnerText: z.string().nullable(),
        spoken: z.boolean(),
        lines: z.array(lineSchema),
      }),
    )
    .max(MAX_REVIEW_TURNS),
  /** What was to be practised. */
  items: z.array(itemTextSchema).max(MAX_REVIEW_ITEMS),
});
export type ReviewInput = z.infer<typeof reviewInputSchema>;

export const CHECK_RESULTS = ['alone', 'helped', 'missed'] as const;
export type CheckResult = (typeof CHECK_RESULTS)[number];

/** What a review found, after code checked it. */
export const findingsSchema = z.object({
  /** `turn` is the place in the turns that were sent. */
  items: z.array(itemTextSchema.extend({ turn: z.number().int().min(0) })).max(MAX_NEW_ITEMS),
  /** `item` is the place in the items that were sent. Items that didn't come up are left out. */
  checks: z.array(z.object({ item: z.number().int().min(0), result: z.enum(CHECK_RESULTS) })),
  understanding: levelSchema.nullable(),
  production: levelSchema.nullable(),
});
export type Findings = z.infer<typeof findingsSchema>;

export const progressSchema = z.object({
  skills: z.array(z.object({ skill: skillSchema, level: levelSchema.nullable() })),
  /** Minutes in lessons, without long breaks. */
  minutes: z.number(),
  total: z.number(),
  due: z.number(),
  /** Likely to be remembered for three weeks or more. */
  lasting: z.number(),
  /** The newest ones. */
  items: z.array(itemTextSchema.extend({ id: z.number(), due: z.boolean() })),
});
export type Progress = z.infer<typeof progressSchema>;

/**
 * Class hours to professional working level for English speakers, from the US Foreign Service
 * Institute as listed in `docs/teaching.md`.
 */
export function classHours(language: TaughtLanguage): number | null {
  if (language === 'en') return null;
  if (['da', 'nl', 'fr', 'it', 'pt', 'ro', 'es', 'sv'].includes(language)) return 600;
  if (language === 'de') return 750;
  if (language === 'id') return 900;
  return ['ar', 'ja', 'ko'].includes(language) ? 2_200 : 1_100;
}
