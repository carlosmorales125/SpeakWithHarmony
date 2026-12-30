import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  valueJson: text('value_json').notNull(),
});

/** One conversation in one language. The newest one continues after a restart. */
export const lessons = sqliteTable('lessons', {
  id: text('id').primaryKey(),
  /** The language Harmony explains in. Both are one of `TAUGHT_LANGUAGES`. */
  knownLanguage: text('known_language').notNull(),
  learningLanguage: text('learning_language').notNull(),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  /** The last turn that a review has looked at. */
  reviewedTurn: integer('reviewed_turn').notNull().default(0),
});

/** One method, used for a few turns of a lesson. */
export const activities = sqliteTable(
  'activities',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    /** One of `METHODS`. */
    method: text('method').notNull(),
    /** Why it was picked, one of the reasons in `teaching.ts`. */
    reason: text('reason').notNull(),
    /** The learner's turns that were answered. */
    turns: integer('turns').notNull().default(0),
    ended: integer('ended', { mode: 'boolean' }).notNull().default(false),
    /** The ids of the items to practise. */
    itemsJson: text('items_json').notNull().default('[]'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('activities_lesson').on(table.lessonId)],
);

/** A word, phrase or pattern the learner met, and when it should come back. */
export const items = sqliteTable(
  'items',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    learningLanguage: text('learning_language').notNull(),
    /** The language of `meaning`. */
    knownLanguage: text('known_language').notNull(),
    text: text('text').notNull(),
    meaning: text('meaning').notNull(),
    /** `text` without case and punctuation, so nothing is learned twice. */
    key: text('key').notNull(),
    /** The method that taught it. */
    method: text('method'),
    due: integer('due').notNull(),
    stability: real('stability').notNull(),
    difficulty: real('difficulty').notNull(),
    reps: integer('reps').notNull(),
    lapses: integer('lapses').notNull(),
    lastSeen: integer('last_seen').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [uniqueIndex('items_key').on(table.learningLanguage, table.knownLanguage, table.key)],
);

/** Whether an item was remembered, against the chance the scheduler gave it. */
export const checks = sqliteTable('checks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  itemId: integer('item_id')
    .notNull()
    .references(() => items.id, { onDelete: 'cascade' }),
  learningLanguage: text('learning_language').notNull(),
  /** The method that taught the item. */
  method: text('method'),
  result: text('result').notNull(),
  predicted: real('predicted').notNull(),
  /** Days since the learner last met it. */
  days: real('days').notNull(),
  createdAt: integer('created_at').notNull(),
});

/** An estimate for one skill in one language: 0 is A1 and 5 is C2. */
export const skills = sqliteTable(
  'skills',
  {
    learningLanguage: text('learning_language').notNull(),
    skill: text('skill').notNull(),
    level: real('level').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.learningLanguage, table.skill] })],
);

/** What the learner said and what Harmony answered. Saved before she is asked. */
export const turns = sqliteTable(
  'turns',
  {
    /** Also the order of the turns. */
    id: integer('id').primaryKey({ autoIncrement: true }),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    /** Null for her greeting. */
    learnerText: text('learner_text'),
    /** Said into the microphone, not typed. */
    spoken: integer('spoken', { mode: 'boolean' }).notNull().default(false),
    /** What Harmony was doing. Null for her greeting. */
    activityId: integer('activity_id').references(() => activities.id),
    /** The guardrail label. Null until she answers. */
    label: text('label'),
    mood: text('mood'),
    /** Her lines: language, text and translation. */
    linesJson: text('lines_json').notNull().default('[]'),
    /** Which AI got it: `this_computer` or an address. Null when it is unknown. */
    sentTo: text('sent_to'),
    /** Why there is no whole answer. */
    problem: text('problem'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('turns_lesson').on(table.lessonId)],
);

/** One row per model request: counts and cost only, never any text. */
export const llmUsage = sqliteTable('llm_usage', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  provider: text('provider').notNull(),
  model: text('model').notNull(),
  promptVersion: text('prompt_version').notNull(),
  inputTokens: integer('input_tokens'),
  outputTokens: integer('output_tokens'),
  /** US dollars. Null when the provider didn't say. */
  cost: real('cost'),
  createdAt: integer('created_at').notNull(),
});
