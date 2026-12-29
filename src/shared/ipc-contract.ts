import { z } from 'zod';
import { settingsPatchSchema, settingsSchema } from './settings';
import { workerStatusSchema } from './worker-protocol';

export const appStatusSchema = z.object({
  /** `locked`: the system's key storage can't be read now. `error`: the file can't be opened. */
  storage: z.enum(['ok', 'locked', 'error']),
  /** False where the system can't protect a key, such as Linux without a keyring. */
  encrypted: z.boolean(),
  worker: workerStatusSchema,
});
export type AppStatus = z.infer<typeof appStatusSchema>;

/** Everything the window can ask main. Both directions are checked. */
export const ipcContract = {
  'app:status': { input: z.void(), output: appStatusSchema },
  'settings:get': { input: z.void(), output: settingsSchema },
  'settings:set': { input: settingsPatchSchema, output: settingsSchema },
};
export type IpcChannel = keyof typeof ipcContract;
export type IpcInput<C extends IpcChannel> = z.infer<(typeof ipcContract)[C]['input']>;
export type IpcOutput<C extends IpcChannel> = z.infer<(typeof ipcContract)[C]['output']>;
