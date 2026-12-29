import { z } from 'zod';
import { TAUGHT_LANGUAGES } from './languages';

/** Everything saved in the settings table. Unknown or damaged rows fall back to the defaults. */
export const settingsSchema = z.strictObject({
  /** The language Harmony explains and translates in. Null until the person picks one. */
  known_language: z.enum(TAUGHT_LANGUAGES).nullable(),
  /** The language being learned. Null until the person picks one. */
  learning_language: z.enum(TAUGHT_LANGUAGES).nullable(),
});
export type Settings = z.infer<typeof settingsSchema>;
export type SettingKey = keyof Settings;

/** A setting may be left out, but never sent as `undefined`: that can't be saved. */
export const settingsPatchSchema = z.strictObject({
  known_language: settingsSchema.shape.known_language.exactOptional(),
  learning_language: settingsSchema.shape.learning_language.exactOptional(),
});

export const DEFAULT_SETTINGS: Settings = { known_language: null, learning_language: null };
