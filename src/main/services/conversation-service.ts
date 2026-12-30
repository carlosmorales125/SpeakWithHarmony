import { randomUUID } from 'node:crypto';
import type { AskInput, Lesson, Outcome, Said, Turn } from '@shared/conversation';
import { placeOf, type ModelTarget } from '@shared/models';
import { RpcError } from '@shared/rpc';
import type { Settings } from '@shared/settings';
import type { SavedActivity } from './learner-store';
import { greeting, welcomeBack } from './greetings';
import type { LanguagePair, LessonStore, SavedLesson, SavedTurn } from './lesson-store';
import type { Teacher } from './teacher';

/** After a longer break, the next words start a new lesson. */
export const BREAK_MS = 6 * 60 * 60 * 1_000;

interface Options {
  store: LessonStore;
  settings: () => Settings;
  target: () => Promise<ModelTarget | null>;
  teacher: Pick<
    Teacher,
    'activity' | 'change' | 'plan' | 'answered' | 'busy' | 'reviewAll' | 'recall'
  >;
  now?: () => number;
  /** Asks the worker. Rejects when it isn't there. */
  ask: (input: AskInput) => Promise<Outcome>;
  stopAsking: (askId: string) => void;
  /** Tells the window that a turn is new or has changed. */
  onTurn: (turn: Turn) => void;
}

interface Active {
  askId: string;
  turn: SavedTurn;
  lesson: SavedLesson;
}

/** The lesson the learner is in. Harmony answers one message at a time. */
export class ConversationService {
  private active: Active | null = null;

  constructor(private readonly options: Options) {}

  /** The last lesson in the chosen languages, or a new one. Null until both are chosen. */
  open(): Lesson | null {
    const pair = this.pair();
    if (!pair) return null;
    const { store, teacher } = this.options;
    const latest = store.latest(pair);
    if (latest && this.isOver(latest)) store.create(pair);
    const lesson = this.current()!;
    // She was answering in another lesson.
    if (this.active && this.active.turn.lessonId !== lesson.id) this.stop();
    // Lessons that ended without a look back, such as yesterday's.
    void teacher.reviewAll({ except: lesson.id });
    return { ...lesson, turns: store.turns(lesson.id).map((turn) => this.show(turn)) };
  }

  /** What the lesson is doing now. */
  activity(): SavedActivity | null {
    const lesson = this.current();
    return lesson && this.options.teacher.activity(lesson);
  }

  /** The learner wants to do something else. */
  changeActivity(): SavedActivity | null {
    const lesson = this.current();
    return lesson && this.options.teacher.change(lesson);
  }

  /** Starts fresh. The old lesson stays saved. */
  startNew(): Lesson | null {
    this.stop();
    const pair = this.pair();
    if (!pair) return null;
    const { store } = this.options;
    const current = store.latest(pair);
    // One with only her greeting is still new.
    const last = current && store.lastTurn(current.id);
    if (last && last.learnerText !== null) store.create(pair);
    return this.open();
  }

  /** Saves the message and returns at once. Her answer follows through `onTurn`. */
  send(text: string, { spoken = false } = {}): Turn {
    this.stop();
    const lesson = this.current();
    if (!lesson) throw new Error('No languages are chosen');
    return this.answer(this.options.store.addTurn(lesson.id, text, { spoken }), lesson);
  }

  /** Asks again about the last message, when there is no whole answer to it. */
  retry(): Turn {
    this.stop();
    const lesson = this.current();
    const last = lesson && this.options.store.lastTurn(lesson.id);
    if (!last?.problem || last.learnerText === null) throw new Error('Nothing to try again');
    const cleared = this.options.store.updateTurn(last.id, {
      label: null,
      mood: null,
      lines: [],
      problem: 'interrupted',
    });
    return this.answer(cleared, lesson!);
  }

