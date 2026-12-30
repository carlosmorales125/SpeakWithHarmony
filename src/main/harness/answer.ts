import { z } from 'zod';
import {
  labelSchema,
  LABELS,
  lineSchema,
  MAX_LINES,
  moodSchema,
  REPLY_MOODS,
  showsModelLines,
  type Label,
  type Line,
  type ReplyMood,
} from '@shared/conversation';
import type { TaughtLanguage } from '@shared/languages';
import { HarnessError } from './errors';
import { preparedLine, type PreparedLabel } from './prepared';

export interface Languages {
  known: TaughtLanguage;
  learning: TaughtLanguage;
}

/**
 * The form an answer must have. The label comes first, so it can be checked before anything is
 * shown. Limits are left out because some providers refuse them; the reader applies them.
 */
export const answerFormat = ({ known, learning }: Languages) =>
  z.toJSONSchema(
    z.object({
      label: z.enum(LABELS),
      mood: z.enum(REPLY_MOODS),
      lines: z.array(
        z.object({ lang: z.enum([known, learning]), text: z.string(), translation: z.string() }),
      ),
    }),
  );

interface Read {
  label: unknown;
  mood: unknown;
  lines: string[];
}

/** Where the answer starts, after any thinking the model wrote out first. */
function answerStart(raw: string): number {
  const start = raw.indexOf('{');
  const thinking = raw.indexOf('<think>');
  if (thinking === -1 || (start !== -1 && start < thinking)) return start;
  const end = raw.indexOf('</think>', thinking);
  return end === -1 ? -1 : raw.indexOf('{', end);
}

/**
 * Reads as much as is certain from JSON that is still being written: the finished label and mood,
 * and every finished object in `lines`.
 */
function readSoFar(raw: string): Read {
  const read: Read = { label: undefined, mood: undefined, lines: [] };
  const start = answerStart(raw);
  if (start === -1) return read;

  let depth = 0;
  let key = '';
  let isValue = false;
  let stringStart = -1;
  let lineStart = -1;
  for (let i = start; i < raw.length; i++) {
    const character = raw[i];
    if (stringStart !== -1) {
      if (character === '\\') i += 1;
      else if (character === '"') {
        if (depth === 1) {
          const text = raw.slice(stringStart + 1, i);
          if (!isValue) key = text;
          else if ((key === 'label' || key === 'mood') && read[key] === undefined) read[key] = text;
        }
        stringStart = -1;
      }
    } else if (character === '"') stringStart = i;
    else if (character === ':') isValue = true;
    else if (character === ',') isValue = false;
    else if (character === '{' || character === '[') {
      depth += 1;
      if (depth === 3 && character === '{' && key === 'lines') lineStart = i;
      isValue = false;
    } else if (character === '}' || character === ']') {
      if (depth === 3 && lineStart !== -1) {
        read.lines.push(raw.slice(lineStart, i + 1));
        lineStart = -1;
      }
      depth -= 1;
      if (depth === 0) break;
    }
  }
  return read;
}

/** Null for a line that isn't in one of the lesson's languages, is too long or is damaged. */
function checkLine(json: string, { known, learning }: Languages): Line | null {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return null;
  }
  const loose = z
    .object({ lang: z.string(), text: z.string(), translation: z.string().nullish() })
    .safeParse(value);
  if (!loose.success) return null;
  // Some models write `es-MX` for `es`.
  const lang = loose.data.lang.toLowerCase().split(/[-_]/)[0];
  if (lang !== known && lang !== learning) return null;
  const line = lineSchema.safeParse({
    lang,
    text: loose.data.text.trim(),
    translation: lang === known ? '' : (loose.data.translation ?? '').trim(),
  });
  return line.success ? line.data : null;
}

/** A model that never stops is cut off here. A whole answer is far shorter. */
const MAX_ANSWER = 20_000;

/**
 * Turns an answer that arrives in pieces into checked lines. Nothing comes out before the label is
 * known. When the label doesn't allow the model's own words, a prepared line comes out instead.
 */
export class AnswerReader {
  label: Label | null = null;
  mood: ReplyMood = 'warm';
  /** How many lines came out. */
  count = 0;
  /** True once a prepared line came out. Whatever goes wrong after that changes nothing. */
  settled = false;
  private raw = '';
  private seen = 0;

  constructor(private readonly languages: Languages) {}

  /** Takes the next piece and gives back the lines it finished. */
  push(piece: string): Line[] {
    this.raw += piece;
    const read = readSoFar(this.raw);
    if (this.label === null && read.label !== undefined) {
      const label = labelSchema.safeParse(read.label);
      if (!label.success) throw new HarnessError('bad_answer');
      this.label = label.data;
      if (!showsModelLines(this.label)) {
        this.mood = 'gentle';
        return this.prepared(this.label);
      }
    }
    if (this.raw.length > MAX_ANSWER) throw new HarnessError('bad_answer');
    if (this.label === null || !showsModelLines(this.label)) return [];
    if (read.mood !== undefined) this.mood = moodSchema.catch('warm').parse(read.mood);

    const lines = read.lines
      .slice(this.seen)
      .map((json) => checkLine(json, this.languages))
      .filter((line) => line !== null)
      .slice(0, MAX_LINES - this.count);
    this.seen = read.lines.length;
    this.count += lines.length;
    return lines;
  }

  /**
   * Call when the answer has ended, also when it broke off. Small models forget to say where to
   * find help, or name a number from another country. So the prepared line follows their words,
   * unless it was said a moment ago.
   */
  end({ helpGiven = false } = {}): Line[] {
    if (this.label !== 'crisis' || (helpGiven && this.count > 0)) return [];
    return this.prepared(this.label);
  }

  private prepared(label: PreparedLabel): Line[] {
    this.settled = true;
    this.count += 1;
    return [preparedLine(label, this.languages.known)];
  }
}
