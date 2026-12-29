# Harmony's face

When people talk to Harmony, they see her face and her mouth moving. It should feel like a conversation in person.

## Her look

An original painted woman, inspired by framed portraits Carlos found while thrifting and not a copy of any of them: brown eyes, long brown hair, a crown of roses, a plum veil with stars, a jeweled gold halo, a mosaic dress and a scalloped brass frame. She looks a little religious, and that's fine. The app's colors are in `src/renderer/src/styles/index.css`.

## How it works

- `src/renderer/src/face/face.js` draws four painted layers with WebGL and moves them. `createFace(canvas, art)` returns the face, or null without WebGL. Set `mood`, `mode` and `shape`; `onframe` runs before each frame. `face.d.ts` lists the values.
- `src/renderer/src/face/mouth-track.js` turns text in any of her languages into timed mouth shapes, in units of about 66 ms.
- `src/renderer/src/components/harmony-face.tsx` joins the two.
- The layers are in `src/renderer/src/assets/face/`. `node art/build.js` repaints them at 2400 x 2400 pixels, and `pnpm icons` then remakes every icon from them. Positions in the code use a 1200 x 1200 space.

## Next

Today her lips follow the text alone. With her voice (milestone 3), the sound's loudness should open her mouth and the text should pick its shape.

The app is the current version of the face code. `prototype/` is kept as it was, for its conversation screen and tutor instructions.
