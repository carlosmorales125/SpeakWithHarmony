import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AskInput, Line, Outcome, Turn, Usage } from '@shared/conversation';
import type { ModelTarget } from '@shared/models';
import { RpcError } from '@shared/rpc';
import { DEFAULT_SETTINGS, type Settings } from '@shared/settings';
import type { Activity, Findings, ReviewInput } from '@shared/teaching';
import { openDatabase, type HarmonyDatabase } from '../../src/main/db';
import { llmUsage } from '../../src/main/db/schema';
import { ConversationService } from '../../src/main/services/conversation-service';
import { greeting } from '../../src/main/services/greetings';
import { LearnerStore } from '../../src/main/services/learner-store';
import { LessonStore } from '../../src/main/services/lesson-store';
import { Teacher } from '../../src/main/services/teacher';

const migrationsFolder = join(import.meta.dirname, '../../src/main/db/migrations');
const hola: Line = { lang: 'es', text: '¡Hola!', translation: 'Hello!' };
const usage: Usage = {
  provider: 'local',
  model: 'm',
  promptVersion: 'conversation.v1',
  inputTokens: 40,
  outputTokens: 10,
  cost: 0,
};
const greeted = {
  learnerText: null,
  label: 'lesson',
  mood: 'delighted',
  lines: greeting({ known: 'en', learning: 'es' }),
};
const done: Outcome = { label: 'lesson', mood: 'warm', problem: null, usage };
const MODEL: ModelTarget = {
  provider: 'ollama',
  baseUrl: 'http://127.0.0.1:1',
  model: 'm',
  structured: 'schema',
  contextLength: 8_192,
  free: true,
  onThisComputer: true,
};
const ONLINE: ModelTarget = {
  ...MODEL,
  ...{ provider: 'openrouter', baseUrl: 'https://openrouter.test/api/v1', onThisComputer: false },
};

let dir: string;
let database: HarmonyDatabase;
let clock: number;
let settings: Settings;
let target: ModelTarget | null;
let asked: { input: AskInput; end: PromiseWithResolvers<Outcome> }[];
let stopped: string[];
let told: Turn[];
let service: ConversationService;
let teacher: Teacher;
let learners: LearnerStore;
let reviews: ReviewInput[];
let findings: Findings | null;
let activities: (Activity | null)[];

