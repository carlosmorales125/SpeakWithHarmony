# SpeakWithHarmony

A free desktop language tutor by Quanhex LLC. The app and repo are SpeakWithHarmony; the tutor is Harmony, "she". She never claims to be human. The reference for almost everything is Alex: https://github.com/carlosmorales125/GetHiredWithAlex

Read before working: `docs/teaching.md` (methods and how she adapts), `docs/languages.md` (the 31 languages), `docs/guardrails.md` (language learning only, no sexual topics or drugs, no support for violence or crime, neutral on religion and politics), `docs/cloudflare.md` (website, DNS and email API).

## Cloudflare

You have access to Carlos's Cloudflare account through Wrangler, and you set up the DNS, Pages, Workers, D1 and Turnstile that Harmony needs. Check with `npx wrangler whoami` first; if it isn't signed in, ask Carlos to run `npx wrangler login`. Follow the rules in `docs/cloudflare.md`, above all: never touch Alex's resources.
