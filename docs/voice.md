# Milestone 3: voice

Status: built on 2026-12-30. Harmony speaks, her lips follow the sound, she listens, and she can be interrupted. All of it runs on the person's computer.

## Downloads

| Part | Models | Size |
| --- | --- | --- |
| Speaking | Supertonic 3 | 145 MB |
| Listening | Whisper small, Silero VAD | 376 MB |

- Nothing downloads by itself. The chat offers her voice once, and "Text only" ends the offer. Pressing "Talk" without her hearing opens the voice settings.
- Every file is pinned by address, size and SHA-256 in `src/shared/voice.ts`. A file that doesn't match is deleted.
- An interrupted download goes on where it stopped. Both parts can be removed again.
- The files are in `voice-models` inside the app's data folder.

## Speaking

1. The window asks for the sound of a line as soon as it arrives, and for the next one while the first plays.
2. The worker makes it with sherpa-onnx, in one of five voices and at a normal or slow pace.
3. The window plays it. Loudness opens her mouth and the text picks its shape (`src/renderer/src/voice/loudness.ts`).

When she is muted, has no voice or fails, the text shows and her lips follow it, as in milestone 2.

## Listening

1. "Talk" opens the microphone. It stays open until the person stops it, leaves, or changes a language.
2. Silero notices speech. After 0.8 seconds of silence, Whisper writes down what was said.
3. Whisper works out the language. If it is neither of the two in the lesson, it listens again for the one being learned, because an accent can sound like a third language.
4. The words appear in the message box and are sent after 2 seconds. Clicking or typing there stops that, so the learner can fix them first.

Moonshine, which Alex uses for English, is left out: it hears only English, and learners mix two languages.

**Interrupting her:** she pauses as soon as someone speaks. She stops for good once they said real words, and goes on after a cough or an echo of her own line.

## Privacy

- Sound is held in memory only. It is never saved, logged or sent anywhere.
- The only permission the app gives is the microphone, to its own page. The camera is always refused.

## Measured

On an M2 Pro with 16 GB of memory:

- 3.9 seconds of speech take 0.55 seconds to make.
- Whisper needs 0.2 to 0.5 seconds for a sentence.
- In a spoken lesson with `qwen3:4b` in Ollama, her first line came 6 seconds after the first message was sent, and 1.6 seconds after the second. Nearly all of that is the language model.

## For developers

Put the models in `resources/voice` (not in the repository) to run `tests/unit/engines.test.ts` with the real ones. `HARMONY_VOICE_FOLDER` makes a development copy use that folder. Tests of the window use stand-ins, with `HARMONY_TEST_VOICE`.

## Left for later

- Listening through OpenRouter, for slow computers.
- Choosing a microphone.
- A try with real speakers: echo cancellation is on, but was only tested without them.
- Pronunciation of all 31 languages, checked by native speakers.
- **The license.** The voice model is under OpenRAIL-M. It allows commercial use and sharing, but its use restrictions must be passed on to everyone who uses the app, with a copy of the license. The user agreement needs them in milestone 6, and a lawyer should check.
