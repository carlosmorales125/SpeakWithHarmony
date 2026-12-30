import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Problem } from '@/components/ai/ui';
import { MicrophoneChoice } from '@/components/voice/microphone-choice';
import { useListening } from '@/lib/use-listening';
import type { VoiceState } from '@/lib/use-voice';

const nothing = () => {};

/** Say something, and see what she heard. Only where no lesson is listening. */
export function MicrophoneTest({ voice: { settings, change } }: { voice: VoiceState }) {
  const { t } = useTranslation();
  const [heard, setHeard] = useState<string | null>(null);
  const onHeard = useCallback((text: string) => setHeard(text), []);
  const listening = useListening({ onMissing: nothing, onActivity: nothing, onHeard });
  const { state, speaking, meter, problem, start, stop } = listening;

  return (
    <div className="space-y-4">
      {settings && (
        <MicrophoneChoice
          chosen={settings.microphone}
          listening={state === 'on'}
          onPick={(microphone) => {
            change({ microphone });
            setHeard(null);
            // It listens to the new one after the next press.
            stop();
          }}
        />
      )}
      {problem && <Problem>{t(`voice.problem.${problem}`)}</Problem>}
      {state !== 'off' && (
        <div className="flex items-center gap-3 text-soft">
          <p>
            {t(
              state === 'starting'
                ? 'voice.starting'
                : speaking
                  ? 'voice.hears'
                  : 'voice.listening',
            )}
          </p>
          <meter ref={meter} aria-label={t('voice.level')} className="h-2 flex-1" value={0} />
        </div>
      )}
      <Button
        main={state === 'off' && !heard}
        onClick={() => {
          if (state !== 'off') return stop();
          setHeard(null);
          void start();
        }}
      >
        {t(state === 'off' ? 'setup.microphone.start' : 'voice.stopListening')}
      </Button>
      <p role="status" dir="auto">
        {heard !== null &&
          (heard ? t('setup.microphone.heard', { text: heard }) : t('setup.microphone.unclear'))}
      </p>
    </div>
  );
}
