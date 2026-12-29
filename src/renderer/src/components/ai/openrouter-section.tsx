import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { OpenRouterProblem, OpenRouterResult, OpenRouterStatus } from '@shared/openrouter';
import { Button, fieldClass, LinkButton, Problem } from './ui';

export function OpenRouterSection(props: {
  status: OpenRouterStatus;
  refresh: () => Promise<void>;
}) {
  const { status, refresh } = props;
  const { connected, protection } = status;
  const { t } = useTranslation();
  const id = useId();
  const [busy, setBusy] = useState<'connect' | 'save' | null>(null);
  const [problem, setProblem] = useState<OpenRouterProblem | null>(null);
  const [saveWeakly, setSaveWeakly] = useState(false);
  const [key, setKey] = useState('');
  const remember = protection !== 'weak' || saveWeakly;

  // The replies left change with every reply, so they are read again each time this opens.
  useEffect(() => {
    if (!connected) return;
    void window.api.openRouter.check().then(
      (result) => {
        setProblem(result.ok ? null : result.reason);
        void refresh();
      },
      () => setProblem('service'),
    );
  }, [connected, refresh]);

  const run = async (kind: 'connect' | 'save', work: () => Promise<OpenRouterResult>) => {
    setBusy(kind);
    setProblem(null);
    try {
      const result = await work();
      if (result.ok) setKey('');
      else if (result.reason !== 'cancelled') setProblem(result.reason);
      await refresh();
    } catch {
      setProblem('service');
    } finally {
      setBusy(null);
    }
  };

  const free = status.account?.freeRequests;
  return (
    <section aria-labelledby={`${id}-title`} className="space-y-3">
      <h3 id={`${id}-title`} className="text-xl font-semibold">
        {t('ai.openRouter.title')}
      </h3>
      {connected ? (
        <>
          <p>{t('ai.openRouter.connected', { ending: status.keyEnding })}</p>
          {free && <p>{t('ai.openRouter.left', { ...free })}</p>}
          {!status.saved && <p>{t('ai.openRouter.notSaved')}</p>}
          <Button
            onClick={() => {
              setProblem(null);
              window.api.openRouter.removeKey().then(refresh, () => setProblem('service'));
            }}
          >
            {t('ai.openRouter.remove')}
          </Button>
        </>
      ) : (
        <>
          <p className="text-soft">{t('ai.openRouter.lead')}</p>
          {protection === 'none' && <p>{t('ai.openRouter.noProtection')}</p>}
          {protection === 'weak' && (
            <label className="flex min-h-6 items-center gap-2">
              <input
                type="checkbox"
                className="size-5 accent-rose"
                checked={saveWeakly}
                onChange={(event) => setSaveWeakly(event.target.checked)}
              />
              {t('ai.openRouter.rememberWeak')}
            </label>
          )}
          {busy === 'connect' ? (
            <div className="flex flex-wrap items-center gap-4">
              <p role="status">{t('ai.openRouter.waiting')}</p>
              <Button onClick={() => void window.api.openRouter.cancelConnect()}>
                {t('ai.openRouter.cancel')}
              </Button>
            </div>
          ) : (
            <Button
              main
              onClick={() => void run('connect', () => window.api.openRouter.connect({ remember }))}
            >
              {t('ai.openRouter.connect')}
            </Button>
          )}
          <details>
            <summary className="w-fit cursor-pointer text-rose underline underline-offset-4">
              {t('ai.openRouter.paste')}
            </summary>
            <form
              className="mt-3 space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void run('save', () => window.api.openRouter.saveKey({ key, remember }));
              }}
            >
              <label htmlFor={`${id}-key`} className="font-semibold">
                {t('ai.openRouter.key')}
              </label>
              <input
                id={`${id}-key`}
                type="password"
                autoComplete="off"
                spellCheck={false}
                dir="ltr"
                className={fieldClass}
                value={key}
                onChange={(event) => setKey(event.target.value)}
              />
              <div className="flex flex-wrap items-center gap-4">
                <Button type="submit" disabled={!key.trim() || busy !== null}>
                  {t('ai.openRouter.save')}
                </Button>
                <LinkButton onClick={() => void window.api.app.openLink('openRouterKeys')}>
                  {t('ai.openRouter.getKey')}
                </LinkButton>
              </div>
            </form>
          </details>
        </>
      )}
      {problem && <Problem>{t(`ai.openRouter.problem.${problem}`)}</Problem>}
      <p>
        <LinkButton onClick={() => void window.api.app.openLink('openRouterPrivacy')}>
          {t('ai.openRouter.privacy')}
        </LinkButton>
      </p>
    </section>
  );
}
