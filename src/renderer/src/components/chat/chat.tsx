import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AiSettings, modelName, useAi } from '@/components/ai/ai-settings';
import { Button, Problem } from '@/components/ai/ui';
import { useLesson } from '@/lib/use-lesson';
import type { Speech } from '@/lib/use-speech';
import { Composer } from './composer';
import { LanguageMenus, type Pair } from './language-menus';
import { TurnView } from './turn-view';

/** The lesson: both languages, everything said so far, and where the learner types. */
export function Chat({
  pair,
  onPair,
  speech,
  onThinking,
}: {
  pair: Pair;
  onPair: (pair: Pair) => void;
  speech: Speech;
  onThinking: (thinking: boolean) => void;
}) {
  const { t } = useTranslation();
  const lesson = useLesson(pair.known, pair.learning, speech);
  const ai = useAi();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const log = useRef<HTMLDivElement>(null);

  const { turns } = lesson;
  const answering = turns.at(-1)?.answering ?? false;
  useEffect(() => onThinking(answering), [answering, onThinking]);
  useEffect(() => {
    const box = log.current;
    if (!box) return;
    const toEnd = () => box.scrollTo({ top: box.scrollHeight });
    toEnd();
    // Also when the window or something below it changes size.
    const watcher = new ResizeObserver(toEnd);
    watcher.observe(box);
    return () => watcher.disconnect();
  }, [turns]);

  const overview = ai.ai?.overview;
  const openSettings = () => setSettingsOpen(true);
  return (
    <>
      <div className="flex flex-wrap items-end gap-2">
        <LanguageMenus pair={pair} onPick={onPair} />
        <Button onClick={() => void lesson.startNew()}>{t('chat.new')}</Button>
      </div>
      <div
        ref={log}
        role="log"
        aria-label={t('chat.label')}
        // Scrolls, so it must be reachable with the keyboard.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto p-1"
      >
        <ol className="mt-auto space-y-4">
          {turns.map((turn, index) => (
            <TurnView
              key={turn.id}
              turn={turn}
              speaking={speech.line?.key ?? null}
              last={index === turns.length - 1}
              onRetry={() => void lesson.retry()}
              onSettings={openSettings}
            />
          ))}
        </ol>
        {answering && !speech.line && <p className="px-3 py-1 text-soft">{t('chat.thinking')}</p>}
      </div>
      {lesson.failed && <Problem>{t('chat.error')}</Problem>}
      {overview && !overview.chosen && (
        <div className="space-y-3 rounded-2xl border border-rose p-4">
          <p>{t(ai.ai?.settings.use_local ? 'chat.noLocal' : 'chat.connect')}</p>
          <Button main onClick={openSettings}>
            {t('ai.open')}
          </Button>
        </div>
      )}
      <Composer
        busy={answering || speech.line !== null}
        onSend={lesson.send}
        onStop={() => void lesson.stop()}
      />
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 text-sm text-soft">
          {overview?.chosen && (
            <>
              <p className="truncate">{t('ai.using', { model: modelName(overview) })}</p>
              {overview.runs && <p>{t(`ai.runs.${overview.runs}`)}</p>}
            </>
          )}
        </div>
        <Button onClick={openSettings}>{t('ai.settings')}</Button>
      </div>
      <AiSettings state={ai} open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
