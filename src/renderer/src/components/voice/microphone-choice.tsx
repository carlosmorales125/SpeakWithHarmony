import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fieldClass } from '@/components/ai/ui';

/** The system lists these besides the real ones. Our own first option already means the same. */
const ALIASES = ['default', 'communications'];

/**
 * Which microphone she listens to. The system tells their names only once Harmony may use one, so
 * nothing shows before that, or when there is nothing to choose.
 */
export function MicrophoneChoice({
  chosen,
  onPick,
  listening = false,
}: {
  chosen: string;
  onPick: (id: string) => void;
  /** Read again when it changes: permission may just have been given. */
  listening?: boolean;
}) {
  const { t } = useTranslation();
  const [microphones, setMicrophones] = useState<MediaDeviceInfo[]>([]);

  useEffect(() => {
    let gone = false;
    const read = () => {
      navigator.mediaDevices.enumerateDevices().then(
        (devices) => {
          if (gone) return;
          setMicrophones(
            devices.filter(
              ({ kind, deviceId, label }) =>
                kind === 'audioinput' && label && !ALIASES.includes(deviceId),
            ),
          );
        },
        // The system's own choice still works.
        () => {},
      );
    };
    read();
    navigator.mediaDevices.addEventListener('devicechange', read);
    return () => {
      gone = true;
      navigator.mediaDevices.removeEventListener('devicechange', read);
    };
  }, [listening]);

  if (microphones.length < 2) return null;
  return (
    <label className="block space-y-1">
      <span className="font-semibold">{t('voice.microphone.which')}</span>
      <select
        className={fieldClass}
        // One that isn't plugged in now is kept, and used again when it is back.
        value={microphones.some(({ deviceId }) => deviceId === chosen) ? chosen : ''}
        onChange={(event) => onPick(event.target.value)}
      >
        <option value="">{t('voice.microphone.system')}</option>
        {microphones.map(({ deviceId, label }) => (
          <option key={deviceId} value={deviceId}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
