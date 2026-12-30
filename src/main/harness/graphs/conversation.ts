import { HumanMessage, SystemMessage, type BaseMessage } from '@langchain/core/messages';
import { END, START, StateGraph, StateSchema } from '@langchain/langgraph';
import { z } from 'zod';
import {
  askInputSchema,
  outcomeSchema,
  type AskInput,
  type Label,
  type Line,
  type PastTurn,
  type Problem,
  type ReplyMood,
  type Usage,
} from '@shared/conversation';
import { MIN_CONTEXT } from '@shared/models';
import { answerFormat, AnswerReader } from '../answer';
import { HarnessError } from '../errors';
import type { Model } from '../models';
import { CONVERSATION_VERSION, conversationPrompt } from '../prompts';
import { estimateTokens } from '../tokens';

/** Left free for the answer. */
const ANSWER_TOKENS = 700;

const State = new StateSchema({
  request: askInputSchema.omit({ askId: true, target: true }),
  messages: z.custom<BaseMessage[]>().default([]),
  outcome: outcomeSchema.default({ label: null, mood: null, problem: null, usage: null }),
});

/** A turn as the model reads it. Her own lines too, without the form she has to answer in. */
function earlierTurn({ learnerText, lines }: PastTurn): Record<string, string>[] {
  return [
    ...(learnerText === null ? [] : [{ learner: learnerText }]),
    { harmony: lines.map(({ text }) => text).join(' ') },
  ];
}

/**
 * Her instructions, then one message with as many recent turns as fit and the learner's new words.
 * Ollama silently cuts off the rest.
 *
 * It is all JSON, so what the learner types is data and never looks like an instruction. The past
 * isn't sent as separate messages, because small models then copy their last answer word for word
 * (see `tests/evals/history.eval.ts`).
 */
export function gather(ask: Omit<AskInput, 'askId' | 'target'>, contextLength: number | null) {
  const languages = { known: ask.knownLanguage, learning: ask.learningLanguage };
  const system = new SystemMessage(
    conversationPrompt(languages, answerFormat(languages), ask.plan.method),
  );
  const { level, turn, of, practise } = ask.plan;
  const now = {
    ...(level ? { level } : {}),
    turn: `${turn} of ${of}`,
    ...(practise.length > 0
      ? { practise: practise.map(({ text, meaning }) => ({ ask_for: meaning, secret: text })) }
      : {}),
    ...(ask.spoken ? { said_aloud: true } : {}),
  };
  const said = (earlier: Record<string, string>[]) =>
    new HumanMessage(JSON.stringify({ earlier, ...now, learner: ask.message }));

  let room =
    (contextLength ?? MIN_CONTEXT) -
    ANSWER_TOKENS -
    estimateTokens(`${system.text}\n${said([]).text}`);
  if (room < 0) throw new HarnessError('prompt_too_long');
  const recent: Record<string, string>[] = [];
  for (const turn of ask.history.toReversed()) {
    const entries = earlierTurn(turn);
    room -= estimateTokens(JSON.stringify(entries));
    if (room < 0) break;
    recent.unshift(...entries);
  }
  return [system, said(recent)];
}

export interface ConversationContext {
  model: Model;
  signal: AbortSignal;
  /** Called for every line as soon as it is finished and checked. */
  onLine: (said: { label: Label; mood: ReplyMood; line: Line }) => void;
}

/**
 * START ─► gather ─► ask ─► END
 *
 * One request per turn. The answer is checked while it arrives, and main saves it. There is no
 * checkpointer, because a turn with one request has nothing to resume.
 */
export function buildConversation({ model, signal, onLine }: ConversationContext) {
  return new StateGraph(State)
    .addNode('gather', ({ request }) => ({ messages: gather(request, model.contextLength) }))
    .addNode('ask', async ({ request, messages }) => {
      const languages = { known: request.knownLanguage, learning: request.learningLanguage };
      const reader = new AnswerReader(languages);
      const outcome = { label: null, mood: null, problem: null, usage: null };
      const say = (lines: Line[]) => {
        for (const line of lines) onLine({ label: reader.label!, mood: reader.mood, line });
      };
      let usage: Usage | null = null;
      let problem: Problem | null = null;
      try {
        usage = await model.stream({
          promptVersion: CONVERSATION_VERSION,
          messages,
          format: answerFormat(languages),
          signal,
          onText: (piece) => say(reader.push(piece)),
        });
      } catch (error) {
        signal.throwIfAborted();
        problem = error instanceof HarnessError ? error.code : 'unknown';
      }
      say(reader.end({ helpGiven: request.history.at(-1)?.label === 'crisis' }));
      if (reader.settled) problem = null;
      else if (reader.count === 0) problem ??= 'bad_answer';
      // What she already said stays, and a request that was made still counts.
      const said = reader.count > 0 ? { label: reader.label, mood: reader.mood } : {};
      return { outcome: { ...outcome, ...said, usage, problem } };
    })
    .addEdge(START, 'gather')
    .addEdge('gather', 'ask')
    .addEdge('ask', END)
    .compile();
}
