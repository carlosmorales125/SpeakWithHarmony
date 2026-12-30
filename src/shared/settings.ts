import { z } from 'zod';
import { TAUGHT_LANGUAGES } from './languages';
import { DEFAULT_ADDRESSES, localServerSchema } from './local-server';
import { modelRefSchema } from './models';
import { preferencesSchema } from './plan';
import { SPEAKERS } from './voice';

/** Everything saved in the settings table. Unknown or damaged rows fall back to the defaults. */
export const settingsSchema = z.strictObject({
  /** The language Harmony explains and translates in. Null until the person picks one. */
  known_language: z.enum(TAUGHT_LANGUAGES).nullable(),
  /** The language being learned. Null until the person picks one. */
  learning_language: z.enum(TAUGHT_LANGUAGES).nullable(),
  /** The model the person picked. Null lets Harmony pick one. */
  model: modelRefSchema.nullable(),
  use_local: z.boolean(),
  local_server: localServerSchema,
  /** Whether Harmony speaks aloud, once her voice is here. */
  voice_on: z.boolean(),
  /** Which of her five voices. */
  speaker: z
    .number()
    .int()
    .min(0)
    .max(SPEAKERS.length - 1),
  speak_slowly: z.boolean(),
  /** Teaching methods the learner wants more or less of. */
  method_preferences: preferencesSchema,
  /** The browser's id of the microphone. Empty for the one the system uses. */
  microphone: z.string().max(200),
  /** The first-time guide was finished or skipped. */
  setup_done: z.boolean(),
  /** Which versions of the agreement and the privacy policy the learner accepted. */
  legal_accepted: z.strictObject({ terms: z.string(), privacy: z.string() }).nullable(),
  /** Look for new versions at the start and once a day. */
  update_check: z.boolean(),
  /** An email address was shared from this computer. The address itself isn't kept. */
  email_shared: z.boolean(),
});
export type Settings = z.infer<typeof settingsSchema>;
export type SettingKey = keyof Settings;

/** A setting may be left out, but never sent as `undefined`: that can't be saved. */
export const settingsPatchSchema = z.strictObject({
  known_language: settingsSchema.shape.known_language.exactOptional(),
  learning_language: settingsSchema.shape.learning_language.exactOptional(),
  model: settingsSchema.shape.model.exactOptional(),
  use_local: settingsSchema.shape.use_local.exactOptional(),
  local_server: settingsSchema.shape.local_server.exactOptional(),
  voice_on: settingsSchema.shape.voice_on.exactOptional(),
  speaker: settingsSchema.shape.speaker.exactOptional(),
  speak_slowly: settingsSchema.shape.speak_slowly.exactOptional(),
  method_preferences: settingsSchema.shape.method_preferences.exactOptional(),
  microphone: settingsSchema.shape.microphone.exactOptional(),
  setup_done: settingsSchema.shape.setup_done.exactOptional(),
  legal_accepted: settingsSchema.shape.legal_accepted.exactOptional(),
  update_check: settingsSchema.shape.update_check.exactOptional(),
  email_shared: settingsSchema.shape.email_shared.exactOptional(),
});

/** What the window may change itself. The server's address goes through `models:setLocalServer`. */
export const windowPatchSchema = settingsPatchSchema.omit({ local_server: true });

export const DEFAULT_SETTINGS: Settings = {
  known_language: null,
  learning_language: null,
  model: null,
  use_local: false,
  local_server: { kind: 'ollama', address: DEFAULT_ADDRESSES.ollama },
  voice_on: true,
  speaker: 0,
  speak_slowly: false,
  method_preferences: {},
  microphone: '',
  setup_done: false,
  legal_accepted: null,
  update_check: true,
  email_shared: false,
};
