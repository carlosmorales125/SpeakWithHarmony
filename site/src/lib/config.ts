import { EMAIL_API } from '@shared/email';

/**
 * Public by design. Without it (local builds) the email form says that sharing isn't open yet.
 * It comes from the repository variable SITE_TURNSTILE_SITE_KEY.
 */
export const TURNSTILE_SITE_KEY = process.env.SITE_TURNSTILE_SITE_KEY || '';
/** The email API. Tests point the site at a stand-in. */
export const API = process.env.SITE_EMAIL_API || EMAIL_API;
export const CONTACT = 'carlos@quanhex.com';
export const TIPS = [
  { amount: 3, url: 'https://buy.stripe.com/aFa00i4dc35v1dQ9ma7wA05' },
  { amount: 5, url: 'https://buy.stripe.com/fZueVc6lk9tT09M8i67wA06' },
  { amount: 10, url: 'https://buy.stripe.com/5kQ00i9xwdK93lY41Q7wA07' },
  { amount: null, url: 'https://buy.stripe.com/dRm00ibFE35v6ya2XM7wA04' },
];
