import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { modelName, useAi } from '@/components/ai/ai-settings';
import { LocalSection } from '@/components/ai/local-section';
import { OpenRouterSection } from '@/components/ai/openrouter-section';
import { Button, Problem } from '@/components/ai/ui';
import { PartDownload } from '@/components/voice/voice-settings';
import { useVoice } from '@/lib/use-voice';
import { MicrophoneTest } from './microphone-test';

const STEPS = ['ai', 'voice', 'microphone'] as const;

/** What a new person sets up before the first lesson. Every step can be left for later. */
export function Setup({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const step = STEPS[index]!;
  const ai = useAi();
  const voice = useVoice();
  const heading = useRef<HTMLHeadingElement>(null);

  // Screen readers go on from the new step, not from a button that is gone.
  useEffect(() => heading.current?.focus(), [index]);

  const overview = ai.ai?.overview;
  const { status } = voice;
  const last = index === STEPS.length - 1;
  const finished = {
    ai: !!overview?.chosen,
    voice: !!status && status.speaking.state !== 'missing' && status.hearing.state !== 'missing',
    microphone: true,
  }[step];
  return (
    <section aria-labelledby="setup-title" className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-1">
        <header className="space-y-2">
          <p className="text-soft">{t('setup.step', { step: index + 1, total: STEPS.length })}</p>
          <h2 id="setup-title" ref={heading} tabIndex={-1} className="font-display text-3xl">
            {t(`setup.${step}.title`)}
          </h2>
          <p className="text-soft">{t(`setup.${step}.lead`)}</p>
        </header>
        {step === 'ai' && (
          <>
            {ai.failed && <Problem>{t('ai.loadError')}</Problem>}
            <p role="status" className="text-lg font-semibold empty:hidden">
              {overview?.chosen && t('setup.ai.ready', { model: modelName(overview) })}
            </p>
            {ai.ai && (
              <>
                <OpenRouterSection status={ai.ai.openRouter} refresh={ai.refresh} />
                <LocalSection ai={ai.ai} refresh={ai.refresh} brief />
              </>
            )}
          </>
        )}
        {step !== 'ai' && voice.failed && <Problem>{t('ai.loadError')}</Problem>}
        {step === 'voice' && status && (
          <>
            <section className="space-y-3">
              <h3 className="text-xl font-semibold">{t('voice.speaking.title')}</h3>
              <p className="text-soft">{t('voice.speaking.lead')}</p>
              <PartDownload part="speaking" status={status.speaking} attempt={voice.attempt} />
            </section>
            <section className="space-y-3">
              <h3 className="text-xl font-semibold">{t('voice.hearing.title')}</h3>
              <p className="text-soft">{t('voice.hearing.lead')}</p>
              <PartDownload part="hearing" status={status.hearing} attempt={voice.attempt} />
            </section>
          </>
        )}
        {step === 'microphone' &&
          status &&
          (status.hearing.state === 'ready' ? (
            <MicrophoneTest voice={voice} />
          ) : (
            <div className="space-y-3">
              <p>{t(`setup.microphone.${status.hearing.state}`)}</p>
              <PartDownload part="hearing" status={status.hearing} attempt={voice.attempt} />
            </div>
          ))}
      </div>
      <footer className="flex flex-wrap items-center gap-2">
        {index > 0 && <Button onClick={() => setIndex(index - 1)}>{t('setup.back')}</Button>}
        <Button
          main={finished}
          onClick={() => {
            if (last) onDone();
            else setIndex(index + 1);
          }}
        >
          {t(last ? 'setup.finish' : finished ? 'setup.next' : 'setup.later')}
        </Button>
        {!last && <Button onClick={onDone}>{t('setup.skip')}</Button>}
      </footer>
    </section>
  );
}
