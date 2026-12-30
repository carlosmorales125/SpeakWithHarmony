import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { EmailRemoveResult, EmailShareResult } from '@shared/email';
import { Button, Problem } from '@/components/ai/ui';

type Trouble = Exclude<EmailShareResult, 'shared'> | Exclude<EmailRemoveResult, 'removed'>;

/** Sharing an email address with Quanhex, or taking it back. Nothing is sent without a tick. */
export function EmailSection() {
  const { t } = useTranslation();
  const id = useId();
  const [shared, setShared] = useState<boolean | null>(null);
  const [address, setAddress] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [removed, setRemoved] = useState(false);
  const [problem, setProblem] = useState<Trouble | 'consent' | null>(null);

  useEffect(() => {
    window.api.settings.get().then(
      ({ email_shared }) => setShared(email_shared),
      () => {},
    );
  }, []);

  const run = async (work: () => Promise<Trouble | null>) => {
    setBusy(true);
    setProblem(null);
    setRemoved(false);
    setProblem(await work().catch(() => 'failed' as const));
    setBusy(false);
  };
  const share = (event: FormEvent) => {
    event.preventDefault();
    if (!agreed) {
      setProblem('consent');
      return;
    }
    void run(async () => {
      const result = await window.api.email.share(address);
      if (result !== 'shared') return result;
      setAddress('');
      setAgreed(false);
      setShared(true);
      return null;
    });
  };
  const remove = () =>
    void run(async () => {
      const result = await window.api.email.remove();
      if (result !== 'removed') return result;
      setShared(false);
      setRemoved(true);
      return null;
    });

  if (shared === null) return null;
  return (
    <section className="space-y-3">
      <h3 className="font-display text-2xl">{t('email.title')}</h3>
      {shared ? (
        <>
          <p>{t('email.shared')}</p>
          <Button disabled={busy} onClick={remove}>
            {t('email.remove')}
          </Button>
        </>
      ) : (
        <form noValidate onSubmit={share} className="space-y-3">
          <p className="text-soft">{t('email.lead')}</p>
          <label htmlFor={`${id}-email`} className="block font-semibold">
            {t('email.label')}
          </label>
          <input
            id={`${id}-email`}
            type="email"
            autoComplete="email"
            dir="ltr"
            maxLength={254}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            className="w-full rounded-xl border border-soft bg-deep px-3 py-2"
          />
          <label className="flex min-h-6 items-start gap-3">
            <input
              type="checkbox"
              className="mt-0.5 size-5 shrink-0 accent-rose"
              checked={agreed}
              onChange={(event) => setAgreed(event.target.checked)}
            />
            {t('email.consent')}
          </label>
          <Button type="submit" disabled={busy}>
            {t('email.share')}
          </Button>
        </form>
      )}
      <p role="status" className="empty:hidden">
        {removed && t('email.removed')}
      </p>
      {problem && <Problem>{t(`email.problem.${problem}`)}</Problem>}
    </section>
  );
}
