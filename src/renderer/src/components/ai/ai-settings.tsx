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

/** Which AI is set up. `ai` is null until it is known. */
export function useAi() {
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

  return { ai, failed, refresh };
}

/** The name of the model that answers, or undefined when there is none. */
export function modelName(overview: ModelOverview): string | undefined {
  const { chosen, local, openRouter } = overview;
  return (
    [...local.models, ...openRouter.models].find(
      (model) => model.provider === chosen?.provider && model.id === chosen.model,
    )?.name ?? chosen?.model
  );
}

export function AiSettings({
  state: { ai, failed, refresh },
  open,
  onClose,
}: {
  state: ReturnType<typeof useAi>;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    void refresh();
  }, [open, refresh]);

  const { chosen, runs } = ai?.overview ?? {};

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      onClose={onClose}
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
                    ? t('ai.using', { model: modelName(ai.overview) })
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
  );
}
