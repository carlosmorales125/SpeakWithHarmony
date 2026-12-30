import { z } from 'zod';

/** The email sign-up Worker (`worker/`). Nothing else gets an address. */
export const EMAIL_API = 'https://api.speakwithharmony.com';

/**
 * Raised whenever the consent text changes in meaning. Quanhex may email only people whose
 * consent version includes the "We may occasionally email you" sentence (all, from version 1).
 * The text is `support.consent` on the site and `email.consent` in the app.
 */
export const EMAIL_CONSENT_VERSION = '1';

export const emailAddressSchema = z
  .string()
  .trim()
  .max(254)
  .regex(/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/u);

/** What the window sends. Main checks the address itself, to say what is wrong with it. */
export const emailShareSchema = z.strictObject({ email: z.string().max(500) });

export const emailShareResultSchema = z.enum([
  'shared',
  'invalid',
  'offline',
  'rate_limited',
  'failed',
]);
export type EmailShareResult = z.infer<typeof emailShareResultSchema>;

/** `no_token`: this computer can't prove the address is its own any more; the user writes instead. */
export const emailRemoveResultSchema = z.enum(['removed', 'offline', 'failed', 'no_token']);
export type EmailRemoveResult = z.infer<typeof emailRemoveResultSchema>;
