import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TaughtLanguage } from '@shared/languages';
import {
  classHours,
  GOALS,
  METHODS_FOR,
  type Method,
  type Preferences,
  type Progress,
} from '@shared/teaching';
import { Button, fieldClass, LinkButton, Problem } from '@/components/ai/ui';
import { nameIn } from '@/lib/languages';

/** What Harmony remembers: levels, words and which activities the learner likes. */
export function ProgressDialog({
  learning,
  known,
  open,
  onClose,
}: {
  learning: TaughtLanguage;
  known: TaughtLanguage;
  open: boolean;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [preferences, setPreferences] = useState<Preferences>({});
  const [sure, setSure] = useState(false);
  const [failed, setFailed] = useState(false);

  const show = (reading: Promise<Progress | null>) => {
    reading.then(
      (next) => {
        setProgress(next);
        setFailed(false);
      },
      () => setFailed(true),
    );
  };
  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    show(window.api.teaching.progress());
    window.api.settings.get().then(
      (settings) => setPreferences(settings.method_preferences),
      () => setFailed(true),
    );
  }, [open]);

  const prefer = (method: Method, value: string) => {
    const next: Preferences = { ...preferences };
    if (value === 'more' || value === 'less') next[method] = value;
    else delete next[method];
    setPreferences(next);
    window.api.settings.set({ method_preferences: next }).then(
      () => setFailed(false),
      () => setFailed(true),
    );
  };

  const language = nameIn(i18n.language, learning);
  const hours = known === 'en' ? classHours(learning) : null;
  const number = (value: number) => value.toLocaleString(i18n.language);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      onClose={() => {
        setSure(false);
        onClose();
      }}
      className="m-auto max-h-[90dvh] w-[min(44rem,92vw)] overflow-y-auto rounded-3xl border border-soft bg-wood p-8 text-ink backdrop:bg-deep/80"
    >
      {open && (
        <div className="space-y-8">
          <header className="space-y-2">
            <div className="flex items-start justify-between gap-4">
              <h2 id={`${id}-title`} className="font-display text-3xl">
                {t('progress.title', { language })}
              </h2>
              <Button onClick={() => dialog.current?.close()}>{t('ai.close')}</Button>
            </div>
            <p className="text-soft">{t('progress.lead')}</p>
          </header>
          {failed && <Problem>{t('ai.loadError')}</Problem>}
          {progress && (
            <>
              <section className="space-y-3">
                <h3 className="font-display text-2xl">{t('progress.levels')}</h3>
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {progress.skills.map(({ skill, level }) => (
                    <div key={skill} className="rounded-2xl bg-deep p-3">
                      <dt className="text-soft">{t(`progress.skill.${skill}`)}</dt>
                      <dd className="text-2xl font-semibold">{level ?? t('progress.unknown')}</dd>
                    </div>
                  ))}
                </dl>
                <p className="text-soft">{t('progress.estimate')}</p>
                <p>
                  {t('progress.time', {
                    hours: number(Math.round(progress.minutes / 6) / 10),
                  })}{' '}
                  {hours
                    ? t('progress.path', { language, hours: number(hours) })
                    : t('progress.pathAny')}
                </p>
              </section>
              <section className="space-y-3">
                <h3 className="font-display text-2xl">{t('progress.words')}</h3>
                {progress.total === 0 ? (
                  <p className="text-soft">{t('progress.noWords')}</p>
                ) : (
                  <>
                    <p>
                      {t('progress.counts', {
                        total: number(progress.total),
                        due: number(progress.due),
                        lasting: number(progress.lasting),
                      })}
                    </p>
                    <ul className="divide-y divide-soft/30">
                      {progress.items.map(({ id: item, text, meaning, due }) => (
                        <li key={item} className="flex items-center justify-between gap-4 py-2">
                          <div className="min-w-0 break-words">
                            <p lang={learning} dir="auto" className="font-semibold">
                              {text}
                            </p>
                            <p lang={known} dir="auto" className="text-soft">
                              {meaning}
                            </p>
                            {due && <p className="text-sm text-soft">{t('progress.due')}</p>}
                          </div>
                          <LinkButton
                            aria-label={t('progress.forgetWord', { word: text })}
                            onClick={() => show(window.api.teaching.forgetItem(item))}
                          >
                            {t('progress.forget')}
                          </LinkButton>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
              <section className="space-y-3">
                <h3 className="font-display text-2xl">{t('progress.methods')}</h3>
                <p className="text-soft">{t('progress.methodsLead')}</p>
                {GOALS.map((goal) => (
                  <fieldset key={goal} className="space-y-2">
                    <legend className="font-semibold">{t(`teaching.goal.${goal}`)}</legend>
                    {METHODS_FOR[goal].map((method) => (
                      <label key={method} className="flex items-center justify-between gap-4">
                        <span>
                          {t(`teaching.method.${method}.name`)}
                          <span className="block text-sm text-soft">
                            {t(`teaching.method.${method}.about`)}
                          </span>
                        </span>
                        <span className="w-36 shrink-0">
                          <select
                            className={fieldClass}
                            value={preferences[method] ?? 'usual'}
                            onChange={(event) => prefer(method, event.target.value)}
                          >
                            {(['more', 'usual', 'less'] as const).map((value) => (
                              <option key={value} value={value}>
                                {t(`progress.prefer.${value}`)}
                              </option>
                            ))}
                          </select>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                ))}
              </section>
              <section className="space-y-3">
                {sure ? (
                  <div className="space-y-3 rounded-2xl border border-rose p-4">
                    <p>{t('progress.sure', { language })}</p>
                    <div className="flex gap-2">
                      <Button
                        main
                        onClick={() => {
                          setSure(false);
                          show(window.api.teaching.forgetAll());
                        }}
                      >
                        {t('progress.yes')}
                      </Button>
                      <Button onClick={() => setSure(false)}>{t('progress.no')}</Button>
                    </div>
                  </div>
                ) : (
                  <Button onClick={() => setSure(true)}>{t('progress.forgetAll')}</Button>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
