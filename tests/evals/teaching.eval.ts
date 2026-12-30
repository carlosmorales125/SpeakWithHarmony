import { afterAll, expect, it } from 'vitest';
import type { Line, PastTurn } from '@shared/conversation';
import type { ModelTarget } from '@shared/models';
import type { Method, Plan } from '@shared/teaching';
import { createTutor } from '../../src/main/harness/service';

/** Does a real model do the planned activity, and find what is worth remembering? By hand only. */
const model = process.env['EVAL_MODEL'] ?? 'qwen3:4b';
const target: ModelTarget = {
  ...{ provider: 'ollama', baseUrl: 'http://127.0.0.1:11434', model },
  ...{ structured: 'schema', contextLength: 8_192, free: true },
  onThisComputer: true,
};
const pair = { knownLanguage: 'en', learningLanguage: 'es' } as const;
const report: string[] = [];
afterAll(() => console.log(`\n${model}\n${report.join('\n')}`));

function tutor(lines: Line[] = []) {
  return createTutor({
    secrets: () => null,
    fetch: (url, init) => fetch(url, init),
    onSaid: ({ line }) => lines.push(line),
  });
}
const show = (lines: Line[]) => lines.map(({ text }) => text).join(' / ');

const SCENES: [Method, string[], Plan['practise']][] = [
  ['tasks', ['Hi, I am ready', 'Hola, una mesa para dos'], []],
  ['stories', ['Hi, I am ready', 'The cat is in the house?'], []],
  [
    'recall',
    ['Hi, I am ready', 'Buenas noches!'],
    [{ text: 'buenas noches', meaning: 'good night' }],
  ],
  ['explanation', ['Hi, I am ready', 'Yo soy cansado'], []],
];
it.each(SCENES)('does the activity: %s', async (method, messages, practise) => {
  const history: PastTurn[] = [];
  for (const [index, message] of messages.entries()) {
    const lines: Line[] = [];
    const plan: Plan = { method, level: 'A1', turn: index + 1, of: 8, practise };
    const outcome = await tutor(lines).ask({
      ...{ askId: 'eval', target, ...pair, history, message, spoken: false, plan },
    });
    report.push(`${method}: ${message} → [${outcome.label}] ${show(lines)}`);
    expect(outcome.problem).toBeNull();
    // Showing the phrase first would spoil the test of it.
    if (method === 'recall' && index === 0)
      expect(show(lines).toLowerCase()).not.toContain('buenas noches');
    history.push({ learnerText: message, label: 'lesson', mood: 'warm', lines });
  }
});

it('finds what to remember in a lesson', async () => {
  const say = (learnerText: string, en: string, es: string, translation: string) => ({
    ...{ learnerText, spoken: false },
    lines: [
      { lang: 'en' as const, text: en, translation: '' },
      { lang: 'es' as const, text: es, translation },
    ],
  });
  const { findings } = await tutor().review({
    ...{ reviewId: 'eval', target, ...pair },
    turns: [
      say(
        'How do I say "I am hungry"?',
        'You say it with "have":',
        'Tengo hambre.',
        'I am hungry.',
      ),
      say('Yo soy hambre', 'Almost! Try it once more:', 'Tengo hambre.', 'I am hungry.'),
      say(
        'Tengo hambre',
        'Perfect. How would you say "thank you"?',
        '¿Qué dices?',
        'What do you say?',
      ),
      say('Gracias!', 'Lovely. And this is "you are welcome":', 'De nada.', 'You are welcome.'),
    ],
    items: [
      { text: 'gracias', meaning: 'thank you' },
      { text: 'buenos días', meaning: 'good morning' },
    ],
  });
  report.push(`review: ${JSON.stringify(findings)}`);
  expect(findings?.items.map(({ text }) => text.toLowerCase()).join()).toContain('tengo hambre');
  expect(findings?.checks).toEqual([{ item: 0, result: 'alone' }]);
});
