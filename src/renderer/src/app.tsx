import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TaughtLanguage } from '@shared/languages';
import type { Settings } from '@shared/settings';
import { Button, Problem } from '@/components/ai/ui';
import { Chat } from '@/components/chat/chat';
import { HarmonyFace } from '@/components/harmony-face';
import { accepted, LegalGate } from '@/components/about/legal-gate';
import { LanguageQuestion } from '@/components/language-question';
import { Setup } from '@/components/setup/setup';
import { StorageNotice } from '@/components/storage-notice';
import { showIn } from '@/i18n';
import { useSpeech } from '@/lib/use-speech';
import questions from '@/locales/questions.json';

type Saved = Pick<
  Settings,
  'known_language' | 'learning_language' | 'setup_done' | 'legal_accepted'
>;

export function App() {
  const { t } = useTranslation();
  const speech = useSpeech();
  const [waiting, setWaiting] = useState<'idle' | 'thinking' | 'listening'>('idle');
  const [languages, setLanguages] = useState<Saved | null>(null);
  const [suggested, setSuggested] = useState<TaughtLanguage | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    Promise.all([window.api.settings.get(), window.api.app.status()]).then(
      async ([settings, { systemLanguage }]) => {
        setSuggested(systemLanguage);
        await showIn(settings.known_language ?? systemLanguage ?? 'en');
        setLanguages(settings);
      },
      () => setFailed(true),
    );
  }, []);

  /** Shown only once it is saved, because main opens the lesson from the saved languages. */
  const save = (next: Partial<Saved>) => {
    window.api.settings.set(next).then(
      async (settings) => {
        setFailed(false);
        await showIn(settings.known_language ?? suggested ?? 'en');
        setLanguages(settings);
      },
      () => setFailed(true),
    );
  };

  const agreed = languages !== null && accepted(languages.legal_accepted);
  const { known_language: known = null, learning_language: learning = null } = languages ?? {};
  return (
    <main className="grid h-dvh grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-center gap-10 p-8">
      <div className="flex justify-center">
        <HarmonyFace speech={speech} waiting={waiting} />
      </div>
      <div className="flex h-full min-h-0 flex-col gap-4">
        <h1 className="font-display text-4xl">{t('home.title')}</h1>
        <StorageNotice />
        {failed && <Problem>{t('home.error')}</Problem>}
        {languages && !known && (
          <LanguageQuestion
            question={questions[suggested ?? 'en'].speak}
            questionLanguage={suggested ?? 'en'}
            suggested={suggested}
            // Only when the other one was chosen first.
            without={learning}
            onPick={(language) => save({ known_language: language })}
          />
        )}
        {known && !learning && (
          <LanguageQuestion
            question={questions[known].learn}
            questionLanguage={known}
            without={known}
            onPick={(language) => save({ learning_language: language })}
          >
            <Button onClick={() => save({ known_language: null })}>{t('languages.back')}</Button>
          </LanguageQuestion>
        )}
        {known && learning && !agreed && (
          <LegalGate
            again={languages?.legal_accepted !== null}
            onAccept={(legal_accepted) => save({ legal_accepted })}
          />
        )}
        {known && learning && agreed && !languages.setup_done && (
          <Setup onDone={() => save({ setup_done: true })} />
        )}
        {known && learning && agreed && languages.setup_done && (
          <Chat
            pair={{ known, learning }}
            onPair={(pair) =>
              save({ known_language: pair.known, learning_language: pair.learning })
            }
            speech={speech}
            onWaiting={setWaiting}
          />
        )}
      </div>
    </main>
  );
}
