import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Activity } from '@shared/teaching';
import { LinkButton } from '@/components/ai/ui';

/** What the lesson is doing now and why, and a way to do something else. */
export function ActivityBar({ lesson }: { lesson: string | null }) {
  const { t } = useTranslation();
  const [activity, setActivity] = useState<Activity | null>(null);

  useEffect(() => window.api.teaching.onActivity(setActivity), []);
  useEffect(() => {
    let gone = false;
    if (lesson === null) return;
    window.api.teaching.activity().then(
      (current) => {
        if (!gone) setActivity(current);
      },
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [lesson]);

  if (!activity) return null;
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 text-sm">
      <p role="status">
        <span className="font-semibold">{t(`teaching.method.${activity.method}.name`)}</span>{' '}
        <span className="text-soft">{t(`teaching.reason.${activity.reason}`)}</span>
      </p>
      <LinkButton
        onClick={() => {
          window.api.teaching.change().then(setActivity, () => {});
        }}
      >
        {t('teaching.change')}
      </LinkButton>
    </div>
  );
}
