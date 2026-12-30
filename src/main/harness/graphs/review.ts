import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { z } from 'zod';
import type { Usage } from '@shared/conversation';
import { MIN_CONTEXT } from '@shared/models';
import {
  CHECK_RESULTS,
  itemTextSchema,
  LEVELS,
  levelSchema,
  MAX_NEW_ITEMS,
  type CheckResult,
  type Findings,
  type ReviewInput,
} from '@shared/teaching';
import { HarnessError } from '../errors';
import type { Model } from '../models';
import { REVIEW_VERSION, reviewPrompt } from '../prompts';
import { estimateTokens } from '../tokens';

/** Left free for the answer. */
const ANSWER_TOKENS = 900;
const UNKNOWN = 'unknown';

export const reviewFormat = z.toJSONSchema(
  z.object({
    items: z.array(z.object({ n: z.number(), text: z.string(), meaning: z.string() })),
    checks: z.array(z.object({ item: z.number(), result: z.enum(CHECK_RESULTS) })),
    understanding: z.enum([...LEVELS, UNKNOWN]),
    production: z.enum([...LEVELS, UNKNOWN]),
  }),
);

type Request = Omit<ReviewInput, 'reviewId' | 'target'>;

/** Leaves out the oldest turns when the model has too little room. */
export function gatherReview(request: Request, contextLength: number | null) {
  const languages = { known: request.knownLanguage, learning: request.learningLanguage };
  const system = new SystemMessage(reviewPrompt(languages, reviewFormat));
  const items = request.items.map(({ text, meaning }, item) => ({ item, text, meaning }));
  const all = request.turns.map(({ learnerText, spoken, lines }, n) => ({
    n,
    ...(learnerText === null ? {} : { learner: learnerText }),
    ...(spoken ? { said_aloud: true } : {}),
    harmony: lines.map(({ text }) => text).join(' '),
  }));
  let room =
    (contextLength ?? MIN_CONTEXT) -
    ANSWER_TOKENS -
    estimateTokens(system.text + JSON.stringify({ turns: [], items }));
  const turns: typeof all = [];
  for (const turn of all.toReversed()) {
    room -= estimateTokens(JSON.stringify(turn)) + 1;
    if (room < 0) break;
    turns.unshift(turn);
  }
  if (turns.length === 0) throw new HarnessError('prompt_too_long');
  return [system, new HumanMessage(JSON.stringify({ turns, items }))];
}

const plain = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{P}\p{S}\s]+/gu, ' ')
    .trim();

/**
 * How an item went. Who said it first is plain to see, so code decides that. The model's opinion
 * counts only for what can't be seen: an answer that was nearly right, or wrong.
 */
function settle(
  key: string,
  answers: string[],
  harmony: string[],
  opinion: CheckResult | undefined,
): CheckResult | null {
  const learner = answers.findIndex((words) => words.includes(key));
  const shown = harmony.findIndex((words) => words.includes(key));
  // In one turn, the learner speaks before Harmony answers.
  if (learner !== -1) return shown === -1 || learner <= shown ? 'alone' : 'helped';
  // It never came up, whatever the model says.
  if (shown === -1 || !opinion) return null;
  return opinion === 'alone' ? 'helped' : opinion;
}

/** Takes what is usable from the answer. The model may invent things, so each is looked up. */
export function readReview(raw: string, request: Request): Findings {
  let value: unknown;
  try {
    const answer = raw.slice(raw.lastIndexOf('</think>') + 1);
    value = JSON.parse(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1));
  } catch {
    throw new HarnessError('bad_answer');
  }
  const loose = z.object({ items: z.array(z.unknown()), checks: z.array(z.unknown()).catch([]) });
  const whole = loose.safeParse(value);
  if (!whole.success) throw new HarnessError('bad_answer');

  const learning = request.learningLanguage;
  // Harmony's lines in the language being learned. Only she is sure to say it correctly.
  const taught = request.turns.map(({ lines }) =>
    plain(
      lines
        .filter(({ lang }) => lang === learning)
        .map(({ text }) => text)
        .join(' '),
    ),
  );
  // Small models quote a phrase of the language being learned in the middle of a known line.
  const quoted = request.turns.map(({ lines }) => plain(lines.map(({ text }) => text).join(' ')));
  const found = new Map<string, Findings['items'][number]>();
  for (const entry of whole.data.items) {
    const item = itemTextSchema.extend({ n: z.number() }).safeParse(entry);
    if (!item.success) continue;
    const { n, text, meaning } = item.data;
    const key = plain(text);
    if (!key || key === plain(meaning) || found.has(key)) continue;
    const said = (texts: string[]) => {
      if (texts[n]?.includes(key)) return n;
      return texts.findIndex((words) => words.includes(key));
    };
    const turn = said(taught) === -1 ? said(quoted) : said(taught);
    if (turn !== -1) found.set(key, { text, meaning, turn });
  }

  const opinions = new Map<number, CheckResult>();
  for (const entry of whole.data.checks) {
    const check = z.object({ item: z.number(), result: z.enum(CHECK_RESULTS) }).safeParse(entry);
    if (check.success) opinions.set(check.data.item, check.data.result);
  }
  const answers = request.turns.map(({ learnerText }) => plain(learnerText ?? ''));
  const checks = request.items.flatMap(({ text }, item) => {
    const result = settle(plain(text), answers, quoted, opinions.get(item));
    return result ? [{ item, result }] : [];
  });
  const levels = z
    .object({
      understanding: levelSchema.nullable().catch(null),
      production: levelSchema.nullable().catch(null),
    })
    .parse(value);
  return {
    items: [...found.values()].slice(0, MAX_NEW_ITEMS),
    checks,
    ...levels,
  };
}

/** One request. What it cost counts even when the answer is no use. */
export async function review(
  request: Request,
  { model, signal }: { model: Model; signal: AbortSignal },
): Promise<{ findings: Findings | null; usage: Usage }> {
  let raw = '';
  const usage = await model.stream({
    promptVersion: REVIEW_VERSION,
    messages: gatherReview(request, model.contextLength),
    format: reviewFormat,
    signal,
    onText: (piece) => {
      raw += piece;
    },
  });
  try {
    return { findings: readReview(raw, request), usage };
  } catch {
    return { findings: null, usage };
  }
}
