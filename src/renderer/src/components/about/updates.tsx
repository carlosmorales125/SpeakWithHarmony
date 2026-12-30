import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { UpdateStatus } from '@shared/updates';
import { Button } from '@/components/ai/ui';

function useUpdates(): UpdateStatus | null {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  useEffect(() => {
    const stop = window.api.updates.onStatus(setStatus);
    // An event that came first is newer.
    window.api.updates.status().then(
      (read) => setStatus((current) => current ?? read),
      () => {},
    );
    return stop;
  }, []);
  return status;
}

/** What to do about a new version: restart into it, or fetch it by hand. */
function Action({ status }: { status: UpdateStatus }) {
  const { t } = useTranslation();
  if (status.state === 'ready') {
    return (
      <Button main onClick={() => void window.api.updates.install()}>
        {t('updates.restart')}
      </Button>
    );
  }
  if (status.state === 'available' && !status.install) {
    return (
      <Button main onClick={() => void window.api.app.openLink('releases')}>
        {t('updates.page')}
      </Button>
    );
  }
  return null;
}

const versionOf = (status: UpdateStatus) => ('version' in status ? status.version : '');

export function UpdateSettings() {
  const { t } = useTranslation();
  const status = useUpdates();
  const [automatic, setAutomatic] = useState<boolean | null>(null);
  useEffect(() => {
    window.api.settings.get().then(
      ({ update_check }) => setAutomatic(update_check),
      () => {},
    );
  }, []);
  if (!status) return null;
  const mayCheck = ['idle', 'latest', 'failed'].includes(status.state);
  return (
    <section className="space-y-3">
      <h3 className="font-display text-2xl">{t('updates.title')}</h3>
      <p>{t('about.version', { version: status.current })}</p>
      <p role="status" className="empty:hidden">
        {t(`updates.state.${status.state}`, { version: versionOf(status) })}
      </p>
      {automatic !== null && (
        <label className="flex min-h-6 items-center gap-3">
          <input
            type="checkbox"
            className="size-5 accent-rose"
            checked={automatic}
            onChange={({ target: { checked } }) => {
              setAutomatic(checked);
              window.api.settings
                .set({ update_check: checked })
                .catch(() => setAutomatic(!checked));
            }}
          />
          {t('updates.automatic')}
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <Action status={status} />
        {status.state !== 'not_installed' && (
          <Button disabled={!mayCheck} onClick={() => void window.api.updates.check()}>
            {t('updates.check')}
          </Button>
        )}
      </div>
    </section>
  );
}

/** Says in the lesson that a new version is there, until the learner puts it off. */
export function UpdateNote() {
  const { t } = useTranslation();
  const status = useUpdates();
  const [later, setLater] = useState<string | null>(null);
  const isNews =
    status && (status.state === 'ready' || (status.state === 'available' && !status.install));
  if (!isNews || later === status.version) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-2 rounded-2xl border border-soft p-3"
    >
      <p className="me-auto">{t(`updates.state.${status.state}`, { version: status.version })}</p>
      <Action status={status} />
      <Button onClick={() => setLater(status.version)}>{t('updates.later')}</Button>
    </div>
  );
}
