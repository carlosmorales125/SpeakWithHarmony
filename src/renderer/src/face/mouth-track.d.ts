import type { MouthShape } from './face';

/** Turns text into timed mouth shapes, in any script Harmony writes in. */
export function mouthTrack(text: string): {
  /** How long the text is, in units of about 66 ms. */
  units: number;
  /** The shape at a moment, in the same units. */
  at(unit: number): MouthShape;
};
