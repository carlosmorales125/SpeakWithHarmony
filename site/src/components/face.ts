import { createFace } from '@/face/face';
import { mouthTrack } from '@/face/mouth-track';

/** Milliseconds for one unit of the mouth track, as in the app. */
const MS_PER_UNIT = 66;
const PAUSE = 700;

/** Harmony says her greeting once, without sound: her lips follow the text. */
export async function wakeHarmony(): Promise<void> {
  const frame = document.querySelector<HTMLElement>('[data-face]');
  const canvas = frame?.querySelector('canvas');
  const { bg, back, layer, front } = frame?.dataset ?? {};
  if (!frame || !canvas || !bg || !back || !layer || !front) return;
  // Without WebGL the painting stays, as the frame's background.
  const face = createFace(canvas, { bg, back, face: layer, front });
  if (!face) return;
  await face.ready;
  face.start();
  frame.classList.add('awake');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const line of document.querySelectorAll<HTMLElement>('[data-line]')) {
    const track = mouthTrack(line.textContent.trim());
    const started = performance.now();
    face.mode = 'speaking';
    face.onframe = (now) => {
      face.shape = track.at((now - started) / MS_PER_UNIT);
    };
    line.classList.add('spoken');
    await new Promise((done) => setTimeout(done, track.units * MS_PER_UNIT));
    line.classList.remove('spoken');
    face.onframe = null;
    face.shape = null;
    face.mode = 'idle';
    await new Promise((done) => setTimeout(done, PAUSE));
  }
}
