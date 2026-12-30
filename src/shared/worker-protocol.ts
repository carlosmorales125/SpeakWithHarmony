import { z } from 'zod';
import { askInputSchema, outcomeSchema, saidSchema } from './conversation';

/** A key for a server the user set up. It must reach only the address it was entered for. */
export const localServerKeySchema = z.object({ address: z.url(), key: z.string().min(1) });
export type LocalServerKey = z.infer<typeof localServerKeySchema>;

/** The key, if it was entered for the server at `address`. */
export function keyFor(address: string, saved: LocalServerKey | null | undefined): string | null {
  if (!saved) return null;
  return URL.parse(saved.address)?.origin === URL.parse(address)?.origin ? saved.key : null;
}

/** Held in memory only. Never log these or send them to the renderer. */
export const secretsSchema = z.object({
  openRouterKey: z.string().nullable(),
  localServerKey: localServerKeySchema.nullable(),
});
export type Secrets = z.infer<typeof secretsSchema>;

/** What main can ask the worker. */
export const workerMethods = {
  ping: { input: z.void(), output: z.object({ pid: z.number() }) },
  'secrets:set': { input: secretsSchema, output: z.void() },
  /** Answers one message. Her lines come first, as `tutor:said`. Resolves when she is done. */
  'tutor:ask': { input: askInputSchema, output: outcomeSchema },
  'tutor:stop': { input: z.object({ askId: z.string() }), output: z.void() },
  shutdown: { input: z.void(), output: z.void() },
};

export const workerEvents = { ready: z.object({}), 'tutor:said': saidSchema };

export const workerStatusSchema = z.object({
  state: z.enum(['starting', 'running', 'restarting', 'stopped']),
  /** How many times the worker has been restarted since the app opened. */
  restarts: z.number(),
});
export type WorkerStatus = z.infer<typeof workerStatusSchema>;
