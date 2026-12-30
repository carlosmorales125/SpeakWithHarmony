import { useCallback, useEffect, useState } from 'react';
import type { Settings } from '@shared/settings';
import type { VoiceStatus } from '@shared/voice';

export type VoiceSettings = Pick<Settings, 'voice_on' | 'speaker' | 'speak_slowly' | 'microphone'>;

/** Whether Harmony's voice and hearing are on this computer, and how she speaks. */
export function useVoice() {
  const [status, setStatus] = useState<VoiceStatus | null>(null);
  const [settings, setSettings] = useState<VoiceSettings | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const fail = () => setFailed(true);
    const stop = window.api.voice.onStatus(setStatus);
    // An event that came first is newer.
    window.api.voice.status().then((read) => setStatus((current) => current ?? read), fail);
    window.api.settings.get().then(setSettings, fail);
    return stop;
  }, []);

  /** Shows the choice at once, and what is really saved if that didn't work. */
  const change = useCallback((patch: Partial<VoiceSettings>) => {
    setSettings((current) => current && { ...current, ...patch });
    window.api.settings.set(patch).then(
      () => setFailed(false),
      () => {
        setFailed(true);
        window.api.settings.get().then(setSettings, () => {});
      },
    );
  }, []);

  /** Runs something the person asked for. */
  const attempt = useCallback((action: Promise<unknown>) => {
    action.then(
      () => setFailed(false),
      () => setFailed(true),
    );
  }, []);

  return { status, settings, failed, change, attempt };
}
export type VoiceState = ReturnType<typeof useVoice>;
