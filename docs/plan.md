# Harmony desktop app plan

The build plan. Status, 2026-12-30: milestones 1 to 5 are built. Real lessons through OpenRouter and LM Studio still need a try, and so does her voice on real speakers with a real microphone.

Harmony becomes a free, open-source desktop app for Windows, macOS and Linux, in her own repository. She is built on Alex's foundation, with the face and conversation from her first version. People bring their own AI: OpenRouter, Ollama or LM Studio. Most of the foundation already exists in Alex 2.10.0; the main new work is a live tutor conversation, a feminine voice and lips driven by real sound.

## What moves over

Harmony gets a clean repository. Pieces of Alex are copied in one layer at a time, each with its tests, so no job-application code comes along by accident.

| Piece | Source | What happens to it |
| --- | --- | --- |
| Desktop shell: Electron, React, Tailwind, windows, tray, updates | Alex | Copied and renamed |
| Agent harness: LangGraph and LangChain in a separate worker process, saved in SQLite | Alex | Copied; the job graphs are replaced by tutor graphs |
| AI connections: OpenRouter sign-in, Ollama, LM Studio, other OpenAI-compatible servers, model picker, prices | Alex | Copied; one task, "conversation", replaces resume, letter and apply |
| Hearing: microphone, speech detection, Whisper and Moonshine | Alex | Copied and adjusted for learners |
| Encrypted database, key storage, privacy rules, accessibility rules | Alex | Copied; new tables for lessons, words and progress |
| Installers, release workflow, translation tools | Alex | Copied and renamed |
| Marketing site: Astro, Cloudflare Pages | Alex | Structure copied; new words, colors and pictures |
| Face: painted layers, lips, eyes, expressions | Harmony v1 | Moves as is; the art becomes image files |
| Conversation screen, greetings in 20 languages, tutor instructions | Harmony v1 | Rebuilt in React; the instructions become versioned prompt files |
| Claude's replies, voice and dictation on claude.ai | Harmony v1 | Replaced by the person's own AI and by speech on their computer |

**Stays behind:** resumes, cover letters, job pages, form filling, the browser agent and the country packs. Alex's 112 blog posts per language stay behind too.

**Two of Alex's rules flip.** Alex is genderless by rule, in words and in voice. Harmony is "she", with a feminine voice. She still never claims to be human.

## How a conversation works

1. The person talks or types. Speech becomes text on their computer.
2. A LangGraph **tutor graph** gathers the language, the person's level, recent turns, and words due for review.
3. The chosen model answers with a mood and one to four short lines, each marked with its language and a translation.
4. Code checks each line as it arrives and sends it to the voice.
5. Harmony speaks while her lips follow the sound, and the text shows beside her.
6. The turn is saved, so a lesson can continue after a restart. If the person starts talking, she stops and listens.

A second graph runs when a lesson ends. It records new words, repeated mistakes and what to practise next time.

The teaching methods, and how Harmony finds the ones that suit each learner, are in [teaching.md](teaching.md). That design comes before the harness is built.

**New work in the harness:** Alex waits for a model's whole answer. Harmony must start speaking after the first sentence, so the model layer gains a line-by-line mode.

**One request per turn is a design rule.** OpenRouter's free models allow [50 requests a day](https://openrouter.ai/docs/api/reference/limits.md), or 1,000 once someone has bought about 10 credits. At one request per turn, a free account gets up to 50 replies a day. Ollama and LM Studio have no daily limit.

## Guardrails: language learning only

Harmony only helps people learn a language. The rules, the reply labels and how the harness enforces them are in [guardrails.md](guardrails.md).

## Voice and languages

**Chosen voice: Supertonic 3, voice 1**, running on the person's computer. One voice can speak all 31 of its languages, so Harmony sounds like the same person in Spanish and in Japanese. Alex's current voices are a different speaker in each language.

It ran in a test with the exact speech engine version Alex uses (sherpa-onnx 1.13.8):

