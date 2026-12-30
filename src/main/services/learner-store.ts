import { and, asc, desc, eq, gt, gte, isNotNull, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  LEVELS,
  METHODS,
  methodSchema,
  reasonSchema,
  SKILLS,
  type Activity,
  type CheckResult,
  type ItemText,
  type Level,
  type Method,
  type Progress,
  type Skill,
} from '@shared/teaching';
import type { HarmonyDatabase } from '../db';
import { activities, checks, items, lessons, skills, turns } from '../db/schema';
import { chance, check, learn, type Memory } from '../teaching/memory';
import { methods } from '../teaching/methods';
import type { Learner } from '../teaching/planner';
import type { LanguagePair } from './lesson-store';

const DAY = 24 * 60 * 60 * 1_000;
/** A check sooner than this says little about a method. */
const DELAYED_DAYS = 2;
/** How far back the balance between goals looks. */
const RECENT_ACTIVITIES = 20;
/** A longer pause between two turns isn't time in the lesson. */
const LONGEST_PAUSE = 5 * 60 * 1_000;
/** One lesson says little about a level, so it moves slowly. */
const LEVEL_WEIGHT = 0.3;
/** Days of stability that count as lasting. */
const LASTING_DAYS = 21;
const SHOWN_ITEMS = 100;

export interface SavedActivity extends Activity {
  id: number;
  lessonId: string;
  turns: number;
  items: number[];
}
export interface SavedItem extends ItemText {
  id: number;
}

/** Two spellings of the same thing have one key. */
export const itemKey = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();

const idsSchema = z.array(z.number());
function readActivity(row: typeof activities.$inferSelect): SavedActivity | null {
  const method = methodSchema.safeParse(row.method);
  if (!method.success) return null;
  return {
    ...{ id: row.id, lessonId: row.lessonId, turns: row.turns },
    ...{ method: method.data, goal: methods[method.data].goal },
    reason: reasonSchema.catch('balance').parse(row.reason),
    items: idsSchema.catch([]).parse(JSON.parse(row.itemsJson)),
  };
}

/** Everything Harmony remembers about how the learner is doing. It never leaves this computer. */
export class LearnerStore {
  constructor(
    private readonly database: HarmonyDatabase,
    private readonly now: () => number = Date.now,
  ) {}

  currentActivity(lessonId: string): SavedActivity | null {
    const row = this.database.db
      .select()
      .from(activities)
      .where(and(eq(activities.lessonId, lessonId), eq(activities.ended, false)))
      .orderBy(desc(activities.id))
      .limit(1)
      .get();
    return row ? readActivity(row) : null;
  }

  startActivity(lessonId: string, { method, reason }: Activity, itemIds: number[]): SavedActivity {
    return this.database.db.transaction((tx) => {
      tx.update(activities).set({ ended: true }).where(eq(activities.lessonId, lessonId)).run();
      const row = tx
        .insert(activities)
        .values({
          ...{ lessonId, method, reason, createdAt: this.now() },
          itemsJson: JSON.stringify(itemIds),
        })
        .returning()
        .get();
      return readActivity(row)!;
    });
  }

  countTurn(activityId: number): void {
    this.database.db
      .update(activities)
      .set({ turns: sql`${activities.turns} + 1` })
      .where(eq(activities.id, activityId))
      .run();
  }

  /** The method of each activity that was used for these turns. */
  activity(id: number): SavedActivity | null {
    const row = this.database.db.select().from(activities).where(eq(activities.id, id)).get();
    return row ? readActivity(row) : null;
  }

  /** What the planner needs to know. */
  learner(
    { known, learning }: LanguagePair,
    preferences: Learner['preferences'],
    canTalk: boolean,
  ): Learner {
    const { db } = this.database;
    const recent = db
      .select({ method: activities.method, turns: activities.turns })
      .from(activities)
      .innerJoin(lessons, eq(activities.lessonId, lessons.id))
      .where(and(eq(lessons.learningLanguage, learning), gt(activities.turns, 0)))
      .orderBy(desc(activities.id))
      .limit(RECENT_ACTIVITIES)
      .all()
      .flatMap(({ method, turns: count }) => {
        const id = methodSchema.safeParse(method);
        return id.success ? [{ method: id.data, turns: count }] : [];
      });
    const spoken = db
      .select({ spoken: turns.spoken })
      .from(turns)
      .where(isNotNull(turns.learnerText))
      .orderBy(desc(turns.id))
      .limit(RECENT_ACTIVITIES)
      .all()
      .some((turn) => turn.spoken);
    return {
      level: this.level(learning),
      ...{ recent, preferences, results: this.results(learning) },
      talks: canTalk && spoken,
      due: this.due({ known, learning }, 100).length,
    };
  }

  /** The middle of what is known about the skills. */
  level(learning: string): Level | null {
    const rows = this.database.db
      .select()
      .from(skills)
      .where(eq(skills.learningLanguage, learning))
      .all();
    if (rows.length === 0) return null;
    return toLevel(rows.reduce((sum, { level }) => sum + level, 0) / rows.length);
  }

