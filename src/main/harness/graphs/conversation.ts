import { AIMessage, HumanMessage, SystemMessage, type BaseMessage } from '@langchain/core/messages';
import { END, START, StateGraph, StateSchema } from '@langchain/langgraph';
import { z } from 'zod';
import {
  askInputSchema,
  outcomeSchema,
  showsModelLines,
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

/** Always wrapped, so what the learner types is data and never looks like an instruction. */
const learnerSays = (text: string) => new HumanMessage(JSON.stringify({ learner: text }));

function pastMessages({ learnerText, label, mood, lines }: PastTurn): BaseMessage[] {
  return [
    learnerText === null
      ? new HumanMessage(JSON.stringify({ event: 'The learner has just sat down with you.' }))
      : learnerSays(learnerText),
    // In the form she must answer in, which also reminds small models of it.
    // A prepared line was never the model's own: it had to leave the list empty.
    new AIMessage(JSON.stringify({ label, mood, lines: showsModelLines(label) ? lines : [] })),
  ];
}

/** Her instructions, as many recent turns as fit, and the new message. Ollama silently cuts off the rest. */
export function gather(ask: Omit<AskInput, 'askId' | 'target'>, contextLength: number | null) {
  const languages = { known: ask.knownLanguage, learning: ask.learningLanguage };
  const system = new SystemMessage(conversationPrompt(languages, answerFormat(languages)));
  const message = learnerSays(ask.message);
  const size = (messages: BaseMessage[]) => estimateTokens(messages.map((m) => m.text).join('\n'));

  let room = (contextLength ?? MIN_CONTEXT) - ANSWER_TOKENS - size([system, message]);
  if (room < 0) throw new HarnessError('prompt_too_long');
  const recent: BaseMessage[] = [];
  for (const turn of ask.history.toReversed()) {
    const messages = pastMessages(turn);
    room -= size(messages);
    if (room < 0) break;
    recent.unshift(...messages);
  }
  return [system, ...recent, message];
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
