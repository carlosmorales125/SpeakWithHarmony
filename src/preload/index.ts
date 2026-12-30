import { contextBridge, ipcRenderer } from 'electron';
// Types only: a sandboxed preload should stay small, and main checks everything anyway.
import type {
  ExternalLink,
  IpcChannel,
  IpcEvent,
  IpcInput,
  IpcOutput,
  IpcPayload,
} from '@shared/ipc-contract';

type Reply<T> = { ok: true; data: T } | { ok: false; code: string };

async function invoke<C extends IpcChannel>(
  channel: C,
  input?: IpcInput<C>,
): Promise<IpcOutput<C>> {
  const reply = (await ipcRenderer.invoke(channel, input)) as Reply<IpcOutput<C>>;
  if (!reply.ok) throw new Error(reply.code);
  return reply.data;
}

/** Returns a function that stops listening. */
function listen<E extends IpcEvent>(event: E, listener: (payload: IpcPayload<E>) => void) {
  const receive = (_event: unknown, payload: IpcPayload<E>) => listener(payload);
  ipcRenderer.on(event, receive);
  return () => void ipcRenderer.off(event, receive);
}

/** Everything the interface can do outside its own page. Rejections carry an error code. */
const api = {
  app: {
    status: () => invoke('app:status'),
    openLink: (link: ExternalLink) => invoke('app:openLink', link),
  },
  settings: {
    get: () => invoke('settings:get'),
    set: (patch: IpcInput<'settings:set'>) => invoke('settings:set', patch),
  },
  openRouter: {
    status: () => invoke('openrouter:status'),
    connect: (input: IpcInput<'openrouter:connect'>) => invoke('openrouter:connect', input),
    cancelConnect: () => invoke('openrouter:cancelConnect'),
    saveKey: (input: IpcInput<'openrouter:saveKey'>) => invoke('openrouter:saveKey', input),
    check: () => invoke('openrouter:check'),
    removeKey: () => invoke('openrouter:removeKey'),
  },
  models: {
    overview: () => invoke('models:overview'),
    detectLocal: () => invoke('models:detectLocal'),
    setLocalServer: (input: IpcInput<'models:setLocalServer'>) =>
      invoke('models:setLocalServer', input),
  },
  conversation: {
    open: () => invoke('conversation:open'),
    startNew: () => invoke('conversation:new'),
    send: (text: string) => invoke('conversation:send', text),
    retry: () => invoke('conversation:retry'),
    stop: () => invoke('conversation:stop'),
    onTurn: (listener: (turn: IpcPayload<'conversation:turn'>) => void) =>
      listen('conversation:turn', listener),
  },
};
export type HarmonyApi = typeof api;

contextBridge.exposeInMainWorld('api', api);
