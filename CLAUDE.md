# SpeakWithHarmony

A free desktop language tutor by Quanhex LLC. The app and repo are SpeakWithHarmony; the tutor is Harmony, "she". She never claims to be human. The reference for almost everything is Alex: https://github.com/carlosmorales125/GetHiredWithAlex

Start with `docs/plan.md`: what to build, in which order, and what is already decided. Build one milestone at a time, and stop when its "Done when" is met so Carlos can try it.

Also read: `docs/conversation.md` (milestone 2, being built), `docs/voice.md` (milestone 3: speaking and listening), `docs/face.md` (her look and how it moves), `docs/teaching.md` (methods and how she adapts), `docs/languages.md` (the 31 languages), `docs/guardrails.md` (language learning only, no sexual topics or drugs, no support for violence or crime, neutral on religion and politics), `docs/cloudflare.md` (website, DNS and email API).

## Cloudflare

You have access to Carlos's Cloudflare account through Wrangler, and you set up the DNS, Pages, Workers, D1 and Turnstile that Harmony needs. Check with `npx wrangler whoami` first; if it isn't signed in, ask Carlos to run `npx wrangler login`. Follow the rules in `docs/cloudflare.md`, above all: never touch Alex's resources.

## Code

- Electron, React, Tailwind and TypeScript, laid out like Alex. Copy a piece from Alex when it's needed, with its tests, and leave job-application code behind.
- Before pushing: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:e2e`. The CI workflow runs the same on macOS, Windows and Linux; start it by hand.
- No text in components: it comes from `src/renderer/src/locales/`. Use logical classes (`ms-2`, not `ml-2`), since Arabic reads right to left.
- Never loosen the content security policy in `src/main/security.ts` to make something work.
- Built so far: milestone 1, the window with her moving face, and steps 1 to 5 of milestone 2: a typed lesson with Harmony in any two of the 31 languages, answered by OpenRouter, Ollama, LM Studio or another server, saved encrypted, with guardrails. Milestone 3: she speaks and listens, on the learner's computer. Milestone 4: she plans activities, brings words back and shows progress. Milestone 5: a guide for the first start. Milestone 6: updates, legal texts, installers, 31 interface languages, the email API and the website. Version 1.0.0 is out, and speakwithharmony.com is live. Real lessons through OpenRouter and LM Studio still need a try.
- After changing an English text in `locales/en.json` or `site/src/i18n/en.json`, update the 30 translations, check them with `node scripts/check-locales.mjs`, and run `node scripts/hash-locales.mjs`.
- Blog posts: `site/src/content/blog/en/<slug>.md`, with a translation under the same name in another language's folder. Say only what the app does, link every outside fact, and publish by running the Site workflow. The changelog shows the notes of each GitHub release, so write those in plain English before publishing one.
- For the website: `pnpm site:dev`, and `pnpm site:check` before pushing changes to it.
- After changing `src/main/db/schema.ts`, run `pnpm db:generate`. Never edit a migration that has shipped.
