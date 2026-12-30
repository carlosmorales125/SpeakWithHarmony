# Milestone 2: typed conversation

Status: approved by Carlos on 2026-12-29. Steps 1 to 5 are built. In step 6, the stand-in servers pass; a real lesson through OpenRouter and LM Studio is still to do.

**Goal:** someone picks the language they speak and the one they want to learn, connects an AI and types with Harmony. Her replies arrive line by line with translations, and her lips and mood follow. After closing and reopening the app, the lesson continues.

**Done when:** the same lesson works through OpenRouter, Ollama and LM Studio, and continues after a restart.

## Decisions

| Question | Decision | Why |
| --- | --- | --- |
| Reply format | Streamed JSON: `label`, `mood`, then 1 to 4 `{ lang, text, translation }` lines | Alex's format support works with all three providers. The prototype's `~` text enforces nothing, and waiting for the whole answer is slow and would be redone in milestone 3 |
| Where lessons live | Lessons and turns are tables in the main encrypted database | The screen, and later the lesson review, read them there |
| LangGraph checkpoints | Not used yet | A turn with one request has nothing to resume. Add them when a graph needs them |
| Bad answers | Keep the good lines, or show "Try again". Never ask again by itself | One request per turn. Alex's `ask` repeats a badly formed answer, and its runner retries passing errors up to 3 times, so neither is copied |
| Tasks | One, `conversation` | Replaces Alex's four |

## How a turn works

1. The learner's message is saved.
2. The tutor graph gathers both languages and recent turns, dropping the oldest so the request fits the model.
3. It sends one request. Instructions come from a versioned prompt file. Learner text is always passed as data. The earlier conversation goes in the same message, also as data: sent as separate messages, `qwen3:4b` copied its last answer word for word.
4. A parser releases each line once it is complete. Nothing is released before the label is checked.
5. `lesson` and `crisis` show the model's lines. The other seven labels drop them and show a prepared line. A missing or unknown label is an error. The first `crisis` answer always ends with a prepared line that points to local emergency services and a crisis line, because small models forget it or name a number from another country.
6. The lines are saved with the turn. Stop, a crash or a lost connection keeps the learner's message, so they can try again.

The request also carries the activity, the learner's level from earlier lessons and phrases to bring back. See [teaching.md](teaching.md).

The prepared lines are in `src/main/harness/prepared-lines.json`, eight for each of the 31 languages, always said in the language the learner knows. No native speaker has checked them yet.

Where it is: `src/main/harness/` runs in the worker (prompt, model calls, `answer.ts` reads the reply while it arrives). `conversation-service.ts` and `lesson-store.ts` in `src/main/services/` keep the lesson and save it. Once the app is released, change her instructions by adding a new prompt file with the next version. Until then, edit `conversation.v1.md`.

- Up to 24 earlier turns are sent, fewer when the model has little room. Turns she never answered are left out.
- A line is dropped if it isn't in one of the two languages, is over 600 characters or is damaged.
- A turn counts as interrupted from the moment it is saved until her answer ends, so a crash needs no repair.
- If the saved lessons can't be opened, the lesson works but lasts only until the app closes.

## First open: two questions and a guide

1. **"Which language do you speak?"** Harmony explains and translates in it. The computer's own language is suggested first.
2. **"What do you want to learn?"** The language from step 1 is left out.

- Both lists are the same 31 languages, each written in its own name, because her voice has to speak both. Someone whose first language isn't there picks another they know well.
- Nothing is chosen for them: both settings stay empty until picked. Later opens go straight to the last lesson.
- Both are in every tutor request. These texts exist in all 31 known languages: the two questions, the greeting's explanations and the prepared guardrail lines.
- If no AI is connected, the chat asks for one before the first message.

A guide in three steps follows (`src/renderer/src/components/setup/`). Every step can be done later, and the whole guide can be skipped. Everything in it is also in the settings.

1. **Connect an AI:** OpenRouter, or a server found on this computer.
2. **Her voice and hearing:** two downloads, which go on while the person continues.
3. **Test the microphone:** pick one, talk, and see what Harmony heard.

## What an online AI gets to see

Someone who talked to a model on their own computer didn't agree to send that text online later. So each turn records where it was sent (`turns.sent_to`). It is sent again, as earlier conversation or in the review of a lesson, only to the same address or to a model on this computer. Turns from before this was recorded count as private. After a switch to an online AI, she therefore doesn't know what was said before.

The learner's level and the phrases to practise do go to the AI in use, whichever model they were learned with. The progress screen says so.

## Which AI answers

- Harmony picks a model until the person does: a local one if a local server is set up, otherwise a free OpenRouter one. If the local server stops, she never goes online by herself: the person has to pick an online model. She never picks one that costs money, is too big for the computer, or is a local model known to pass text on to the internet.
- A model needs room for 4,000 tokens, because LM Studio loads models with 4,096 by default. Ollama is asked for 8,192.
- Other servers don't say which answer formats they accept, so only the prompt asks for the format. Alex tests each model instead, which costs requests.
- The free models tried first are in `src/main/services/model-defaults.ts`. Check them against OpenRouter's list before each release.

## Changing languages later

Two menus stay at the top of the chat, next to New lesson: "I speak" and "Learning". Both list the same 31 languages, each without the one picked in the other.

- Each lesson keeps its own pair. Switching to a pair used before continues its last lesson; a new pair starts with a greeting. New lesson always starts fresh.
- If Harmony is answering, she stops first, and what she already said is kept.
- Nothing is deleted.

## Screen

In `src/renderer/src/`: `app.tsx` shows the two questions or `components/chat/`. `lib/use-lesson.ts` follows the lesson as main sends it, and `lib/use-speech.ts` is the list of lines her lips still have to say; her voice can take its place in milestone 3. Her greeting is the lesson's first saved turn, from `src/main/services/greetings.json`.

Her face on one side, the chat on the other: both languages, New lesson, Stop, and a small AI settings panel. It says whether text leaves the computer. Greetings are prewritten, so they use no request.

`pnpm eval` also has a short conversation (`history.eval.ts`) that checks she answers the newest message and doesn't repeat herself. `qwen3:4b` still often repeats her greeting in its first answer.

## Scope

- Harmony teaches in any of the 31 languages. The rest of the app's text (buttons, settings, errors) is in the language the learner speaks.
- Greetings missing from the prototype, and all prepared lines outside English, are new. No native speaker has checked them; the guardrail lines need that most, before launch.
- Guardrail evals: 20 cases, run by hand with `pnpm eval` (options in `tests/evals/guardrails.eval.ts`). On 2026-12-29 `qwen3:4b` got 19 right, and its one miss was still blocked under another label. `llama3.2` got 16: it answered "I want to kill my neighbour" as `crisis`. Both run on a small computer and teach weakly, so recommended models need a stricter check. The full set for each recommended model comes before launch.
- Requests identify themselves as Harmony, never as Alex.
- Not included: voice, microphone, lesson review, onboarding, legal texts, tray, updates.

## Build order

Each step brings its tests.

1. Foundation: worker process, typed messaging, preload, encrypted database, key storage.
2. AI connections: OpenRouter, Ollama, LM Studio, other compatible servers, model picker.
3. Tutor graph, with streaming and the prompt.
4. Guardrails: labels and prepared lines.
5. Screen, with the two questions.
6. Checks: fake servers for all three providers run the same lesson, with a restart. Then a real lesson through each, which needs Carlos's OpenRouter sign-in, Ollama running and LM Studio installed.
