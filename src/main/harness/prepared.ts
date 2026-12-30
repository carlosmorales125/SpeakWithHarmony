import type { Label, Line } from '@shared/conversation';
import type { TaughtLanguage } from '@shared/languages';
import texts from './prepared-lines.json';

export type PreparedLabel = Exclude<Label, 'lesson'>;

/** Written by hand, never by a model. A missing language or label is a type error. */
const LINES: Record<TaughtLanguage, Record<PreparedLabel, string>> = texts;

/**
 * What Harmony says when code drops the model's words, in the language the learner knows. The one
 * for `crisis` follows the model's own words, and points to help.
 */
export const preparedLine = (label: PreparedLabel, known: TaughtLanguage): Line => ({
  lang: known,
  text: LINES[known][label],
  translation: '',
});
