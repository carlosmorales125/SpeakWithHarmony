import { contextBridge, ipcRenderer } from 'electron';
// Types only: a sandboxed preload should stay small, and main checks everything anyway.
import type { IpcChannel, IpcInput, IpcOutput } from '@shared/ipc-contract';

type Reply<T> = { ok: true; data: T } | { ok: false; code: string };

async function invoke<C extends IpcChannel>(
  channel: C,
  input?: IpcInput<C>,
): Promise<IpcOutput<C>> {
  const reply = (await ipcRenderer.invoke(channel, input)) as Reply<IpcOutput<C>>;
  if (!reply.ok) throw new Error(reply.code);
  return reply.data;
}

/** Everything the interface can do outside its own page. Rejections carry an error code. */
const api = {
  app: { status: () => invoke('app:status') },
  settings: {
    get: () => invoke('settings:get'),
    set: (patch: IpcInput<'settings:set'>) => invoke('settings:set', patch),
  },
};
export type HarmonyApi = typeof api;

contextBridge.exposeInMainWorld('api', api);
