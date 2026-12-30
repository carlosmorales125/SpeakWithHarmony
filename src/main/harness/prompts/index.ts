import type { TaughtLanguage } from '@shared/languages';
import type { Languages } from '../answer';
import conversation from './conversation.v1.md?raw';
import format from './format.md?raw';
import review from './review.v1.md?raw';
import { methods } from '../../teaching/methods';
import type { Method } from '@shared/teaching';

/** To change the prompt, add a new file with the next version, so past requests stay comparable. */
export const CONVERSATION_VERSION = 'conversation.v1';
export const REVIEW_VERSION = 'review.v1';

const names = new Intl.DisplayNames('en', { type: 'language' });
const nameOf = (language: TaughtLanguage) => names.of(language) ?? language;

/** Her instructions for a lesson, with the form of the answer: some models have nothing else to go by. */
export function conversationPrompt(
  languages: Languages,
  answerFormat: Record<string, unknown>,
  method: Method,
): string {
  return fill(conversation, languages, answerFormat, { activity: methods[method].instructions });
}

export const reviewPrompt = (languages: Languages, answerFormat: Record<string, unknown>) =>
  fill(review, languages, answerFormat);

function fill(
  prompt: string,
  { known, learning }: Languages,
  answerFormat: Record<string, unknown>,
  more: Record<string, string> = {},
): string {
  const values: Record<string, string> = {
    known: nameOf(known),
    knownCode: known,
    learning: nameOf(learning),
    learningCode: learning,
    ...more,
  };
  const text = prompt.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => {
    const value = values[name];
    if (value === undefined) throw new Error(`The prompt uses an unknown value: ${name}`);
    return value;
  });
  return `${text.trim()}\n\n${format.trim()}\n${JSON.stringify(answerFormat)}`;
}
