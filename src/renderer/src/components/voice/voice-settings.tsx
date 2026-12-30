import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { SPEAKERS, type PartStatus, type VoicePart } from '@shared/voice';
import { Button, Problem } from '@/components/ai/ui';
import type { VoiceState } from '@/lib/use-voice';
import { MicrophoneChoice } from './microphone-choice';
import { play, type Playing } from '@/voice/playback';

/** Downloading, continuing or removing her voice or her hearing. */
export function PartDownload({
  part,
  status: { state, bytes, received, problem },
  attempt,
}: {
  part: VoicePart;
  status: PartStatus;
  attempt: VoiceState['attempt'];
}) {
  const { t, i18n } = useTranslation();
  const megabytes = (size: number) =>
    new Intl.NumberFormat(i18n.language, {
      style: 'unit',
      unit: 'megabyte',
      maximumFractionDigits: 0,
    }).format(size / 1_000_000);
  const sizes = { received: megabytes(received), size: megabytes(bytes) };
  return (
    <div className="space-y-3">
      {problem && <Problem>{t(`voice.download.problem.${problem}`)}</Problem>}
      {state === 'downloading' && (
        <div className="space-y-1">
          <progress
            aria-label={t(`voice.${part}.title`)}
            className="w-full"
            value={received}
            max={bytes}
          />
          <p className="text-soft">{t('voice.download.progress', sizes)}</p>
        </div>
      )}
      {state === 'missing' && (
        <Button main onClick={() => attempt(window.api.voice.download(part))}>
          {t(received > 0 ? 'voice.download.continue' : 'voice.download.start', sizes)}
        </Button>
      )}
      {state === 'downloading' && (
        <Button onClick={() => attempt(window.api.voice.stopDownload(part))}>
          {t('voice.download.stop')}
        </Button>
      )}
      {state === 'ready' && (
        <Button onClick={() => attempt(window.api.voice.remove(part))}>
          {t('voice.download.remove', sizes)}
        </Button>
      )}
    </div>
  );
}

export function VoiceSettings({
  voice: { status, settings, failed, change, attempt },
  open,
  onClose,
}: {
  voice: VoiceState;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const playing = useRef<Playing | null>(null);
  /** Only the last voice that was asked for may sound. */
  const asked = useRef(0);

  const quiet = () => {
    asked.current += 1;
    playing.current?.stop();
    playing.current = null;
  };
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  const sayHello = async (speaker: number) => {
    quiet();
    const mine = asked.current;
    const sound = await window.api.voice.hello(speaker);
    if (sound && mine === asked.current) playing.current = play(sound, () => {});
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      onClose={() => {
        quiet();
        onClose();
      }}
      className="m-auto max-h-[90dvh] w-[min(44rem,92vw)] overflow-y-auto rounded-3xl border border-soft bg-wood p-8 text-ink backdrop:bg-deep/80"
    >
      {open && (
        <div className="space-y-8">
          <header className="space-y-2">
            <div className="flex items-start justify-between gap-4">
              <h2 id={`${id}-title`} className="font-display text-3xl">
                {t('voice.title')}
              </h2>
              <Button onClick={() => dialog.current?.close()}>{t('ai.close')}</Button>
            </div>
            <p className="text-soft">{t('voice.lead')}</p>
          </header>
          {failed && <Problem>{t('ai.loadError')}</Problem>}
          {status && settings && (
            <>
              <section className="space-y-4">
                <h3 className="font-display text-2xl">{t('voice.speaking.title')}</h3>
                <p className="text-soft">{t('voice.speaking.lead')}</p>
                <PartDownload part="speaking" status={status.speaking} attempt={attempt} />
                {status.speaking.state === 'ready' && (
                  <>
                    <label className="flex min-h-6 items-center gap-3">
                      <input
                        type="checkbox"
                        className="size-5 accent-rose"
                        checked={settings.voice_on}
                        onChange={(event) => change({ voice_on: event.target.checked })}
                      />
                      {t('voice.speaking.on')}
                    </label>
                    <label className="flex min-h-6 items-center gap-3">
                      <input
                        type="checkbox"
                        className="size-5 accent-rose"
                        checked={settings.speak_slowly}
                        onChange={(event) => change({ speak_slowly: event.target.checked })}
                      />
                      {t('voice.speaking.slow')}
                    </label>
                    <fieldset className="space-y-2">
                      <legend className="mb-2 font-semibold">{t('voice.speaking.which')}</legend>
                      {SPEAKERS.map((speaker) => {
                        const name = t('voice.speaking.name', { number: speaker + 1 });
                        return (
                          <div key={speaker} className="flex items-center gap-4">
                            <label className="flex min-h-6 items-center gap-3">
                              <input
                                type="radio"
                                name={`${id}-speaker`}
                                className="size-5 accent-rose"
                                checked={settings.speaker === speaker}
                                onChange={() => change({ speaker })}
                              />
                              {name}
                            </label>
                            <Button
                              aria-label={t('voice.speaking.play', { name })}
                              onClick={() => attempt(sayHello(speaker))}
                            >
                              {t('voice.speaking.listen')}
                            </Button>
                          </div>
                        );
                      })}
                    </fieldset>
                  </>
                )}
              </section>
              <section className="space-y-4">
                <h3 className="font-display text-2xl">{t('voice.hearing.title')}</h3>
                <p className="text-soft">{t('voice.hearing.lead')}</p>
                <PartDownload part="hearing" status={status.hearing} attempt={attempt} />
                {status.hearing.state === 'ready' && (
                  <MicrophoneChoice
                    chosen={settings.microphone}
                    onPick={(microphone) => change({ microphone })}
                  />
                )}
              </section>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
