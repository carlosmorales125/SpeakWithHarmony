import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AiSettings } from '@/components/ai/ai-settings';
import { HarmonyFace } from '@/components/harmony-face';
import { StorageNotice } from '@/components/storage-notice';

export function App() {
  const { t } = useTranslation();
  const [line, setLine] = useState<string | null>(null);
  const [greeted, setGreeted] = useState(false);
  const said = useCallback(() => setLine(null), []);

  return (
    <main className="grid h-dvh grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-center gap-12 p-8">
      <div className="flex justify-center">
        <HarmonyFace line={line} onSaid={said} />
      </div>
      <div className="max-w-md space-y-6">
        <h1 className="font-display text-6xl">{t('home.title')}</h1>
        <p className="text-xl text-soft">{t('home.lead')}</p>
        <button
          type="button"
          className="min-h-14 rounded-full bg-rose px-8 text-lg font-semibold text-deep hover:bg-rose-bright"
          onClick={() => {
            setGreeted(true);
            setLine(t('home.greeting'));
          }}
        >
          {t('home.hello')}
        </button>
        <p aria-live="polite" className="min-h-8 text-2xl">
          {greeted && t('home.greeting')}
        </p>
        <p className="text-soft">{t('home.soon')}</p>
        <AiSettings />
        <StorageNotice />
      </div>
    </main>
  );
}
