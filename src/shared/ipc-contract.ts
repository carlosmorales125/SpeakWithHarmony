import { z } from 'zod';
import { lessonSchema, messageSchema, turnSchema } from './conversation';
import { LOCAL_SERVER_KINDS } from './local-server';
import { modelOverviewSchema } from './models';
import {
  connectInputSchema,
  openRouterResultSchema,
  openRouterStatusSchema,
  saveKeyInputSchema,
} from './openrouter';
import { settingsSchema, windowPatchSchema } from './settings';
import { activitySchema, progressSchema } from './teaching';
import {
  framesSchema,
  listenResultSchema,
  soundSchema,
  speakInputSchema,
  VOICE_PARTS,
  voiceEvents,
  voiceStatusSchema,
} from './voice';
import { emailRemoveResultSchema, emailShareResultSchema, emailShareSchema } from './email';
import { RELEASES_PAGE, updateStatusSchema } from './updates';
import { workerStatusSchema } from './worker-protocol';

export const appStatusSchema = z.object({
  /** `locked`: the system's key storage can't be read now. `error`: the file can't be opened. */
  storage: z.enum(['ok', 'locked', 'error']),
  /** False where the system can't protect a key, such as Linux without a keyring. */
  encrypted: z.boolean(),
  worker: workerStatusSchema,
  /** The computer's own language, to suggest it first. Null when Harmony can't teach in it. */
  systemLanguage: settingsSchema.shape.known_language,
});
export type AppStatus = z.infer<typeof appStatusSchema>;

/** The only pages the window can open in the browser. */
export const EXTERNAL_LINKS = {
  openRouterKeys: 'https://openrouter.ai/settings/keys',
  openRouterPrivacy: 'https://openrouter.ai/settings/privacy',
  ollama: 'https://ollama.com/download',
  lmStudio: 'https://lmstudio.ai/download',
  releases: RELEASES_PAGE,
  sourceCode: 'https://github.com/carlosmorales125/SpeakWithHarmony',
} as const;
export type ExternalLink = keyof typeof EXTERNAL_LINKS;

/** Everything the window can ask main. Both directions are checked. */
export const ipcContract = {
  'app:status': { input: z.void(), output: appStatusSchema },
  'settings:get': { input: z.void(), output: settingsSchema },
  'settings:set': { input: windowPatchSchema, output: settingsSchema },
  'app:openLink': {
    input: z.enum(Object.keys(EXTERNAL_LINKS) as [ExternalLink, ...ExternalLink[]]),
    output: z.void(),
  },
  /** Opens a link of the agreement or the privacy policy. Any other address is refused. */
  'app:openLegalLink': { input: z.string().max(500), output: z.void() },
  /** Deletes lessons, words, settings, keys and speech models, and starts again. */
  'app:deleteEverything': { input: z.void(), output: z.void() },
  'email:share': { input: emailShareSchema, output: emailShareResultSchema },
  'email:remove': { input: z.void(), output: emailRemoveResultSchema },
  'updates:status': { input: z.void(), output: updateStatusSchema },
  'updates:check': { input: z.void(), output: z.void() },
  /** Restarts into the downloaded version. */
  'updates:install': { input: z.void(), output: z.void() },
  'openrouter:status': { input: z.void(), output: openRouterStatusSchema },
  /** Resolves when the user has finished in the browser, which can take minutes. */
  'openrouter:connect': { input: connectInputSchema, output: openRouterResultSchema },
  'openrouter:cancelConnect': { input: z.void(), output: z.void() },
  'openrouter:saveKey': { input: saveKeyInputSchema, output: openRouterResultSchema },
  /** Reads the account again, for the free replies left today. */
  'openrouter:check': { input: z.void(), output: openRouterResultSchema },
  'openrouter:removeKey': { input: z.void(), output: openRouterStatusSchema },
  'models:overview': { input: z.void(), output: modelOverviewSchema },
  /** Looks for model servers on their usual addresses on this computer. */
  'models:detectLocal': {
    input: z.void(),
    output: z.array(z.object({ kind: z.enum(['ollama', 'lmstudio']), address: z.string() })),
  },
  'models:setLocalServer': {
    /** Leave `key` out to keep the current one. */
    input: z.strictObject({
      kind: z.enum(LOCAL_SERVER_KINDS),
      address: z.string().max(500),
      key: z.string().max(500).optional(),
    }),
    output: z.enum(['ok', 'invalid', 'needs_https']),
  },
  /** The last lesson in the chosen languages. Null until both are chosen. */
  'conversation:open': { input: z.void(), output: lessonSchema.nullable() },
  'conversation:new': { input: z.void(), output: lessonSchema.nullable() },
  /** Returns once the message is saved. The turn itself comes as `conversation:turn` events. */
  'conversation:send': {
    input: z.strictObject({ text: messageSchema, spoken: z.boolean() }),
    output: turnSchema,
  },
  'conversation:retry': { input: z.void(), output: turnSchema },
  'conversation:stop': { input: z.void(), output: z.void() },
  /** What the lesson is doing now. */
  'teaching:activity': { input: z.void(), output: activitySchema.nullable() },
  /** The learner wants to do something else. */
  'teaching:change': { input: z.void(), output: activitySchema.nullable() },
  'teaching:progress': { input: z.void(), output: progressSchema.nullable() },
  'teaching:forgetItem': { input: z.number().int(), output: progressSchema.nullable() },
  'teaching:forgetAll': { input: z.void(), output: progressSchema.nullable() },
  'voice:status': { input: z.void(), output: voiceStatusSchema },
  /** Returns at once. Progress comes as `voice:status` events. */
  'voice:download': { input: z.enum(VOICE_PARTS), output: z.void() },
  'voice:stopDownload': { input: z.enum(VOICE_PARTS), output: z.void() },
  'voice:remove': { input: z.enum(VOICE_PARTS), output: z.void() },
  /** Null when she is muted or can't speak. */
  'voice:speak': { input: speakInputSchema.pick({ text: true, lang: true }), output: soundSchema },
  'voice:hello': { input: speakInputSchema.shape.speaker, output: soundSchema },
  'voice:listen': { input: z.void(), output: listenResultSchema },
  'voice:stopListening': { input: z.void(), output: z.void() },
  /** The microphone's sound, only while she listens. False when she isn't. */
  'voice:frames': { input: framesSchema, output: z.boolean() },
};

/** What main tells the window. */
export const ipcEvents = {
  /** A turn as it is now. Sent when it starts, for every line, and when she is done. */
  'conversation:turn': turnSchema,
  /** The next activity began. */
  'teaching:activity': activitySchema.nullable(),
  'updates:status': updateStatusSchema,
  'voice:status': voiceStatusSchema,
  ...voiceEvents,
};
export type IpcEvent = keyof typeof ipcEvents;
export type IpcPayload<E extends IpcEvent> = z.infer<(typeof ipcEvents)[E]>;
export type IpcChannel = keyof typeof ipcContract;
export type IpcInput<C extends IpcChannel> = z.infer<(typeof ipcContract)[C]['input']>;
export type IpcOutput<C extends IpcChannel> = z.infer<(typeof ipcContract)[C]['output']>;
