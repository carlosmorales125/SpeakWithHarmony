import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ModelOverview } from '@shared/models';
import type { OpenRouterStatus } from '@shared/openrouter';
import type { Settings } from '@shared/settings';
import { LocalSection } from './local-section';
import { ModelSection } from './model-section';
import { OpenRouterSection } from './openrouter-section';
import { Button, Problem } from './ui';

export interface Ai {
  overview: ModelOverview;
  openRouter: OpenRouterStatus;
  settings: Settings;
}

async function readAi(): Promise<Ai> {
  const [overview, openRouter, settings] = await Promise.all([
    window.api.models.overview(),
    window.api.openRouter.status(),
    window.api.settings.get(),
  ]);
  return { overview, openRouter, settings };
}

/** The button that opens the AI settings, and the settings themselves. */
export function AiSettings() {
  const { t } = useTranslation();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [ai, setAi] = useState<Ai | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);

  /** Reads everything again after a change. Only the newest answer counts. */
  const refresh = useCallback(() => {
    const mine = ++latest.current;
    return readAi().then(
      (next) => {
        if (mine !== latest.current) return;
        setAi(next);
        setFailed(false);
      },
      () => {
        if (mine === latest.current) setFailed(true);
      },
    );
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const { chosen, runs, local, openRouter } = ai?.overview ?? {};
  const name =
    [...(local?.models ?? []), ...(openRouter?.models ?? [])].find(
      (model) => model.provider === chosen?.provider && model.id === chosen.model,
    )?.name ?? chosen?.model;

  return (
    <>
      <Button
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
          void refresh();
        }}
      >
        {chosen ? t('ai.change') : t('ai.open')}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-title`}
        onClose={() => setOpen(false)}
        className="m-auto max-h-[90dvh] w-[min(44rem,92vw)] overflow-y-auto rounded-3xl border border-soft bg-wood p-8 text-ink backdrop:bg-deep/80"
      >
        {open && (
          <div className="space-y-8">
            <header className="space-y-2">
              <div className="flex items-start justify-between gap-4">
                <h2 id={`${id}-title`} className="font-display text-3xl">
                  {t('ai.title')}
                </h2>
                <Button onClick={() => dialog.current?.close()}>{t('ai.close')}</Button>
              </div>
              <p className="text-soft">{t('ai.lead')}</p>
              <div role="status">
                {ai && (
                  <p className="text-lg font-semibold">
                    {chosen
                      ? t('ai.using', { model: name })
                      : t(ai.settings.use_local ? 'ai.localOnly' : 'ai.none')}
                  </p>
                )}
                {chosen && runs && <p>{t(`ai.runs.${runs}`)}</p>}
              </div>
            </header>
            {failed && <Problem>{t('ai.loadError')}</Problem>}
            {ai && (
              <>
                <OpenRouterSection status={ai.openRouter} refresh={refresh} />
                <LocalSection ai={ai} refresh={refresh} />
                <ModelSection ai={ai} refresh={refresh} />
              </>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
