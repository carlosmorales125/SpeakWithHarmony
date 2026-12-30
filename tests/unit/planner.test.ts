import { describe, expect, it } from 'vitest';
import { GOALS, METHODS, METHODS_FOR, type Method } from '@shared/teaching';
import { chance, check, learn } from '../../src/main/teaching/memory';
import { methods } from '../../src/main/teaching/methods';
import {
  chooseActivity,
  ENOUGH_CHECKS,
  SHARE,
  type Learner,
} from '../../src/main/teaching/planner';

const learner = (changes: Partial<Learner> = {}): Learner => ({
  ...{ level: 'B1', recent: [], results: {}, preferences: {}, talks: true, due: 0 },
  ...changes,
});
const usual = { random: () => 0.9 };
const used = (method: Method, turns = methods[method].turns) => ({ method, turns });

it('lists the same methods for each goal as the files', () => {
  for (const goal of GOALS) {
    expect(METHODS.filter((id) => methods[id].goal === goal)).toEqual(METHODS_FOR[goal]);
  }
  expect(Object.values(SHARE).reduce((sum, share) => sum + share)).toBeCloseTo(1);
});

describe('chooseActivity', () => {
  it('gets to know a new learner first', () => {
    expect(chooseActivity(learner({ level: null }), usual)).toEqual({
      ...{ method: 'conversation', goal: 'speaking', reason: 'start' },
    });
  });

  it('gives every goal its share over time', () => {
    let state = learner();
    const turns: Record<string, number> = {};
    for (let i = 0; i < 200; i++) {
      const { method, goal } = chooseActivity(state, usual);
      turns[goal] = (turns[goal] ?? 0) + methods[method].turns;
      state = { ...state, recent: [used(method), ...state.recent].slice(0, 20) };
    }
    const all = Object.values(turns).reduce((sum, count) => sum + count);
    for (const goal of GOALS) expect(turns[goal]! / all).toBeCloseTo(SHARE[goal], 1);
  });

  it('keeps writing even for someone who wants less of it', () => {
    const state = learner({
      preferences: { writing: 'less' },
      recent: [used('conversation'), used('stories'), used('explanation')],
    });
    expect(chooseActivity(state, usual).method).toBe('writing');
  });

  it('brings words back when many are due, but not twice in a row', () => {
    expect(chooseActivity(learner({ due: 5 }), usual)).toMatchObject({
      ...{ method: 'recall', reason: 'due' },
    });
    const after = learner({ due: 5, recent: [used('recall')] });
    expect(chooseActivity(after, usual).method).not.toBe('recall');
    expect(
      chooseActivity(learner({ recent: [used('tasks'), used('stories'), used('writing')] }), usual)
        .method,
    ).toBe('explanation');
  });

  it('asks for the microphone only from people who use it', () => {
    for (let i = 0; i < 40; i++) {
      const random = () => (i * 0.618) % 1;
      const { method } = chooseActivity(learner({ talks: false }), { random });
      expect(['shadowing', 'retelling']).not.toContain(method);
    }
  });

  it('believes results only after enough checks', () => {
    const results = (checks: number) => ({ conversation: { checks, gain: 0.3 } });
    expect(chooseActivity(learner({ results: results(ENOUGH_CHECKS - 1) }), usual)).toMatchObject({
      ...{ method: 'tasks', reason: 'balance' },
    });
    expect(chooseActivity(learner({ results: results(ENOUGH_CHECKS) }), usual)).toMatchObject({
      ...{ method: 'conversation', reason: 'works' },
    });
  });

  it('follows what the learner likes between methods that work about as well', () => {
    expect(chooseActivity(learner({ preferences: { conversation: 'more' } }), usual)).toMatchObject(
      { method: 'conversation', reason: 'liked' },
    );
  });

  it('tries another method now and then, never one they want less of', () => {
    const random = () => 0;
    expect(chooseActivity(learner(), { random })).toMatchObject({ reason: 'variety' });
    const picky = learner({
      preferences: { conversation: 'less', shadowing: 'less', retelling: 'less' },
    });
    expect(chooseActivity(picky, { random }).method).toBe('tasks');
  });

  it('always finds something else, at any level', () => {
    for (const level of [null, 'A1', 'C2'] as const) {
      for (const without of METHODS) {
        const next = chooseActivity(learner({ level, talks: false }), { ...usual, without });
        expect(next.method).not.toBe(without);
        expect(next.reason).toBe('asked');
      }
    }
  });
});

describe('memory', () => {
  const HOUR = 3_600_000;
  const DAY = 24 * HOUR;
  const start = Date.UTC(2026, 0, 1);

  it('brings something new back the next day', () => {
    const { due } = learn(start);
    expect(due - start).toBe(12 * HOUR);
  });

  it('waits longer each time it was remembered, and less after it was forgotten', () => {
    let memory = learn(start);
    const waits: number[] = [];
    for (let i = 0; i < 4; i++) {
      const now = memory.due;
      memory = check(memory, 'alone', now);
      waits.push(memory.due - now);
    }
    expect(waits).toEqual(waits.toSorted((a, b) => a - b));
    expect(waits.at(-1)).toBeGreaterThan(14 * DAY);
    const missed = check(memory, 'missed', memory.due);
    expect(missed.due - memory.due).toBeLessThan(waits.at(-1)! / 2);
    expect(missed.lapses).toBe(1);
  });

  it('knows that memories fade', () => {
    const memory = learn(start);
    expect(chance(memory, start)).toBeCloseTo(1);
    expect(chance(memory, start + 3 * DAY)).toBeLessThan(0.95);
    expect(chance(memory, start + 60 * DAY)).toBeLessThan(chance(memory, start + 3 * DAY));
  });
});
