import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import back from '@/assets/face/back.webp';
import bg from '@/assets/face/bg.jpg';
import faceLayer from '@/assets/face/face.webp';
import front from '@/assets/face/front.webp';
import { createFace, type Face, type MouthShape } from '@/face/face';
import { mouthTrack } from '@/face/mouth-track';
import type { Speech } from '@/lib/use-speech';
import { lips, loudness } from '@/voice/loudness';
import { play, type Playing } from '@/voice/playback';
import { BrassFrame } from './brass-frame';

/** Milliseconds for one unit of the mouth track when there is no sound to follow. */
const MS_PER_UNIT = 66;

/**
 * Harmony's face and voice. While there is a line she says it, and her lips follow the sound. When
 * she is muted or has no voice, they follow the text.
 */
export function HarmonyFace({
  speech: { line, paused, soundOf, next },
  waiting,
}: {
  speech: Speech;
  /** What she does while she has nothing to say. */
  waiting: 'idle' | 'thinking' | 'listening';
}) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const face = useRef<Face | null>(null);
  const playing = useRef<Playing | null>(null);
  const isPaused = useRef(paused);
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
    isPaused.current = paused;
    playing.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    if (!line && face.current) face.current.mode = waiting;
  }, [line, waiting, awake]);

  useEffect(() => {
    const drawn = face.current;
    if (!line) return;
    // Her first words wait until she can be seen.
    if (!awake && !failed) return;
    let gone = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const move = (shape: (now: number) => MouthShape) => {
      if (!drawn) return;
      drawn.mode = 'speaking';
      drawn.mood = line.mood;
      drawn.onframe = (now) => {
        drawn.shape = shape(now);
      };
    };
    void soundOf(line).then((sound) => {
      if (gone) return;
      if (sound) {
        const heard = play(sound, next);
        heard.setPaused(isPaused.current);
        playing.current = heard;
        const shape = lips(line.text, loudness(sound.samples, sound.sampleRate));
        move(() => shape(heard.at()));
        return;
      }
      const track = mouthTrack(line.text);
      const started = performance.now();
      move((now) => track.at((now - started) / MS_PER_UNIT));
      timer = setTimeout(next, track.units * MS_PER_UNIT + 150);
    });
    return () => {
      gone = true;
      clearTimeout(timer);
      playing.current?.stop();
      playing.current = null;
      if (!drawn) return;
      drawn.onframe = null;
      drawn.shape = null;
      drawn.mode = 'idle';
    };
  }, [line, awake, failed, soundOf, next]);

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