  /** What she already said is kept. */
  stop(): void {
    if (!this.active) return;
    const { askId } = this.active;
    this.finish({ problem: 'stopped' });
    this.options.stopAsking(askId);
  }

  /** A line from the worker. Late ones, from a request that was stopped, are dropped. */
  said({ askId, label, mood, line }: Said): void {
    if (this.active?.askId !== askId) return;
    const lines = [...this.active.turn.lines, line];
    this.active.turn = this.options.store.updateTurn(this.active.turn.id, { label, mood, lines });
    this.options.onTurn(this.show(this.active.turn));
  }

  /** The lesson new words go to, with a greeting if it has nothing yet. */
  private current(): SavedLesson | null {
    const pair = this.pair();
    if (!pair) return null;
    const { store, teacher } = this.options;
    const lesson = store.latest(pair) ?? store.create(pair);
    if (!store.lastTurn(lesson.id)) {
      const lines = store.hasLearned(pair)
        ? welcomeBack(pair, teacher.recall(pair))
        : greeting(pair);
      store.addGreeting(lesson.id, lines);
    }
    return lesson;
  }

  private isOver(lesson: SavedLesson): boolean {
    const { store, now = Date.now } = this.options;
    const last = store.lastTurn(lesson.id);
    return !!last && last.learnerText !== null && now() - store.lastUsed(lesson.id) > BREAK_MS;
  }

  private answer(turn: SavedTurn, lesson: SavedLesson): Turn {
    const { store, teacher } = this.options;
    teacher.busy();
    const { plan, activity } = teacher.plan(lesson);
    const planned = store.updateTurn(turn.id, { activityId: activity.id });
    const askId = randomUUID();
    this.active = { askId, turn: planned, lesson };
    const shown = this.show(planned);
    this.options.onTurn(shown);
    void this.request(askId, planned, lesson, plan);
    return shown;
  }

  private async request(
    askId: string,
    turn: SavedTurn,
    lesson: SavedLesson,
    plan: AskInput['plan'],
  ): Promise<void> {
    const { store } = this.options;
    let outcome: Outcome;
    try {
      const target = await this.options.target();
      if (this.active?.askId !== askId) return;
      if (!target) return this.finish({ problem: 'no_model' });
      // Saved first: from here on, the learner's words may have left.
      this.active.turn = store.updateTurn(turn.id, { sentTo: placeOf(target) });
      outcome = await this.options.ask({
        askId,
        target,
        knownLanguage: lesson.knownLanguage,
        learningLanguage: lesson.learningLanguage,
        history: store.history(turn, target),
        message: turn.learnerText!,
        spoken: turn.spoken,
        plan,
      });
    } catch (error) {
      if (this.active?.askId !== askId) return;
      const gone = error instanceof RpcError && error.code === 'closed';
      return this.finish({ problem: gone ? 'interrupted' : 'unknown' });
    }
    // The request was made, even if the learner has moved on.
    if (outcome.usage) store.addUsage(outcome.usage);
    if (this.active?.askId !== askId) return;
    const { label, mood, problem } = outcome;
    this.finish({ problem, ...(label ? { label, mood } : {}) });
  }

  private finish(change: Pick<SavedTurn, 'problem'> & Partial<SavedTurn>): void {
    const { turn, lesson } = this.active!;
    this.active = null;
    const finished = this.options.store.updateTurn(turn.id, change);
    this.options.onTurn(this.show(finished));
    this.options.teacher.answered(finished, lesson);
  }

  private show(turn: SavedTurn): Turn {
    const answering = this.active?.turn.id === turn.id;
    // What only main needs to know stays here.
    const { id, lessonId, learnerText, spoken, label, mood, lines, problem } = turn;
    return {
      ...{ id, lessonId, learnerText, spoken, label, mood, lines, answering },
      problem: answering ? null : problem,
    };
  }

  private pair(): LanguagePair | null {
    const { known_language: known, learning_language: learning } = this.options.settings();
    return known && learning ? { known, learning } : null;
  }
}
