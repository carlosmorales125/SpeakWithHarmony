import { useMemo, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { LEGAL, renderLegal, type LegalName } from '@shared/legal';

/** One of the legal texts, always in English: that version counts. */
export function LegalText({ name }: { name: LegalName }) {
  const { t, i18n } = useTranslation();
  const { body, version, draft } = LEGAL[name];
  const html = useMemo(() => renderLegal(body), [body]);
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${version}T00:00:00Z`));
  // A link opens in the browser. Main refuses any that isn't in these texts.
  const open = (event: MouseEvent) => {
    const link = (event.target as Element).closest('a');
    if (!link) return;
    event.preventDefault();
    void window.api.app.openLegalLink(link.getAttribute('href') ?? '').catch(() => {});
  };
  return (
    <div className="space-y-3">
      <p className="text-soft">{t('legal.binding')}</p>
      <p className="text-soft">{t('legal.version', { date })}</p>
      {draft && <p className="font-semibold">{t('legal.draft')}</p>}
      {/* The links inside are what people press, with the keyboard too. */}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions */}
      <article
        lang="en"
        dir="ltr"
        className="legal"
        onClick={open}
        // Our own texts. Their Markdown can't hold HTML (`renderLegal`).
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
