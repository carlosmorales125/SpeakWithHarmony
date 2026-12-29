# SpeakWithHarmony

A free AI language tutor you talk to face to face.

Harmony is a desktop app in the making. You will see her face and hear her voice while she teaches you to speak, read and write one of 31 languages. She will run on [OpenRouter](https://openrouter.ai), or fully on your own computer with [Ollama](https://ollama.com) or [LM Studio](https://lmstudio.ai).

She is a sibling of [Alex](https://github.com/carlosmorales125/GetHiredWithAlex) and will share its foundations: Electron, React, and LangChain with LangGraph as the agent harness.

## Where things stand

The desktop app opens a window with Harmony's animated face. She can greet you, with moving lips but no sound yet. She can't teach yet either.

## Running the app

You need [Node.js](https://nodejs.org) 22.12 or newer and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm dev
```

`pnpm lint`, `pnpm typecheck` and `pnpm test` check the code. `pnpm build && pnpm test:e2e` tests the real window. `pnpm package` builds an installer into `dist/`; installers are unsigned for now.

## What's here

| Folder | What it holds |
| --- | --- |
| `src/main/` | The desktop app's window and its security rules. |
| `src/renderer/` | What you see: Harmony's face and the screens. |
| `src/shared/` | What both use, such as the list of languages. |
| `tests/` | Unit tests, and tests of the real window. |
| `prototype/` | The first talking version, one web page. `face.js` draws and moves her face, `speech.js` times her lips, `art.js` holds her painted layers. |
| `art/` | The code that paints those layers. |
| `build/`, `site/public/` | Icons for the app and the website. |
| `docs/` | The build plan, how she teaches, her face, the list of languages, the guardrails, and the Cloudflare setup. |

The prototype gets its replies, voice and microphone from claude.ai, so opened from this folder it shows her face but can't hold a conversation. It also lists 20 languages, including Mandarin and Swahili, which are outside the 31 the app will teach.

## Repainting her

```sh
pnpm exec playwright install chromium
node art/build.js
```

This rewrites `prototype/art.js` and saves a flat preview at `art/flat.jpg`.

## Remaking the icons

Every icon comes from four pictures in `art/icons/`, made with Nano Banana from `art/portrait.png`:

| Picture | Used for |
| --- | --- |
| `harmony-app-icon.png` | The app icon, 128 pixels and up, and the website's large icons |
| `harmony-small-icon.png` | The app icon at 48 and 64 pixels |
| `harmony-tray-icon.png` | The rose: 32 pixels and under, the menu bar or tray, and browser tabs |
| `harmony-link-preview.png` | The picture shown when someone shares the website |

To change one, replace the picture and run:

```sh
pnpm icons
```

This writes `build/` and `site/public/`. It needs Python with Pillow.

## Documents

- [Build plan](docs/plan.md)
- [How Harmony teaches](docs/teaching.md)
- [Her face](docs/face.md)
- [Languages](docs/languages.md)
- [Guardrails](docs/guardrails.md)
- [Cloudflare](docs/cloudflare.md)

## License

[AGPL-3.0](LICENSE), the same as Alex.
