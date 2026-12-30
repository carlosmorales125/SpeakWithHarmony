import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, isNotNull, lt } from 'drizzle-orm';
import { z } from 'zod';
import {
  labelSchema,
  lineSchema,
  MAX_HISTORY,
  moodSchema,
  problemSchema,
  type Lesson,
  type Line,
  type PastTurn,
  type Turn,
  type Usage,
} from '@shared/conversation';
import { TAUGHT_LANGUAGES, type TaughtLanguage } from '@shared/languages';
import type { HarmonyDatabase } from '../db';
import { lessons, llmUsage, turns } from '../db/schema';

export interface LanguagePair {
  known: TaughtLanguage;
  learning: TaughtLanguage;
}
export type SavedTurn = Omit<Turn, 'answering'>;
export type TurnChange = Partial<Pick<SavedTurn, 'label' | 'mood' | 'lines' | 'problem'>>;
type SavedLesson = Omit<Lesson, 'turns'>;

const linesSchema = z.array(lineSchema);
const languageSchema = z.enum(TAUGHT_LANGUAGES);

/** A damaged value is left out, so one bad row can't close a lesson. */
function readTurn(row: typeof turns.$inferSelect): SavedTurn {
  let lines: unknown = [];
  try {
    lines = JSON.parse(row.linesJson);
  } catch {
    // Not JSON: no lines.
  }
  return {
    id: row.id,
    lessonId: row.lessonId,
    learnerText: row.learnerText,
    label: labelSchema.nullable().catch(null).parse(row.label),
    mood: moodSchema.nullable().catch(null).parse(row.mood),
    lines: linesSchema.catch([]).parse(lines),
    problem: problemSchema.nullable().catch('unknown').parse(row.problem),
  };
}

const readLesson = (row: typeof lessons.$inferSelect): SavedLesson => ({
  id: row.id,
  knownLanguage: languageSchema.parse(row.knownLanguage),
  learningLanguage: languageSchema.parse(row.learningLanguage),
});

/** Lessons and turns, in the main database. */
export class LessonStore {
  constructor(
    private readonly database: HarmonyDatabase,
    private readonly now: () => number = Date.now,
  ) {}

  /** The last lesson in these languages, or null. */
  latest({ known, learning }: LanguagePair): SavedLesson | null {
    const row = this.database.db
      .select()
      .from(lessons)
      .where(and(eq(lessons.knownLanguage, known), eq(lessons.learningLanguage, learning)))
      .orderBy(desc(lessons.updatedAt), desc(lessons.createdAt))
      .limit(1)
      .get();
    return row ? readLesson(row) : null;
  }

  create({ known, learning }: LanguagePair): SavedLesson {
    const at = this.now();
    const row = {
      id: randomUUID(),
      knownLanguage: known,
      learningLanguage: learning,
      createdAt: at,
      updatedAt: at,
    };
    this.database.db.insert(lessons).values(row).run();
    return readLesson(row);
  }

  turns(lessonId: string): SavedTurn[] {
    const rows = this.database.db
      .select()
      .from(turns)
      .where(eq(turns.lessonId, lessonId))
      .orderBy(asc(turns.id))
      .all();
    return rows.map(readTurn);
  }

  lastTurn(lessonId: string): SavedTurn | null {
    const row = this.database.db
      .select()
      .from(turns)
      .where(eq(turns.lessonId, lessonId))
      .orderBy(desc(turns.id))
      .limit(1)
      .get();
    return row ? readTurn(row) : null;
  }

  /** What came before a turn, oldest first. Turns she never answered are left out. */
  history(turn: Pick<SavedTurn, 'id' | 'lessonId'>): PastTurn[] {
    const rows = this.database.db
      .select()
      .from(turns)
      .where(and(eq(turns.lessonId, turn.lessonId), lt(turns.id, turn.id), isNotNull(turns.label)))
      .orderBy(desc(turns.id))
      .limit(MAX_HISTORY)
      .all();
    return rows
      .reverse()
      .map(readTurn)
      .flatMap(({ learnerText, label, mood, lines }) =>
        label ? [{ learnerText, label, mood: mood ?? 'warm', lines }] : [],
      );
  }

  /**
   * Saves what the learner said, before Harmony is asked. It counts as interrupted until her
   * answer ends, so a crash needs no cleaning up.
   */
  addTurn(lessonId: string, learnerText: string): SavedTurn {
    return this.database.db.transaction((tx) => {
      const at = this.now();
      const row = tx
        .insert(turns)
        .values({ lessonId, learnerText, problem: 'interrupted', createdAt: at })
        .returning()
        .get();
      tx.update(lessons).set({ updatedAt: at }).where(eq(lessons.id, lessonId)).run();
      return readTurn(row);
    });
  }

  /** The first turn of a lesson, which the learner didn't start. */
  addGreeting(lessonId: string, lines: Line[]): void {
    this.database.db
      .insert(turns)
      .values({
        ...{ lessonId, label: 'lesson', mood: 'delighted', createdAt: this.now() },
        linesJson: JSON.stringify(lines),
      })
      .run();
  }

  updateTurn(id: number, { lines, ...change }: TurnChange): SavedTurn {
    const row = this.database.db
      .update(turns)
      .set({ ...change, ...(lines ? { linesJson: JSON.stringify(lines) } : {}) })
      .where(eq(turns.id, id))
      .returning()
      .get();
    return readTurn(row);
  }

  addUsage(usage: Usage): void {
    this.database.db
      .insert(llmUsage)
      .values({ ...usage, createdAt: this.now() })
      .run();
  }
}
