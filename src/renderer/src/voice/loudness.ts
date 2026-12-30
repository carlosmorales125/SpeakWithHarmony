import type { MouthShape } from '@/face/face';
import { mouthTrack } from '@/face/mouth-track';

/** One loudness value for every 20 ms. */
const STEP_MS = 20;
/** Quieter than this, as a part of her loud moments, is silence. */
const SILENCE = 0.08;

export interface Loudness {
  /** 0 is silent, 1 is as loud as she gets in this line. */
  at(ms: number): number;
  /** When she starts and stops making sound, in milliseconds. */
  start: number;
  end: number;
}

export function loudness(samples: Float32Array, sampleRate: number): Loudness {
  const size = Math.max(1, Math.round((sampleRate * STEP_MS) / 1_000));
  const levels: number[] = [];
  for (let from = 0; from < samples.length; from += size) {
    const part = samples.subarray(from, from + size);
    levels.push(Math.sqrt(part.reduce((sum, sample) => sum + sample * sample, 0) / part.length));
  }
  // One click must not make everything else look quiet.
  const loud = levels.toSorted((a, b) => a - b)[Math.floor(levels.length * 0.95)] ?? 0;
  const scaled = levels.map((level) => (loud > 0 ? Math.min(1, level / loud) : 0));
  const heard = (level: number) => level > SILENCE;
  const first = scaled.findIndex(heard);
  return {
    at: (ms) => scaled[Math.floor(ms / STEP_MS)] ?? 0,
    start: Math.max(0, first) * STEP_MS,
    end: (scaled.findLastIndex(heard) + 1) * STEP_MS,
  };
}

/** Her mouth while a line sounds: the text picks the shape and the loudness opens it. */
export function lips(text: string, sound: Loudness): (ms: number) => MouthShape {
  const { start, end } = sound;
  // The pause after the last word is not in the sound.
  const track = mouthTrack(text.replace(/[\s\p{P}]+$/u, ''));
  return (ms) => {
    const level = sound.at(ms);
    if (level <= SILENCE || end <= start) return {};
    const shape = track.at(((ms - start) / (end - start)) * track.units);
    // Lips stay closed for m, b and p, however loud they are.
    if (shape.press) return shape;
    return { ...shape, open: Math.min(1, (shape.open ?? 0.15) * (0.35 + 0.95 * level)) };
  };
}
