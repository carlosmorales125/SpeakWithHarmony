import type { Sound } from '@shared/voice';

export interface Playing {
  /** Milliseconds of the sound that were heard so far. */
  at(): number;
  setPaused(paused: boolean): void;
  stop(): void;
}

/** Plays a line. `onEnd` runs when it was heard to its end, not when it was stopped. */
export function play(
  { samples, sampleRate }: NonNullable<Sound>,
  onEnd: () => void,
  createContext = () => new AudioContext(),
): Playing {
  const context = createContext();
  const buffer = context.createBuffer(1, samples.length, sampleRate);
  buffer.copyToChannel(samples, 0);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  const close = () => void context.close().catch(() => {});
  source.onended = () => {
    close();
    onEnd();
  };
  const started = context.currentTime;
  source.start();
  return {
    // The clock stands still while paused. What it counts reaches the ear a little later.
    at: () => Math.max(0, context.currentTime - started - (context.outputLatency || 0)) * 1_000,
    setPaused(paused) {
      if (context.state === 'closed') return;
      void (paused ? context.suspend() : context.resume()).catch(() => {});
    },
    stop() {
      source.onended = null;
      if (context.state !== 'closed') close();
    },
  };
}
