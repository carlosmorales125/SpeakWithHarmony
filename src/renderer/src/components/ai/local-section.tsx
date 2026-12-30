import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DEFAULT_ADDRESSES, LOCAL_SERVER_KINDS, type LocalServerKind } from '@shared/local-server';
import type { Ai } from './ai-settings';
import { Button, fieldClass, LinkButton, Problem } from './ui';

type Found = Awaited<ReturnType<typeof window.api.models.detectLocal>>;

export function LocalSection({
  ai,
  refresh,
  brief = false,
}: {
  ai: Ai;
  refresh: () => Promise<void>;
  /** Folds the address form away: most people need only the button. */
  brief?: boolean;
}) {
  const { t } = useTranslation();
  const id = useId();
  const { settings } = ai;
  const { state, models, hasKey } = ai.overview.local;
  const [found, setFound] = useState<Found>([]);
  const [kind, setKind] = useState<LocalServerKind>(settings.local_server.kind);
  const [address, setAddress] = useState(settings.local_server.address);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<'invalid' | 'needs_https' | null>(null);

  useEffect(() => {
    let gone = false;
    window.api.models.detectLocal().then(
      (servers) => !gone && setFound(servers),
      // Finding one is only a shortcut: the form below still works.
      () => {},
    );
    return () => {
      gone = true;
    };
  }, []);

  const connect = async (server: { kind: LocalServerKind; address: string; key?: string }) => {
    setBusy(true);
    setProblem(null);
    try {
      const result = await window.api.models.setLocalServer(server);
      if (result === 'ok') {
        setKind(server.kind);
        setAddress(server.address);
        setKey('');
        await refresh();
      } else setProblem(result);
    } catch {
      setProblem('invalid');
    } finally {
      setBusy(false);
    }
  };

  const current = settings.local_server;
  const offered = found.filter(
    (server) =>
      !settings.use_local || server.kind !== current.kind || server.address !== current.address,
  );
  const form = (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        void connect({ kind, address, ...(key.trim() ? { key } : {}) });
      }}
    >
      <label className="space-y-1">
        <span className="font-semibold">{t('ai.local.kind')}</span>
        <select
          className={fieldClass}
          value={kind}
          onChange={(event) => {
            const next = event.target.value as LocalServerKind;
            setKind(next);
            setAddress(DEFAULT_ADDRESSES[next]);
            setProblem(null);
          }}
        >
          {LOCAL_SERVER_KINDS.map((value) => (
            <option key={value} value={value}>
              {t(`ai.local.kinds.${value}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1">
        <span className="font-semibold">{t('ai.local.address')}</span>
        <input
          dir="ltr"
          spellCheck={false}
          className={fieldClass}
          value={address}
          onChange={(event) => setAddress(event.target.value)}
        />
      </label>
      <label className="space-y-1 sm:col-span-2">
        <span className="font-semibold">{t('ai.local.key')}</span>
        <input
          type="password"
          autoComplete="off"
          dir="ltr"
          className={fieldClass}
          value={key}
          onChange={(event) => setKey(event.target.value)}
        />
        {hasKey && <span className="block text-soft">{t('ai.local.keySaved')}</span>}
      </label>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <Button type="submit" disabled={busy}>
          {t('ai.local.save')}
        </Button>
        {settings.use_local && (
          <Button
            onClick={() =>
              void window.api.settings.set({ use_local: false }).then(refresh, refresh)
            }
          >
            {t('ai.local.off')}
          </Button>
        )}
        {kind !== 'custom' && (
          <LinkButton
            onClick={() => void window.api.app.openLink(kind === 'ollama' ? 'ollama' : 'lmStudio')}
          >
            {t('ai.local.get', { name: t(`ai.local.kinds.${kind}`) })}
          </LinkButton>
        )}
      </div>
    </form>
  );
  return (
    <section aria-labelledby={`${id}-title`} className="space-y-3">
      <h3 id={`${id}-title`} className="text-xl font-semibold">
        {t('ai.local.title')}
      </h3>
      <p className="text-soft">{t('ai.local.lead')}</p>
      {offered.map((server) => {
        const name = t(`ai.local.kinds.${server.kind}`);
        return (
          <div key={server.kind} className="flex flex-wrap items-center gap-4">
            <p>{t('ai.local.found', { name })}</p>
            <Button main disabled={busy} onClick={() => void connect(server)}>
              {t('ai.local.use', { name })}
            </Button>
          </div>
        );
      })}
      {brief ? (
        <details>
          <summary className="w-fit cursor-pointer text-rose underline underline-offset-4">
            {t('ai.local.other')}
          </summary>
          <div className="mt-3">{form}</div>
        </details>
      ) : (
        form
      )}
      {problem && <Problem>{t(`ai.local.problem.${problem}`)}</Problem>}
      <p role="status">
        {!problem &&
          state !== 'off' &&
          t(`ai.local.state.${state === 'running' && models.length === 0 ? 'empty' : state}`)}
      </p>
    </section>
  );
}
