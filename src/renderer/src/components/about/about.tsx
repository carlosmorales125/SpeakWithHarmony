import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Button, LinkButton, Problem } from '@/components/ai/ui';
import { EmailSection } from './email';
import { LegalText } from './legal-text';
import { UpdateSettings } from './updates';

const licensesSchema = z.array(
  z.object({
    name: z.string(),
    version: z.string(),
    license: z.string(),
    text: z.string().nullable(),
  }),
);

const summaryClass = 'w-fit cursor-pointer text-rose underline underline-offset-4';

/** Everything Harmony is made with. The build writes the list. */
function Licenses() {
  const { t } = useTranslation();
  const [list, setList] = useState<z.infer<typeof licensesSchema> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch('./licenses.json')
      .then(async (response) => setList(licensesSchema.parse(await response.json())))
      .catch(() => setFailed(true));
  }, []);
  if (failed) return <Problem>{t('about.licensesFailed')}</Problem>;
  return (
    <>
      <p className="text-soft">{t('about.licensesLead')}</p>
      <ul lang="en" dir="ltr" className="space-y-2">
        {list?.map(({ name, version, license, text }) => (
          <li key={`${name} ${version}`}>
            {text ? (
              <details>
                <summary className="cursor-pointer">
                  {name} {version}: {license}
                </summary>
                <pre className="mt-2 rounded-xl bg-deep p-3 text-sm break-words whitespace-pre-wrap">
                  {text}
                </pre>
              </details>
            ) : (
              <p>
                {name} {version}: {license}
              </p>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

export function About({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [showLicenses, setShowLicenses] = useState(false);
  const [sure, setSure] = useState(false);

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      onClose={() => {
        setSure(false);
        setShowLicenses(false);
        onClose();
      }}
      className="m-auto max-h-[90dvh] w-[min(44rem,92vw)] overflow-y-auto rounded-3xl border border-soft bg-wood p-8 text-ink backdrop:bg-deep/80"
    >
      {open && (
        <div className="space-y-8">
          <header className="space-y-2">
            <div className="flex items-start justify-between gap-4">
              <h2 id={`${id}-title`} className="font-display text-3xl">
                {t('about.title')}
              </h2>
              <Button onClick={() => dialog.current?.close()}>{t('ai.close')}</Button>
            </div>
            <p className="text-soft">{t('about.lead')}</p>
            <LinkButton onClick={() => void window.api.app.openLink('sourceCode')}>
              {t('about.source')}
            </LinkButton>
          </header>
          <UpdateSettings />
          <EmailSection />
          <section className="space-y-3">
            {(['terms', 'privacy'] as const).map((name) => (
              <details key={name}>
                <summary className={summaryClass}>{t(`legal.${name}`)}</summary>
                <div className="mt-3">
                  <LegalText name={name} />
                </div>
              </details>
            ))}
            <details onToggle={(event) => setShowLicenses(event.currentTarget.open)}>
              <summary className={summaryClass}>{t('about.licenses')}</summary>
              <div className="mt-3 space-y-3">{showLicenses && <Licenses />}</div>
            </details>
          </section>
          <section className="space-y-3">
            <h3 className="font-display text-2xl">{t('about.delete')}</h3>
            <p className="text-soft">{t('about.deleteLead')}</p>
            {sure ? (
              <div className="space-y-3 rounded-2xl border border-rose p-4">
                <p>{t('about.deleteSure')}</p>
                <div className="flex flex-wrap gap-2">
                  <Button main onClick={() => void window.api.app.deleteEverything()}>
                    {t('about.deleteYes')}
                  </Button>
                  <Button onClick={() => setSure(false)}>{t('about.deleteNo')}</Button>
                </div>
              </div>
            ) : (
              <Button onClick={() => setSure(true)}>{t('about.delete')}</Button>
            )}
          </section>
        </div>
      )}
    </dialog>
  );
}
