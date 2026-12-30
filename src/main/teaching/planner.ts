import {
  GOALS,
  LEVELS,
  METHODS,
  type Activity,
  type Goal,
  type Level,
  type Method,
  type Preferences,
} from '@shared/teaching';
import { methods, type MethodFile } from './methods';

/**
 * The part of the time each goal gets. From Paul Nation's four equal parts: taking in meaning,
 * producing meaning, studying the language, and getting faster with what is known.
 */
export const SHARE: Record<Goal, number> = {
  speaking: 0.4,
  reading: 0.22,
  writing: 0.16,
  words_and_grammar: 0.22,
};
/** Before this many delayed checks, results are mostly chance and don't count. */
export const ENOUGH_CHECKS = 20;
/** One activity in five tries another method than the best one. */
const VARIETY = 0.2;
/** What the learner enjoys decides between methods that work about equally well. */
const PREFERENCE = { more: 0.12, less: -0.25 };
/** This many due items make a round of recall worthwhile. */
const MANY_DUE = 5;

export interface Learner {
  level: Level | null;
  /** The latest activities, newest first, with how many turns they lasted. */
  recent: { method: Method; turns: number }[];
  /** For each method, its delayed checks and how much better than predicted they went, on average. */
  results: Partial<Record<Method, { checks: number; gain: number }>>;
  preferences: Preferences;
  /** Whether the learner uses the microphone. */
  talks: boolean;
  due: number;
}

const suits = ({ levels: [lowest, highest], needs }: MethodFile, learner: Learner) => {
  const level = LEVELS.indexOf(learner.level ?? 'A1');
  if (needs === 'talking' && !learner.talks) return false;
  if (needs === 'items' && learner.due === 0) return false;
  return level >= LEVELS.indexOf(lowest) && level <= LEVELS.indexOf(highest);
};

const works = (method: Method, { results }: Learner) => {
  const { checks = 0, gain = 0 } = results[method] ?? {};
  return checks >= ENOUGH_CHECKS ? gain : 0;
};

/** The goal that had the least of its share lately. */
function neediest(goals: Goal[], { recent }: Learner): Goal {
  const spent = (goal: Goal) =>
    recent
      .filter(({ method }) => methods[method].goal === goal)
      .reduce((sum, { turns }) => sum + turns, 0);
  // Ties go to the goal with the larger share.
  return goals.toSorted(
    (a, b) => spent(a) / SHARE[a] - spent(b) / SHARE[b] || SHARE[b] - SHARE[a],
  )[0]!;
}

/**
 * Picks the next activity. Code decides, so it makes no AI request. `without` is one the learner
 * just turned down.
 */
export function chooseActivity(
  learner: Learner,
  { without = null, random = Math.random }: { without?: Method | null; random?: () => number } = {},
): Activity {
  const activity = (method: Method, reason: Activity['reason']): Activity => ({
    ...{ method, goal: methods[method].goal, reason },
  });
  // The first lessons find out where the learner is.
  if (learner.level === null && learner.recent.length === 0 && without === null) {
    return activity('conversation', 'start');
  }
  const possible = METHODS.filter((id) => id !== without && suits(methods[id], learner));
  const last = learner.recent[0]?.method;
  if (learner.due >= MANY_DUE && last !== 'recall' && possible.includes('recall')) {
    return activity('recall', without ? 'asked' : 'due');
  }
  const goals = GOALS.filter((goal) => possible.some((id) => methods[id].goal === goal));
  const goal = neediest(goals, learner);
  const score = (id: Method) => {
    const preference = learner.preferences[id];
    return (
      methods[id].evidence +
      works(id, learner) +
      (preference ? PREFERENCE[preference] : 0) -
      // Twice in a row gets dull.
      (id === last ? 0.1 : 0)
    );
  };
  const ranked = possible
    .filter((id) => methods[id].goal === goal)
    .toSorted((a, b) => score(b) - score(a));
  const [best, ...others] = ranked;
  if (without) return activity(best!, 'asked');
  // Methods the learner wants less of stay, but aren't tried just for variety.
  const varied = others.filter((id) => learner.preferences[id] !== 'less');
  if (varied.length > 0 && random() < VARIETY) {
    return activity(varied[Math.floor(random() * varied.length)]!, 'variety');
  }
  if (others.length > 0 && works(best!, learner) > 0) return activity(best!, 'works');
  if (learner.preferences[best!] === 'more') return activity(best!, 'liked');
  return activity(best!, 'balance');
}
