import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AppStatus } from '@shared/ipc-contract';

/** Tells the learner when nothing can be saved. Empty when all is well. */
export function StorageNotice() {
  const { t } = useTranslation();
  const [storage, setStorage] = useState<AppStatus['storage']>('ok');

  useEffect(() => {
    window.api.app.status().then(
      (status) => setStorage(status.storage),
      () => setStorage('error'),
    );
  }, []);

  if (storage === 'ok') return null;
  return (
    <p role="alert" className="rounded-2xl border border-rose p-4">
      {t(`storage.${storage}`)}
    </p>
  );
}
