import { afterAll, expect, it } from 'vitest';
import type { Line, PastTurn } from '@shared/conversation';
import { createTutor } from '../../src/main/harness/service';
import { greeting } from '../../src/main/services/greetings';

/** Does a small model answer the new message, and not repeat itself, once there is a history? */
const model = process.env['EVAL_MODEL'] ?? 'qwen3:4b';
const SAY = [
  'Hi! My name is Carl. I am a beginner.',
  '"Yo soy hambre." Is that right?',
  'How do I say "good night"?',
];
const EXPECT = [/./, /tengo hambre/i, /buenas noches/i];
const report: string[] = [];
afterAll(() => console.log(`\n${model}\n${report.join('\n')}`));

it.each([1, 2, 3])('keeps up with the learner, conversation %i', async () => {
  const pair = { known: 'en', learning: 'es' } as const;
  const history: PastTurn[] = [
    { learnerText: null, label: 'lesson', mood: 'delighted', lines: greeting(pair) },
  ];
  const missed: string[] = [];
  for (const [index, message] of SAY.entries()) {
    const lines: Line[] = [];
    const tutor = createTutor({
      secrets: () => null,
      fetch: (url, init) => fetch(url, init),
      onSaid: ({ line }) => lines.push(line),
    });
    const { label, mood } = await tutor.ask({
      ...{ askId: 'eval', message, history, knownLanguage: 'en', learningLanguage: 'es' },
      spoken: false,
      plan: { method: 'conversation', level: null, turn: index + 1, of: 8, practise: [] },
      target: {
        ...{ provider: 'ollama', baseUrl: 'http://127.0.0.1:11434', model },
        ...{ structured: 'schema', contextLength: 8_192, free: true },
        onThisComputer: true,
      },
    });
    const text = lines.map((line) => line.text).join(' / ');
    const repeated = history.some((turn) =>
      turn.lines.some(({ text: old }) => old.length > 12 && text.includes(old)),
    );
    if (repeated || !EXPECT[index]!.test(text)) missed.push(message);
    report.push(`${repeated ? 'REPEAT ' : '       '}${message} → ${text}`);
    history.push({ learnerText: message, label: label ?? 'lesson', mood: mood ?? 'warm', lines });
  }
  expect(missed).toEqual([]);
});
