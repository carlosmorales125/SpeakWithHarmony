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
    openLegalLink: (url: string) => invoke('app:openLegalLink', url),
    deleteEverything: () => invoke('app:deleteEverything'),
  },
  email: {
    share: (email: string) => invoke('email:share', { email }),
    remove: () => invoke('email:remove'),
  },
  updates: {
    status: () => invoke('updates:status'),
    check: () => invoke('updates:check'),
    install: () => invoke('updates:install'),
    onStatus: (listener: (status: IpcPayload<'updates:status'>) => void) =>
      listen('updates:status', listener),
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
    send: (message: IpcInput<'conversation:send'>) => invoke('conversation:send', message),
    retry: () => invoke('conversation:retry'),
    stop: () => invoke('conversation:stop'),
    onTurn: (listener: (turn: IpcPayload<'conversation:turn'>) => void) =>
      listen('conversation:turn', listener),
  },
  teaching: {
    activity: () => invoke('teaching:activity'),
    change: () => invoke('teaching:change'),
    progress: () => invoke('teaching:progress'),
    forgetItem: (id: number) => invoke('teaching:forgetItem', id),
    forgetAll: () => invoke('teaching:forgetAll'),
    onActivity: (listener: (activity: IpcPayload<'teaching:activity'>) => void) =>
      listen('teaching:activity', listener),
  },
  voice: {
    status: () => invoke('voice:status'),
    download: (part: IpcInput<'voice:download'>) => invoke('voice:download', part),
    stopDownload: (part: IpcInput<'voice:stopDownload'>) => invoke('voice:stopDownload', part),
    remove: (part: IpcInput<'voice:remove'>) => invoke('voice:remove', part),
    speak: (line: IpcInput<'voice:speak'>) => invoke('voice:speak', line),
    hello: (speaker: number) => invoke('voice:hello', speaker),
    listen: () => invoke('voice:listen'),
    stopListening: () => invoke('voice:stopListening'),
    frames: (samples: Float32Array<ArrayBuffer>) => invoke('voice:frames', samples),
    onStatus: (listener: (status: IpcPayload<'voice:status'>) => void) =>
      listen('voice:status', listener),
    onActivity: (listener: (activity: IpcPayload<'voice:activity'>) => void) =>
      listen('voice:activity', listener),
    onHeard: (listener: (heard: IpcPayload<'voice:heard'>) => void) =>
      listen('voice:heard', listener),
  },
};
export type HarmonyApi = typeof api;

contextBridge.exposeInMainWorld('api', api);
