# Cloudflare

Status on 2026-12-30:

- **Live:** the email API (`harmony-email` at api.speakwithharmony.com), its database `harmony-signups`, and the Turnstile widget "SpeakWithHarmony Support". The site key is in the repository variable `SITE_TURNSTILE_SITE_KEY`, and the secret only in the Worker.
- **Made by accident:** a Worker called `speakwithharmony`, a copy of the email API without an address. Wrangler 4.177.0 no longer creates a Pages project with `wrangler pages project create`: it deploys the current folder as a Worker, and took api.speakwithharmony.com along until `harmony-email` was deployed again. Don't run `wrangler pages` commands in this repo. The copy can be deleted once Carlos agrees.
- **Not created yet:** a home for the website. Carlos chooses between Workers and Pages.
- **Decided by Carlos on 2026-12-30:** the site goes live when the first download is available. Publishing the 1.0 release starts the Site workflow, which refuses to deploy while the newest release has no downloads. Before that release: choose the site's home and adjust the workflow to it, merge to `main` (the workflow runs from there), and add the two Cloudflare secrets on GitHub.
- **At launch:** deploy `harmony-www`.

The domain speakwithharmony.com is registered on Cloudflare. The model is Alex's `worker/` folder, `site/` folder and Site workflow.

## What to create

| Piece | Name | Command |
| --- | --- | --- |
| Website | Pages project `speakwithharmony` | `npx wrangler pages project create speakwithharmony`, then `npx wrangler pages deploy` from the Site workflow |
| Email API | Worker `harmony-email` at `api.speakwithharmony.com` (`custom_domain = true`, which creates the DNS record) | `npx wrangler deploy` |
| Email list | D1 database `harmony-signups` | `npx wrangler d1 create harmony-signups`, then `npx wrangler d1 migrations apply harmony-signups --remote` |
| Bot check | Turnstile widget for speakwithharmony.com | `npx wrangler turnstile widget` (alpha), or the dashboard |
| www redirect | Worker `harmony-www` at `www.speakwithharmony.com` (`custom_domain = true`) | `npx wrangler deploy --config www/wrangler.toml` |
| Main domain | `speakwithharmony.com` on the Pages project | Not in Wrangler, see below |

Wrangler (checked in 4.177.0) has no command for DNS records or for attaching a domain to Pages. Use the Cloudflare API with a token limited to Pages: Edit and DNS: Edit for the speakwithharmony.com zone: attach the domain to the project, then add the CNAME to the project's `pages.dev` address. Without a token, Carlos attaches the domain in the Pages dashboard, which adds the record by itself.

## Email API

- `POST /signup` with `{ email, consent_version, source: "app" | "site", locale, turnstile? }` saves one row and returns `{ token }`. Site sign-ups must pass Turnstile.
- `POST /delete` with `{ token }` deletes only the sign-up that token came from.
- Store the token only as its SHA-256. Never store the IP address.
- Limit each IP address to 10 requests a minute. Use a rate limit `namespace_id` other than Alex's `1001`.
- Allow browser calls only from `https://speakwithharmony.com`.

People can share an email in the app under About, or on the Support Harmony page. The consent box starts unticked and its wording is versioned. Skipping sends nothing, and the app works fully without an email or when the API is down.

No emails are sent yet. Before the first: an email service, a postal address, an unsubscribe link, and a confirmation email.

## Rules

- Only Harmony's resources. Never change `gethiredwithalex`, `alex-email`, `alex-www`, `alex-signups` or the gethiredwithalex.com zone.
- Ask Carlos before deleting anything, replacing an existing DNS record, exporting the email list or turning on a paid service.
- No secrets in the repo. Turnstile's secret: `npx wrangler secret put TURNSTILE_SECRET`. The Site workflow reads `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from GitHub secrets, and the public `SITE_TURNSTILE_SITE_KEY` from a variable.
- Set `send_metrics = false` in every `wrangler.toml`.