- It made about 3 seconds of speech in about 1 second, on a 4-core machine with no graphics card.
- The download is 129 MB and holds 10 voices.
- Carlos chose voice 1 from three recordings. Its pronunciation still needs checking by speakers of each language.

**Languages:** Harmony teaches all 31 languages Supertonic 3 speaks, and the marketing site covers the same 31. Mandarin and Swahili, which were in the first version, are out for now because this voice doesn't speak them.

**Voice choice:** Settings offers Harmony's five feminine voices, with voice 1 as the default. A play button beside each one says hello in the language being learned. All five are in the same 129 MB download, so the choice adds no extra download.

**Lips improve.** The first version guesses timing from the text. In the app, Harmony has the sound itself, so loudness opens her mouth and the text picks its shape.

**Hearing learners is the hardest part.** Alex measured its on-device listening on short commands: about 30% of words wrong in Spanish and French, and 27% in German. Learners have accents and mix two languages. The app therefore shows what Harmony heard, lets the person fix it, always allows typing, and offers OpenRouter listening as a choice. She won't grade pronunciation in version 1.

## Repository and build order

The repository is named `SpeakWithHarmony`. It is public, under the same AGPL-3.0 license as Alex. It keeps Alex's layout: `src/main`, `src/worker`, `src/renderer`, `src/shared`, `site`, `legal`, `tests`.

| Milestone | Result | Done when |
| --- | --- | --- |
| 1. Foundation | Harmony's repo, app window and her animated face | The app opens on all three systems with her face moving, and checks pass |
| 2. Conversation | Typed chat through OpenRouter, Ollama or LM Studio | The same lesson works with each one, and continues after a restart |
| 3. Voice | She speaks, her lips follow, she listens, and she can be interrupted | A full spoken lesson works offline with a local model |
| 4. Teaching | Teaching methods, a planner that finds what works for each learner, and progress in speaking, reading and writing | Next day's lesson uses what was learned the day before |
| 5. First-time setup | Choose the language you speak and the one to learn (built in milestone 2), connect an AI, test the microphone | A new person reaches their first conversation without help |
| 6. Launch | Installers, website, legal texts, interface translations | Version 1.0 can be downloaded from Harmony's site |

