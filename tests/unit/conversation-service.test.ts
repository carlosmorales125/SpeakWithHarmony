import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AskInput, Line, Outcome, Turn, Usage } from '@shared/conversation';
import type { ModelTarget } from '@shared/models';
import { RpcError } from '@shared/rpc';
import { DEFAULT_SETTINGS, type Settings } from '@shared/settings';
import { openDatabase, type HarmonyDatabase } from '../../src/main/db';
import { llmUsage } from '../../src/main/db/schema';
import { ConversationService } from '../../src/main/services/conversation-service';
import { greeting } from '../../src/main/services/greetings';
import { LessonStore } from '../../src/main/services/lesson-store';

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

/** What a restart of the app does. */
function start() {
  database = openDatabase({ file: join(dir, 'harmony.db'), migrationsFolder });
  service = new ConversationService({
    store: new LessonStore(database, () => ++clock),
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
  start();
});
afterEach(() => {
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
