import { useCallback, useEffect, useRef, useState } from 'react';
import type { ListenResult } from '@shared/voice';
import { level, microphoneProblem, openMicrophone } from '@/voice/microphone';
import type { MicrophoneProblem } from '@/voice/microphone';

export type ListeningProblem = Exclude<ListenResult, 'ok' | 'missing'> | MicrophoneProblem;

/** The microphone and Harmony's ears. Off until the person turns it on, and off when they leave. */
export function useListening({
  onMissing,
  onActivity,
  onHeard,
}: {
  /** Her hearing isn't downloaded yet. */
  onMissing: () => void;
  onActivity: (speaking: boolean) => void;
  onHeard: (text: string) => void;
}) {
  const [state, setState] = useState<'off' | 'starting' | 'on'>('off');
  const [speaking, setSpeaking] = useState(false);
  /** Shows how loud it is. Set directly: drawing the chat ten times a second would be a waste. */
  const meter = useRef<HTMLMeterElement>(null);
  const [problem, setProblem] = useState<ListeningProblem | null>(null);
  const close = useRef<(() => void) | null>(null);
  /** Changes with every start and stop, so a slow start that was cancelled is noticed. */
  const session = useRef(0);

  const stop = useCallback(() => {
    session.current += 1;
    close.current?.();
    close.current = null;
    setState('off');
    setSpeaking(false);
    void window.api.voice.stopListening().catch(() => {});
  }, []);

  const start = useCallback(async () => {
    const mine = ++session.current;
    const current = () => session.current === mine;
    const give = (reason: ListeningProblem) => {
      if (!current()) return;
      stop();
      setProblem(reason);
    };
    setProblem(null);
    setState('starting');
    const [result, microphone] = await Promise.all([
      window.api.voice.listen().catch(() => 'failed' as const),
      // Without the setting, the system's own choice still works.
      window.api.settings.get().then(
        (settings) => settings.microphone,
        () => '',
      ),
    ]);
    if (!current()) return;
    if (result === 'missing') {
      stop();
      onMissing();
      return;
    }
    if (result !== 'ok') return give(result);
    try {
      const closeMicrophone = await openMicrophone({
        device: microphone,
        onLost: () => give('no_device'),
        onFrames: (samples) => {
          if (!current()) return;
          if (meter.current) meter.current.value = level(samples);
          window.api.voice.frames(samples).then(
            (heard) => {
              if (!heard) give('failed');
            },
            () => give('failed'),
          );
        },
      });
      if (!current()) return closeMicrophone();
      close.current = closeMicrophone;
      setState('on');
    } catch (error) {
      give(microphoneProblem(error));
    }
  }, [onMissing, stop]);

  useEffect(
    () =>
      window.api.voice.onActivity(({ speaking: now }) => {
        setSpeaking(now);
        onActivity(now);
      }),
    [onActivity],
  );
  useEffect(() => window.api.voice.onHeard(({ text }) => onHeard(text)), [onHeard]);
  useEffect(() => stop, [stop]);

  return { state, speaking, meter, problem, start, stop };
}
export type Listening = ReturnType<typeof useListening>;