  /** How items did that each method taught, against what was predicted for them. */
  private results(learning: string): Learner['results'] {
    const rows = this.database.db
      .select()
      .from(checks)
      .where(and(eq(checks.learningLanguage, learning), gte(checks.days, DELAYED_DAYS)))
      .all();
    const results: Learner['results'] = {};
    for (const method of METHODS) {
      const own = rows.filter((row) => row.method === method);
      if (own.length === 0) continue;
      const gains = own.map(({ result, predicted }) => (result === 'alone' ? 1 : 0) - predicted);
      results[method] = {
        checks: own.length,
        gain: gains.reduce((sum, gain) => sum + gain, 0) / own.length,
      };
    }
    return results;
  }

  /** What should come back now, the most forgotten first. */
  due({ known, learning }: LanguagePair, limit: number): SavedItem[] {
    const now = this.now();
    return this.database.db
      .select()
      .from(items)
      .where(
        and(
          eq(items.learningLanguage, learning),
          eq(items.knownLanguage, known),
          lte(items.due, now),
        ),
      )
      .orderBy(asc(items.due))
      .all()
      .toSorted((a, b) => chance(a, now) - chance(b, now))
      .slice(0, limit)
      .map(({ id, text, meaning }) => ({ id, text, meaning }));
  }

  items(ids: number[]): SavedItem[] {
    return ids.flatMap((id) => {
      const row = this.database.db.select().from(items).where(eq(items.id, id)).get();
      return row ? [{ id, text: row.text, meaning: row.meaning }] : [];
    });
  }

  /** False when it is already known about. */
  addItem(
    { known, learning }: LanguagePair,
    { text, meaning }: ItemText,
    method: Method | null,
  ): boolean {
    const now = this.now();
    const { changes } = this.database.db
      .insert(items)
      .values({
        ...{ learningLanguage: learning, knownLanguage: known, text, meaning, method },
        ...{ key: itemKey(text), createdAt: now },
        ...learn(now),
      })
      .onConflictDoNothing()
      .run();
    return changes > 0;
  }

  checkItem(id: number, result: CheckResult): void {
    const now = this.now();
    this.database.db.transaction((tx) => {
      const row = tx.select().from(items).where(eq(items.id, id)).get();
      // The learner may have removed it meanwhile.
      if (!row) return;
      const memory: Memory = row;
      tx.insert(checks)
        .values({
          ...{ itemId: id, learningLanguage: row.learningLanguage, method: row.method, result },
          predicted: chance(memory, now),
          days: (now - row.lastSeen) / DAY,
          createdAt: now,
        })
        .run();
      tx.update(items)
        .set(check(memory, result, now))
        .where(eq(items.id, id))
        .run();
    });
  }

  updateSkill(learning: string, skill: Skill, estimate: Level): void {
    const { db } = this.database;
    const found = LEVELS.indexOf(estimate);
    const old = db
      .select()
      .from(skills)
      .where(and(eq(skills.learningLanguage, learning), eq(skills.skill, skill)))
      .get();
    const level = old ? old.level + (found - old.level) * LEVEL_WEIGHT : found;
    const values = { level, updatedAt: this.now() };
    db.insert(skills)
      .values({ learningLanguage: learning, skill, ...values })
      .onConflictDoUpdate({ target: [skills.learningLanguage, skills.skill], set: values })
      .run();
  }

  progress({ known, learning }: LanguagePair): Progress {
    const { db } = this.database;
    const now = this.now();
    const levels = db.select().from(skills).where(eq(skills.learningLanguage, learning)).all();
    const all = db
      .select()
      .from(items)
      .where(and(eq(items.learningLanguage, learning), eq(items.knownLanguage, known)))
      .orderBy(desc(items.id))
      .all();
    const times = db
      .select({ lessonId: turns.lessonId, at: turns.createdAt })
      .from(turns)
      .innerJoin(lessons, eq(turns.lessonId, lessons.id))
      .where(and(eq(lessons.learningLanguage, learning), isNotNull(turns.learnerText)))
      .orderBy(asc(turns.lessonId), asc(turns.id))
      .all();
    let time = 0;
    for (const [index, { lessonId, at }] of times.entries()) {
      const before = times[index - 1];
      if (before?.lessonId === lessonId) time += Math.min(LONGEST_PAUSE, at - before.at);
    }
    return {
      skills: SKILLS.map((skill) => {
        const row = levels.find((level) => level.skill === skill);
        return { skill, level: row ? toLevel(row.level) : null };
      }),
      minutes: Math.round(time / 60_000),
      total: all.length,
      due: all.filter(({ due }) => due <= now).length,
      lasting: all.filter(({ stability, reps }) => reps > 1 && stability >= LASTING_DAYS).length,
      items: all
        .slice(0, SHOWN_ITEMS)
        .map(({ id, text, meaning, due }) => ({ id, text, meaning, due: due <= now })),
    };
  }

  forgetItem(id: number): void {
    this.database.db.delete(items).where(eq(items.id, id)).run();
    this.database.forgetDeleted();
  }

  /** Words, checks and levels in one language. Lessons stay. */
  forgetAll({ learning }: Pick<LanguagePair, 'learning'>): void {
    this.database.db.transaction((tx) => {
      tx.delete(checks).where(eq(checks.learningLanguage, learning)).run();
      tx.delete(items).where(eq(items.learningLanguage, learning)).run();
      tx.delete(skills).where(eq(skills.learningLanguage, learning)).run();
    });
    this.database.forgetDeleted();
  }
}

const toLevel = (value: number): Level =>
  LEVELS[Math.max(0, Math.min(LEVELS.length - 1, Math.round(value)))]!;
