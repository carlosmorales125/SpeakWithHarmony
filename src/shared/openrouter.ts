import { z } from 'zod';

/** How well this computer can protect a saved key. `weak` happens on Linux without a keyring. */
export const protectionSchema = z.enum(['strong', 'weak', 'none']);
export type Protection = z.infer<typeof protectionSchema>;
