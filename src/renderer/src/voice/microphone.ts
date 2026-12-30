import { HEARING_RATE } from '@shared/voice';
import workletUrl from './capture.worklet.ts?worker&url';

/** How loud it is, from 0 to 1. */
export function level(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  const power = samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length;
  // Ordinary speech is around 0.05 to 0.2.
  return Math.min(1, Math.sqrt(power) * 5);
}

export type MicrophoneProblem = 'denied' | 'no_device';
export function microphoneProblem(error: unknown): MicrophoneProblem {
  const name = error instanceof Error ? error.name : '';
  return name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'no_device';
}

/**
 * Opens the microphone and gives 100 ms of sound at a time. Returns what closes it, so the
 * system's own sign that it is in use goes away. Nothing is kept.
 */
export async function openMicrophone({
  device,
  onFrames,
  onLost,
}: {
  /** Empty for the system's choice, which is also used when this one isn't plugged in. */
  device: string;
  onFrames: (samples: Float32Array<ArrayBuffer>) => void;
  /** It was unplugged. */
  onLost: () => void;
}): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    // Without echo cancellation she would hear herself.
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      ...(device ? { deviceId: { ideal: device } } : {}),
    },
  });
  const context = new AudioContext({ sampleRate: HEARING_RATE });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    for (const track of stream.getTracks()) track.stop();
    void context.close().catch(() => {});
  };
  stream.getAudioTracks()[0]?.addEventListener('ended', () => {
    if (closed) return;
    close();
    onLost();
  });
  try {
    await context.audioWorklet.addModule(workletUrl);
    // No outputs, so nobody hears themselves.
    const node = new AudioWorkletNode(context, 'harmony-capture', {
      numberOfOutputs: 0,
      channelCount: 1,
      channelCountMode: 'explicit',
    });
    node.port.onmessage = ({ data }: MessageEvent<Float32Array<ArrayBuffer>>) => {
      if (!closed) onFrames(data);
    };
    context.createMediaStreamSource(stream).connect(node);
  } catch (error) {
    close();
    throw error;
  }
  return close;
}
