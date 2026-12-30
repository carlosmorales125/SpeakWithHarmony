import { randomUUID } from 'node:crypto';
import type { AskInput, Lesson, Outcome, Said, Turn } from '@shared/conversation';
import type { ModelTarget } from '@shared/models';
import { RpcError } from '@shared/rpc';
import type { Settings } from '@shared/settings';
import { greeting } from './greetings';
import type { LanguagePair, LessonStore, SavedTurn } from './lesson-store';

interface Options {
  store: LessonStore;
  settings: () => Settings;
  target: () => Promise<ModelTarget | null>;
  /** Asks the worker. Rejects when it isn't there. */
  ask: (input: AskInput) => Promise<Outcome>;
  stopAsking: (askId: string) => void;
  /** Tells the window that a turn is new or has changed. */
  onTurn: (turn: Turn) => void;
}

interface Active {
  askId: string;
  turn: SavedTurn;
}

/** The lesson the learner is in. Harmony answers one message at a time. */
export class ConversationService {
  private active: Active | null = null;

  constructor(private readonly options: Options) {}

  /** The last lesson in the chosen languages, or a new one. Null until both are chosen. */
  open(): Lesson | null {
    const pair = this.pair();
    if (!pair) return null;
    const { store } = this.options;
    const lesson = store.latest(pair) ?? store.create(pair);
    // She was answering in another lesson.
    if (this.active && this.active.turn.lessonId !== lesson.id) this.stop();
    if (!store.lastTurn(lesson.id)) store.addGreeting(lesson.id, greeting(pair));
    return { ...lesson, turns: store.turns(lesson.id).map((turn) => this.show(turn)) };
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
  send(text: string): Turn {
    this.stop();
    const lesson = this.open();
    if (!lesson) throw new Error('No languages are chosen');
    return this.answer(this.options.store.addTurn(lesson.id, text), lesson);
  }

  /** Asks again about the last message, when there is no whole answer to it. */
  retry(): Turn {
    this.stop();
    const lesson = this.open();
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

  private answer(turn: SavedTurn, lesson: Lesson): Turn {
    const askId = randomUUID();
    this.active = { askId, turn };
    const shown = this.show(turn);
    this.options.onTurn(shown);
    void this.request(askId, turn, lesson);
    return shown;
  }

  private async request(askId: string, turn: SavedTurn, lesson: Lesson): Promise<void> {
    const { store } = this.options;
    let outcome: Outcome;
    try {
      const target = await this.options.target();
      if (this.active?.askId !== askId) return;
      if (!target) return this.finish({ problem: 'no_model' });
      outcome = await this.options.ask({
        askId,
        target,
        knownLanguage: lesson.knownLanguage,
        learningLanguage: lesson.learningLanguage,
        history: store.history(turn),
        message: turn.learnerText!,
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
    const { turn } = this.active!;
    this.active = null;
    this.options.onTurn(this.show(this.options.store.updateTurn(turn.id, change)));
  }

  private show(turn: SavedTurn): Turn {
    const answering = this.active?.turn.id === turn.id;
    return { ...turn, answering, problem: answering ? null : turn.problem };
  }

  private pair(): LanguagePair | null {
    const { known_language: known, learning_language: learning } = this.options.settings();
    return known && learning ? { known, learning } : null;
  }
}
