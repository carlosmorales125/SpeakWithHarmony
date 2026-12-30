import { createEmptyCard, fsrs, Rating, type Card, type Grade } from 'ts-fsrs';
import type { CheckResult } from '@shared/teaching';

/** Plans in whole days, because lessons are at most a few a day. */
const scheduler = fsrs({ enable_short_term: false });
const HOUR = 60 * 60 * 1_000;

/** When something is due and how well it is known. */
export interface Memory {
  due: number;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  lastSeen: number;
}

const GRADES: Record<CheckResult, Grade> = {
  alone: Rating.Good,
  helped: Rating.Hard,
  missed: Rating.Again,
};

const toMemory = (card: Card, now: number): Memory => ({
  due: card.due.getTime(),
  ...{ stability: card.stability, difficulty: card.difficulty },
  ...{ reps: card.reps, lapses: card.lapses, lastSeen: now },
});

function toCard(memory: Memory): Card {
  return {
    ...createEmptyCard(new Date(memory.lastSeen)),
    due: new Date(memory.due),
    ...{ stability: memory.stability, difficulty: memory.difficulty },
    ...{ reps: memory.reps, lapses: memory.lapses },
    scheduled_days: Math.round((memory.due - memory.lastSeen) / (24 * HOUR)),
    // It was learned, so it is in review.
    state: 2,
    last_review: new Date(memory.lastSeen),
  };
}

/** Something new. It comes back in the next day's lesson, whatever the scheduler thinks. */
export function learn(now: number): Memory {
  const { card } = scheduler.next(createEmptyCard(new Date(now)), new Date(now), Rating.Good);
  return { ...toMemory(card, now), due: now + 12 * HOUR };
}

export function check(memory: Memory, result: CheckResult, now: number): Memory {
  return toMemory(scheduler.next(toCard(memory), new Date(now), GRADES[result]).card, now);
}

/** The chance that it is remembered now, from 0 to 1. */
export const chance = (memory: Memory, now: number): number =>
  scheduler.retrievability(toCard(memory), new Date(now));