The design for milestone 2 is in [conversation.md](conversation.md), for milestone 3 in [voice.md](voice.md), and for milestone 4 in [teaching.md](teaching.md). Milestone 5 is described in [conversation.md](conversation.md#first-open-two-questions-and-a-guide).

### Milestone 6, so far

- **Built:** update checks on GitHub Releases, the agreement and privacy policy (in `legal/`, accepted before anything goes online), the license list, "Delete everything", installers that sign themselves once the secrets exist, and a release workflow that a `v*` tag starts. It makes a draft: publishing is done by hand.
- **No tray icon.** Alex has one because its job queue works in the background. Harmony does nothing while her window is closed.
- **Interface in 31 languages.** It follows the language the learner speaks, and the computer's language before that. `tests/unit/locales.test.ts` checks that every translation is complete and made from the current English. After changing an English text, update all 30 others and run `node scripts/hash-locales.mjs`. AI wrote the translations: a native speaker of each language must read them, above all the agreement's checkbox, the email consent, and the Windows and macOS button names on the download page.
- **Website** (`site/`): home, download, blog, changelog, support, agreement and privacy, in 31 languages. Blog posts and release notes are in English unless translated. `pnpm site:dev` shows it and `pnpm site:check` tests it. It went online with version 1.0.0, see [cloudflare.md](cloudflare.md). No accessibility page so far.
- **Email API:** live, see [cloudflare.md](cloudflare.md).
- **Version 1.0.0 is out** since 2026-12-30, and the website with it. Still to do: the checks by people listed under Risks.
- **Voice license settled in the texts:** Supertonic's OpenRAIL-M asks for its use rules to be part of our agreement and for a copy of the license. Both are in. A test compares the rules word for word.

### What milestone 1 left

- The window, her moving face and a silent greeting (`src/`), unit tests, tests of the real window, and a CI workflow started by hand.
- The first version's page is in `prototype/` and the code that paints her is in `art/`. See [face.md](face.md).
- Tests passed on Windows and Linux. The first macOS run was still waiting for a machine on 2026-12-29.
- Not copied from Alex yet: the tray and updates. The worker process and database came with milestone 2. `legal` and `site` came with milestone 6.

## Marketing site

Harmony's site follows the order of [Alex's home page](https://gethiredwithalex.com/), with her own words and look.

| Alex's section | Harmony's version (draft) |
| --- | --- |
| "A free AI helper for every job you apply to." | "A free language tutor you can talk to, face to face." |
| Example fit check | Harmony's face in motion, with a short exchange and its translation |
| How Alex helps | Real conversation, gentle corrections, words that come back for review |
| Free to use, and the AI can be free too | The same promise: no price, no subscription, no ads |
| From job posting to application, in five steps | Pick a language, connect an AI, say hello, talk, review |
| It won't make things up | Honest limits: AI tutors make mistakes, and small models make more |
| In 18 languages | In 31 languages: the ones she teaches and the ones her site speaks |
| Your data stays yours | Lessons stay on the computer, and audio is never saved |
| Free, and supported by people who use it | The same tip jar |

Download, FAQ, privacy, accessibility, changelog, support and blog pages carry over as templates. Every claim on the site must match what the app does, as in Alex's rules.

### Support Harmony page

Like Alex's support page, it offers four optional tips through Stripe:

| Tip | Stripe link |
| --- | --- |
| $3 | <https://buy.stripe.com/aFa00i4dc35v1dQ9ma7wA05> |
| $5 | <https://buy.stripe.com/fZueVc6lk9tT09M8i67wA06> |
| $10 | <https://buy.stripe.com/5kQ00i9xwdK93lY41Q7wA07> |
| Custom amount | <https://buy.stripe.com/dRm00ibFE35v6ya2XM7wA04> |

## Cloudflare setup

The website, DNS, email sign-up API and the rules for touching Carlos's account are in [cloudflare.md](cloudflare.md).

## Risks

- **Small models may teach mistakes.** Before recommending any model, a test set checks its grammar, corrections and translations in each launch language.
- **Slow computers.** A local model, listening and speaking share one machine. Milestone 3 measures the wait before Harmony's first word.
- **Voice license.** Supertonic's code is under MIT, and its model under BigScience Open RAIL-M, which restricts some uses. Our agreement passes those rules on. A lawyer should confirm that this is enough.
- **Legal texts.** Alex's lawyer-reviewed agreement and privacy policy don't cover Harmony. She needs her own, with the minimum age of 16, and a lawyer should review them.
- **Unsigned installers.** As with Alex, Windows and macOS warn people until the app is signed with paid certificates.

## Decisions made

- **Name:** SpeakWithHarmony, for the app and the repository. The tutor herself is still called Harmony.
- **Voice:** Supertonic 3, with voice 1 (speaker 0) as the default. People can choose from five feminine voices in Settings.
- **Publisher:** Quanhex LLC, as with Alex.
- **Her look:** the halo and veil stay.

**Scope:** Harmony only helps with learning a language and never discusses sexual topics, illegal drugs or getting drunk. She can discuss crime and violence as facts, but never supports someone who wants to do either. She is neutral on religion and politics. The agent harness enforces this.

**Minimum age:** 16, as with Alex.

**Icons:** Harmony's framed portrait, for the app and the website. The 48 and 64 pixel sizes use her face in a gold ring. Smaller sizes, the menu bar and browser tabs use a rose.

**Web address:** speakwithharmony.com, bought on Cloudflare on December 29, 2026. The marketing site will be hosted on Cloudflare Pages, as with Alex.
