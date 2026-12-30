import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LEGAL, type LegalName } from '@shared/legal';
import type { Settings } from '@shared/settings';
import { Button, LinkButton } from '@/components/ai/ui';
import { LegalText } from './legal-text';

const NAMES = ['terms', 'privacy'] as const;
type Accepted = NonNullable<Settings['legal_accepted']>;

/** Whether the learner accepted the texts as they are now. */
export const accepted = (versions: Settings['legal_accepted']) =>
  NAMES.every((name) => versions?.[name] === LEGAL[name].version);

/** Shown before anything else can happen, and again when a text has changed. */
export function LegalGate({
  again,
  onAccept,
}: {
  again: boolean;
  onAccept: (versions: Accepted) => void;
}) {
  const { t } = useTranslation();
  const [reading, setReading] = useState<LegalName | null>(null);
  const [agreed, setAgreed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [reading]);

  if (reading) {
    return (
      <section className="flex min-h-0 flex-1 flex-col gap-4">
        <h2 ref={heading} tabIndex={-1} className="font-display text-3xl">
          {t(`legal.${reading}`)}
        </h2>
        <div
          role="region"
          aria-label={t(`legal.${reading}`)}
          // Scrolls, so it must be reachable with the keyboard.
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto p-1"
        >
          <LegalText name={reading} />
        </div>
        <div>
          <Button onClick={() => setReading(null)}>{t('legal.back')}</Button>
        </div>
      </section>
    );
  }
  return (
    <section className="min-h-0 flex-1 space-y-6 overflow-y-auto p-1">
      <h2 ref={heading} tabIndex={-1} className="font-display text-3xl">
        {t(again ? 'legal.changedTitle' : 'legal.gateTitle')}
      </h2>
      <p className="text-soft">{t(again ? 'legal.changedLead' : 'legal.gateLead')}</p>
      <ul className="space-y-3">
        {NAMES.map((name) => (
          <li key={name}>
            {again && (
              <p lang="en" dir="ltr">
                {LEGAL[name].summary}
              </p>
            )}
            <LinkButton onClick={() => setReading(name)}>
              {t('legal.read', { name: t(`legal.${name}`) })}
            </LinkButton>
          </li>
        ))}
      </ul>
      <label className="flex min-h-6 items-start gap-3">
        <input
          type="checkbox"
          className="mt-0.5 size-5 shrink-0 accent-rose"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
        />
        <span>
          {t('legal.accept')} {t('legal.changes')}
        </span>
      </label>
      <Button
        main
        disabled={!agreed}
        onClick={() => onAccept({ terms: LEGAL.terms.version, privacy: LEGAL.privacy.version })}
      >
        {t('legal.continue')}
      </Button>
    </section>
  );
}