/** What a restart of the app does. */
function start() {
  database = openDatabase({ file: join(dir, 'harmony.db'), migrationsFolder });
  const now = () => ++clock;
  const lessons = new LessonStore(database, now);
  learners = new LearnerStore(database, now);
  teacher = new Teacher({
    ...{ lessons, learners },
    settings: () => settings,
    canTalk: () => true,
    target: () => Promise.resolve(target),
    review: (input) => {
      reviews.push(input);
      return Promise.resolve({ findings, usage: findings && usage });
    },
    stopReview: () => {},
    onActivity: (activity) => activities.push(activity),
    random: () => 0.9,
  });
  service = new ConversationService({
    ...{ store: lessons, teacher, now },
    settings: () => settings,
    target: () => Promise.resolve(target),
    ask: (input) => {
      const end = Promise.withResolvers<Outcome>();
      asked.push({ input, end });
      return end.promise;
    },
    stopAsking: (askId) => stopped.push(askId),
    onTurn: (turn) => told.push(turn),
  });
}
async function askedTimes(count: number) {
  await vi.waitFor(() => expect(asked).toHaveLength(count));
  return asked.at(-1)!;
}
async function converse(text: string) {
  service.send(text);
  const { input, end } = await askedTimes(asked.length + 1);
  service.said({ askId: input.askId, label: 'lesson', mood: 'warm', line: hola });
  end.resolve(done);
  await vi.waitFor(() => expect(told.at(-1)?.answering).toBe(false));
}
/** Without her greeting, which starts every lesson. */
const turns = () => service.open()!.turns.slice(1);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'harmony lessons '));
  clock = 0;
  settings = { ...DEFAULT_SETTINGS, known_language: 'en', learning_language: 'es' };
  target = MODEL;
  asked = [];
  stopped = [];
  told = [];
  reviews = [];
  findings = null;
  activities = [];
  start();
});
afterEach(() => {
  teacher.close();
  database.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('ConversationService', () => {
  it('has no lesson until both languages are chosen', () => {
    settings = { ...settings, learning_language: null };
    expect(service.open()).toBeNull();
    expect(service.startNew()).toBeNull();
    expect(() => service.send('Hi')).toThrow();
  });

  it('starts with a greeting, once, that uses no request', () => {
    const [first, ...rest] = service.open()!.turns;
    expect(first).toMatchObject({ ...greeted, problem: null, answering: false });
    expect(first!.lines[0]).toEqual({
      ...{ lang: 'es', text: '¡Hola! Me llamo Harmony.' },
      translation: 'Hello! My name is Harmony.',
    });
    expect(rest).toEqual([]);
    expect(service.open()!.turns).toHaveLength(1);
    expect(() => service.retry()).toThrow();
    expect(asked).toEqual([]);
  });

  it('saves the message first, then each line, then the end', async () => {
    const first = service.send('Hi');
    expect(first).toMatchObject({ learnerText: 'Hi', lines: [], answering: true, problem: null });
    const { input, end } = await askedTimes(1);
    expect(input).toMatchObject({ message: 'Hi', history: [greeted], knownLanguage: 'en' });
    service.said({ askId: input.askId, label: 'lesson', mood: 'curious', line: hola });
    expect(turns()[0]).toMatchObject({ lines: [hola], mood: 'curious', answering: true });
    end.resolve(done);
    await vi.waitFor(() => expect(told).toHaveLength(3));
    expect(told[0]).toEqual(first);
    expect(told[2]).toEqual({
      ...first,
      ...{ label: 'lesson', mood: 'warm', lines: [hola], answering: false },
    });
    expect(database.db.select().from(llmUsage).all()).toMatchObject([usage]);
  });

  it('continues the lesson after a restart, and tells the model what came before', async () => {
    await converse('Hi');
    database.close();
    start();
    expect(turns()).toHaveLength(1);
    service.send('Again');
    const { input } = await askedTimes(2);
    expect(input.history).toEqual([
      greeted,
      { learnerText: 'Hi', label: 'lesson', mood: 'warm', lines: [hola] },
    ]);
  });

  it('keeps the message and her lines when the app dies halfway', async () => {
    service.send('Hi');
    const { input } = await askedTimes(1);
    service.said({ askId: input.askId, label: 'lesson', mood: 'warm', line: hola });
    database.close();
    start();
    expect(turns()).toMatchObject([
      { learnerText: 'Hi', lines: [hola], problem: 'interrupted', answering: false },
    ]);
  });

  it('stops, keeps what she said and ignores what comes late', async () => {
    service.send('Hi');
    const { input, end } = await askedTimes(1);
    const { askId } = input;
    service.said({ askId, label: 'lesson', mood: 'warm', line: hola });
    service.stop();
    expect(stopped).toEqual([askId]);
    service.said({ askId, label: 'lesson', mood: 'warm', line: hola });
    end.resolve(done);
    await end.promise;
    expect(turns()).toMatchObject([{ lines: [hola], problem: 'stopped', answering: false }]);
    service.stop();
    expect(stopped).toHaveLength(1);
  });

  it('never asks when it is stopped before the model is known', async () => {
    service.send('Hi');
    service.stop();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(asked).toEqual([]);
  });

  it('answers one message at a time', async () => {
    service.send('One');
    const { input } = await askedTimes(1);
    service.send('Two');
    expect(stopped).toEqual([input.askId]);
    expect(turns()).toMatchObject([
      { learnerText: 'One', problem: 'stopped' },
      { learnerText: 'Two', answering: true },
    ]);
    // She never answered the first one.
    expect((await askedTimes(2)).input.history).toEqual([greeted]);
  });

  it('says why there is no answer, and tries again on request only', async () => {
    target = null;
    service.send('Hi');
    await vi.waitFor(() => expect(turns()[0]!.problem).toBe('no_model'));
    target = MODEL;
    expect(service.retry()).toMatchObject({ learnerText: 'Hi', answering: true });
    const { input, end } = await askedTimes(1);
    expect(input.message).toBe('Hi');
    end.reject(new RpcError('closed'));
    await vi.waitFor(() => expect(turns()[0]!.problem).toBe('interrupted'));
    expect(asked).toHaveLength(1);
    expect(turns()).toHaveLength(1);
  });

  it('has nothing to try again after a whole answer', async () => {
    await converse('Hi');
    expect(() => service.retry()).toThrow();
  });

  it('goes back to the last lesson of a pair of languages', async () => {
    await converse('Hi');
    const spanish = service.open()!.id;
    service.send('More');
    const { input } = await askedTimes(2);
    settings = { ...settings, learning_language: 'ja' };
    expect(service.open()).toMatchObject({ learningLanguage: 'ja', turns: [{}] });
    expect(stopped).toEqual([input.askId]);
    settings = { ...settings, learning_language: 'es' };
    expect(service.open()).toMatchObject({ id: spanish });
    expect(turns()).toHaveLength(2);
  });

  it('starts a new lesson, keeps the old one, and makes no pile of empty ones', async () => {
    await converse('Hi');
    const old = service.open()!.id;
    const fresh = service.startNew()!;
    expect(fresh.turns).toMatchObject([{ learnerText: null }]);
    expect(fresh.id).not.toBe(old);
    expect(service.startNew()!.id).toBe(fresh.id);
    expect(service.open()!.id).toBe(fresh.id);
    expect(new LessonStore(database).turns(old)).toHaveLength(2);
  });

  it('still opens a lesson with a damaged turn', async () => {
    await converse('Hi');
    database.client
      .prepare(
        "update turns set lines_json = '{', label = 'x', mood = 'x', problem = 'x' where id > 1",
      )
      .run();
    expect(turns()).toMatchObject([
      { learnerText: 'Hi', lines: [], label: null, mood: null, problem: 'unknown' },
    ]);
  });
});

describe('teaching', () => {
  const DAY = 24 * 60 * 60 * 1_000;
  const nothing: Findings = { items: [], checks: [], understanding: null, production: null };
  const learned: Findings = {
    items: [{ text: 'buenas noches', meaning: 'good night', turn: 0 }],
    checks: [],
    ...{ understanding: 'A2', production: 'A1' },
  };

  it('uses the next day what was learned the day before', async () => {
    await converse('How do I say good night?');
    await converse('Buenas noches');
    const yesterday = service.open()!.id;
    clock += DAY;
    findings = learned;
    database.close();
    start();

    // Opening her looks back at yesterday, with one request.
    const today = service.open()!;
    expect(today.id).not.toBe(yesterday);
    expect(today.turns[0]!.lines[0]!.text).toBe('¡Hola de nuevo!');
    await vi.waitFor(() => expect(learners.level('es')).not.toBeNull());
    expect(reviews).toHaveLength(1);
    expect(reviews[0]!.turns.map(({ learnerText }) => learnerText)).toEqual([
      'How do I say good night?',
      'Buenas noches',
    ]);

    clock += DAY;
    const next = service.open()!;
    // Nothing was said in the last one, so it is still new.
    expect(next.id).toBe(today.id);
    service.send('Hi');
    const { input } = await askedTimes(3);
    expect(input.plan).toMatchObject({
      ...{ level: 'A2', turn: 1 },
      practise: [{ text: 'buenas noches', meaning: 'good night' }],
    });
  });

  it('asks for something due when it says hello again', async () => {
    await converse('One');
    await converse('Two');
    findings = learned;
    await teacher.reviewAll();
    clock += DAY;
    const { turns: greeting } = service.open()!;
    expect(greeting[0]!.lines[1]).toEqual({
      ...{ lang: 'en', text: 'How do you say “good night”?', translation: '' },
    });
    // The answer to it is checked in the next look back.
    await converse('Buenas noches!');
    await converse('Did I get it right?');
    findings = { ...nothing, checks: [{ item: 0, result: 'alone' }] };
    await teacher.reviewAll();
    expect(reviews.at(-1)!.items).toEqual([{ text: 'buenas noches', meaning: 'good night' }]);
    expect(learners.due({ known: 'en', learning: 'es' }, 9)).toEqual([]);
  });

  it('never looks back at the same turns twice, or at very little', async () => {
    await converse('One');
    findings = nothing;
    await teacher.reviewAll();
    expect(reviews).toHaveLength(0);
    await converse('Two');
    await teacher.reviewAll();
    await teacher.reviewAll();
    expect(reviews).toHaveLength(1);
  });

  it('tries again later when nobody answered', async () => {
    await converse('One');
    await converse('Two');
    await teacher.reviewAll();
    findings = nothing;
    await teacher.reviewAll();
    expect(reviews).toHaveLength(2);
    target = null;
    await teacher.reviewAll();
    expect(reviews).toHaveLength(2);
  });

  it('leaves out everything that was not about the lesson', async () => {
    await converse('One');
    await converse('Two');
    service.send('Something private');
    const { end } = await askedTimes(3);
    end.resolve({ ...done, label: 'crisis' });
    await vi.waitFor(() => expect(told.at(-1)?.answering).toBe(false));
    findings = nothing;
    await teacher.reviewAll();
    expect(JSON.stringify(reviews)).not.toContain('private');
  });

  it('goes on to another activity when one is over, or when asked', async () => {
    expect(service.activity()).toMatchObject({ method: 'conversation', reason: 'start' });
    for (let i = 0; i < 8; i++) await converse(`Turn ${i}`);
    expect(asked.map(({ input }) => input.plan.turn)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const next = activities.at(-1)!;
    expect(next.goal).not.toBe('speaking');
    const other = service.changeActivity()!;
    expect(other).toMatchObject({ reason: 'asked' });
    expect(other.method).not.toBe(next.method);
    expect(service.activity()).toEqual(other);
  });

  it('never sends online what was said to a model on this computer', async () => {
    await converse('Something private');
    await converse('And more');
    findings = nothing;
    target = ONLINE;
    await teacher.reviewAll();
    expect(reviews).toEqual([]);

    service.send('Now online');
    const { input, end } = await askedTimes(3);
    expect(input.history).toEqual([greeted]);
    end.resolve(done);
    await vi.waitFor(() => expect(told.at(-1)?.answering).toBe(false));
    await converse('Online again');
    // What went there before may go there again.
    expect(asked.at(-1)!.input.history.map(({ learnerText }) => learnerText)).toEqual([
      null,
      'Now online',
    ]);
    await teacher.reviewAll();
    expect(reviews).toHaveLength(1);
    expect(JSON.stringify(reviews)).not.toContain('private');
    // Another model on the same server elsewhere may pass text on.
    const network = { ...MODEL, baseUrl: 'http://192.168.1.5:11434', onThisComputer: false };
    target = network;
    await converse('In my network');
    target = { ...network, model: 'big:cloud' };
    service.send('Cloud');
    expect((await askedTimes(6)).input.history).toEqual([greeted]);
    // Another online server is somewhere new.
    target = { ...ONLINE, baseUrl: 'https://other.test/v1' };
    service.send('Elsewhere');
    expect((await askedTimes(7)).input.history).toEqual([greeted]);
  });

  it('looks back at a private lesson once a model on this computer is there again', async () => {
    await converse('Something private');
    await converse('And more');
    findings = nothing;
    target = ONLINE;
    await teacher.reviewAll();
    target = MODEL;
    await teacher.reviewAll();
    expect(reviews).toHaveLength(1);
    expect(reviews[0]!.target.onThisComputer).toBe(true);
  });

  it('puts what was said aloud under speaking, and what was typed under writing', async () => {
    service.send('Hola', { spoken: true });
    const { input, end } = await askedTimes(1);
    expect(input.spoken).toBe(true);
    end.resolve(done);
    await vi.waitFor(() => expect(told.at(-1)?.answering).toBe(false));
    service.send('Buenas', { spoken: true });
    (await askedTimes(2)).end.resolve(done);
    await vi.waitFor(() => expect(told.at(-1)?.answering).toBe(false));
    findings = learned;
    await teacher.reviewAll();
    expect(teacher.progress({ known: 'en', learning: 'es' })).toMatchObject({
      total: 1,
      skills: [
        { skill: 'speaking', level: 'A1' },
        { skill: 'listening', level: 'A2' },
        { skill: 'reading', level: null },
        { skill: 'writing', level: null },
      ],
    });
    learners.forgetAll({ learning: 'es' });
    expect(teacher.progress({ known: 'en', learning: 'es' })).toMatchObject({
      total: 0,
      skills: [{ level: null }, {}, {}, {}],
    });
  });
});
