import { index, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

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
});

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
    /** The guardrail label. Null until she answers. */
    label: text('label'),
    mood: text('mood'),
    /** Her lines: language, text and translation. */
    linesJson: text('lines_json').notNull().default('[]'),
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

/** What a quick test found out about models on servers that don't describe them. */
export const modelCapabilities = sqliteTable(
  'model_capabilities',
  {
    server: text('server').notNull(),
    model: text('model').notNull(),
    structured: text('structured').notNull(),
    checkedAt: integer('checked_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.server, table.model] })],
);
