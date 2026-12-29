export interface MouthShape {
  open?: number;
  spread?: number;
  round?: number;
  press?: number;
  tuck?: number;
  tongue?: number;
}
export type Mood = 'warm' | 'delighted' | 'curious' | 'encouraging' | 'thinking' | 'gentle';

export interface Face {
  /** Settles when her painted layers are loaded. */
  ready: Promise<unknown>;
  mood: Mood;
  mode: 'idle' | 'listening' | 'thinking' | 'speaking';
  shape: MouthShape | null;
  /** Called before each frame, to set the mouth's shape. */
  onframe: ((now: number) => void) | null;
  /** Starts moving. Returns what stops her. */
  start(): () => void;
}

/** Null when this computer can't draw with WebGL. */
export function createFace(
  canvas: HTMLCanvasElement,
  art: Record<'bg' | 'back' | 'face' | 'front', string>,
): Face | null;
