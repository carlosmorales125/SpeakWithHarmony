import { z } from 'zod';
import { goalSchema, LEVELS, METHODS, type Goal, type Level, type Method } from '@shared/teaching';
import conversation from './methods/conversation.md?raw';
import explanation from './methods/explanation.md?raw';
import recall from './methods/recall.md?raw';
import retelling from './methods/retelling.md?raw';
import shadowing from './methods/shadowing.md?raw';
import stories from './methods/stories.md?raw';
import tasks from './methods/tasks.md?raw';
import writing from './methods/writing.md?raw';

export interface MethodFile {
  id: Method;
  goal: Goal;
  /** The lowest and highest level it suits. */
  levels: [Level, Level];
  /** How many of the learner's turns it lasts. */
  turns: number;
  /** How well research supports it, compared with others for the same goal. See docs/teaching.md. */
  evidence: number;
  /** `talking`: the learner uses the microphone. `items`: something is due to be recalled. */
  needs: 'talking' | 'items' | null;
  success: string;
  instructions: string;
}

const headSchema = z.strictObject({
  goal: goalSchema,
  levels: z.templateLiteral([z.enum(LEVELS), '-', z.enum(LEVELS)]),
  turns: z.coerce.number().int().min(3).max(12),
  evidence: z.coerce.number().min(0).max(1),
  needs: z.enum(['talking', 'items']).optional(),
  success: z.string().min(1),
});

function readMethod(id: Method, file: string): MethodFile {
  const [head = '', body = ''] = file.replaceAll('\r\n', '\n').split('\n---\n');
  const fields = head.split('\n').map((line) => {
    const at = line.indexOf(':');
    return [line.slice(0, at), line.slice(at + 1).trim()];
  });
  const { levels, needs = null, ...rest } = headSchema.parse(Object.fromEntries(fields));
  return {
    id,
    ...rest,
    needs,
    levels: levels.split('-') as [Level, Level],
    instructions: body.trim(),
  };
}

const FILES: Record<Method, string> = {
  ...{ conversation, tasks, shadowing, retelling },
  ...{ stories, writing, recall, explanation },
};
export const methods: Record<Method, MethodFile> = Object.fromEntries(
  METHODS.map((id) => [id, readMethod(id, FILES[id])]),
) as Record<Method, MethodFile>;
