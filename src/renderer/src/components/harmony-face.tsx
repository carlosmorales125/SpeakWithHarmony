import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import back from '@/assets/face/back.webp';
import bg from '@/assets/face/bg.jpg';
import faceLayer from '@/assets/face/face.webp';
import front from '@/assets/face/front.webp';
import { createFace, type Face } from '@/face/face';
import { mouthTrack } from '@/face/mouth-track';
import type { SpokenLine } from '@/lib/use-speech';
import { BrassFrame } from './brass-frame';

/** Milliseconds for one unit of the mouth track, at an easy speaking pace. */
const MS_PER_UNIT = 66;

/**
 * Harmony's face. While `line` is set her lips say it, then `onSaid` is called. There is no sound
 * yet: the timing comes from the text alone until her voice is added.
 */
export function HarmonyFace({
  line,
  thinking,
  onSaid,
}: {
  line: SpokenLine | null;
  thinking: boolean;
  onSaid: () => void;
}) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const face = useRef<Face | null>(null);
  const [awake, setAwake] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const drawn =
      canvas.current && createFace(canvas.current, { bg, back, face: faceLayer, front });
    let stop: (() => void) | undefined;
    let gone = false;
    const wake = async () => {
      if (!drawn) throw new Error('No WebGL');
      await drawn.ready;
      if (gone) return;
      stop = drawn.start();
      face.current = drawn;
      setAwake(true);
    };
    wake().catch(() => {
      if (!gone) setFailed(true);
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, []);

  useEffect(() => {
    const drawn = face.current;
    if (!line) {
      if (drawn) drawn.mode = thinking ? 'thinking' : 'idle';
      return;
    }
    // Her first words wait until she can be seen.
    if (!awake && !failed) return;
    const track = mouthTrack(line.text);
    const started = performance.now();
    if (drawn) {
      drawn.mode = 'speaking';
      drawn.mood = line.mood;
      drawn.onframe = (now) => {
        drawn.shape = track.at((now - started) / MS_PER_UNIT);
      };
    }
    const timer = setTimeout(onSaid, track.units * MS_PER_UNIT + 150);
    return () => {
      clearTimeout(timer);
      if (!drawn) return;
      drawn.onframe = null;
      drawn.shape = null;
      drawn.mode = 'idle';
    };
  }, [line, thinking, awake, failed, onSaid]);

  return (
    <div
      className="relative aspect-square w-full max-w-[calc(100dvh-4rem)] shadow-2xl"
      data-awake={awake}
      data-testid="face"
    >
      <div role="img" aria-label={t('face.label')} className="absolute inset-0">
        <canvas ref={canvas} className="absolute size-full" />
        <BrassFrame />
      </div>
      {failed && (
        <p role="alert" className="absolute inset-0 grid place-items-center bg-deep p-24 text-lg">
          {t('face.failed')}
        </p>
      )}
    </div>
  );
}
