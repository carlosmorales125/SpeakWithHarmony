import { randomUUID } from 'node:crypto';
import type { Usage } from '@shared/conversation';
import { maySendAgain, type ModelTarget } from '@shared/models';
import type { Settings } from '@shared/settings';
import {
  MAX_REVIEW_ITEMS,
  MAX_REVIEW_TURNS,
  type Activity,
  type Findings,
  type Plan,
  type Progress,
  type ReviewInput,
} from '@shared/teaching';
import { methods } from '../teaching/methods';
import { chooseActivity } from '../teaching/planner';
import type { LearnerStore, SavedActivity } from './learner-store';
import type { LanguagePair, LessonStore, SavedLesson, SavedTurn } from './lesson-store';

/** Items to bring back during an activity. A round of recall takes more. */
const ITEMS = { usual: 4, recall: 8 };
/** Fewer answered turns than this teach nothing worth a request. */
const MIN_TURNS = 2;
/** The learner has probably left, or is thinking about something else. */
export const IDLE_MS = 3 * 60_000;

interface Options {
  learners: LearnerStore;
  lessons: LessonStore;
  settings: () => Settings;
  /** Whether her hearing is on this computer. */
  canTalk: () => boolean;
  target: () => Promise<ModelTarget | null>;
  review: (input: ReviewInput) => Promise<{ findings: Findings | null; usage: Usage | null }>;
  stopReview: (reviewId: string) => void;
  onActivity: (activity: Activity | null) => void;
  random?: () => number;
}

/** Plans what a lesson does and writes down what was learned. */
export class Teacher {
  private reviewing: { id: string; local: boolean } | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: Options) {}

  /** What the lesson is doing now. Starts the next activity when the last one is over. */
  activity(lesson: SavedLesson): SavedActivity {
    const current = this.options.learners.currentActivity(lesson.id);
    if (current && current.turns < methods[current.method].turns) return current;
    return this.start(lesson);
  }

  /** The learner wants to do something else. */
  change(lesson: SavedLesson): SavedActivity {
    return this.start(lesson, this.activity(lesson));
  }

  plan(lesson: SavedLesson): { plan: Plan; activity: SavedActivity } {
    const { learners } = this.options;
    const activity = this.activity(lesson);
    const plan: Plan = {
      method: activity.method,
      level: learners.level(lesson.learningLanguage),
      ...{ turn: activity.turns + 1, of: methods[activity.method].turns },
      practise: learners.items(activity.items).map(({ text, meaning }) => ({ text, meaning })),
    };
    return { plan, activity };
  }

  /** A turn was answered. Only turns about the lesson move the activity on. */
  answered(turn: SavedTurn, lesson: SavedLesson): void {
    if (turn.label === 'lesson' && !turn.problem && turn.activityId !== null) {
      this.options.learners.countTurn(turn.activityId);
      // The next one is picked now, so the learner can see what comes.
      this.options.onActivity(this.activity(lesson));
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.reviewAll(), IDLE_MS);
  }

  /** The learner is asking something, so a model on their computer must be free to answer. */
  busy(): void {
    clearTimeout(this.timer);
    if (this.reviewing?.local) this.options.stopReview(this.reviewing.id);
  }

  close(): void {
    clearTimeout(this.timer);
  }

  /**
   * Looks at every lesson with something new in it, with one request for each. Lessons that fail
   * are tried again after the next pause.
   */
  async reviewAll({ except = null }: { except?: string | null } = {}): Promise<void> {
    if (this.reviewing) return;
    for (const lesson of this.options.lessons.unreviewed(MIN_TURNS)) {
      if (lesson.id !== except && !(await this.review(lesson))) return;
    }
  }

  /** Something from an earlier lesson, to start the next one with. */
  recall(pair: LanguagePair): { meaning: string } | null {
    return this.options.learners.due(pair, 1)[0] ?? null;
  }

  progress({ known, learning }: LanguagePair): Progress {
    return this.options.learners.progress({ known, learning });
  }

  private start(lesson: SavedLesson, turnedDown?: SavedActivity): SavedActivity {
    const { learners, settings, canTalk, random } = this.options;
    const pair = { known: lesson.knownLanguage, learning: lesson.learningLanguage };
    const learner = learners.learner(pair, settings().method_preferences, canTalk());
    const next = chooseActivity(learner, {
      without: turnedDown?.method ?? null,
      ...(random ? { random } : {}),
    });
    const items = learners.due(pair, next.method === 'recall' ? ITEMS.recall : ITEMS.usual);
    return learners.startActivity(
      lesson.id,
      next,
      items.map(({ id }) => id),
    );
  }

  /** False when there was no use in trying more. */
  private async review(lesson: SavedLesson): Promise<boolean> {
    const { lessons, learners } = this.options;
    const id = randomUUID();
    // Set before the first wait, so two never run at once.
    this.reviewing = { id, local: false };
    try {
      const target = await this.options.target();
      if (!target) return false;
      this.reviewing = { id, local: target.provider !== 'openrouter' };
      // What was said to a model on this computer waits until there is one again.
      const turns = lessons
        .toReview(lesson.id)
        .filter((turn) => maySendAgain(turn, target))
        .slice(-MAX_REVIEW_TURNS);
      const last = turns.at(-1);
      if (!last || turns.length < MIN_TURNS) return true;
      const used = new Map<number, SavedActivity>();
      for (const { activityId } of turns) {
        const activity = activityId === null ? null : learners.activity(activityId);
        if (activity) used.set(activity.id, activity);
      }
      const items = learners
        .items([...new Set([...used.values()].flatMap((activity) => activity.items))])
        .slice(0, MAX_REVIEW_ITEMS);
      const { findings, usage } = await this.options.review({
        ...{ reviewId: id, target },
        knownLanguage: lesson.knownLanguage,
        learningLanguage: lesson.learningLanguage,
        turns: turns.map(({ learnerText, spoken, lines }) => ({ learnerText, spoken, lines })),
        items: items.map(({ text, meaning }) => ({ text, meaning })),
      });
      if (usage) lessons.addUsage(usage);
      // Stopped or offline: try again later. An answer of no use would only be the same again.
      if (!usage) return false;
      if (findings) this.save(lesson, findings, { turns, items, used });
      lessons.setReviewed(lesson.id, last.id);
      return true;
    } catch {
      return false;
    } finally {
      this.reviewing = null;
    }
  }

  private save(
    lesson: SavedLesson,
    findings: Findings,
    context: { turns: SavedTurn[]; items: { id: number }[]; used: Map<number, SavedActivity> },
  ): void {
    const { learners } = this.options;
    const pair = { known: lesson.knownLanguage, learning: lesson.learningLanguage };
    const { turns, items, used } = context;
    for (const { item, result } of findings.checks) {
      const checked = items[item];
      if (checked) learners.checkItem(checked.id, result);
    }
    for (const { text, meaning, turn } of findings.items) {
      const activity = used.get(turns[turn]?.activityId ?? -1);
      learners.addItem(pair, { text, meaning }, activity?.method ?? null);
    }
    const answers = turns.filter(({ learnerText }) => learnerText !== null);
    const spoken = answers.filter((turn) => turn.spoken).length > answers.length / 2;
    // She reads aloud to someone who talks. Someone who types reads her.
    if (findings.understanding) {
      const skill = spoken ? 'listening' : 'reading';
      learners.updateSkill(pair.learning, skill, findings.understanding);
    }
    if (findings.production) {
      const skill = spoken ? 'speaking' : 'writing';
      learners.updateSkill(pair.learning, skill, findings.production);
    }
  }
}
