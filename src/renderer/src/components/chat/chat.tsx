import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AiSettings, modelName, useAi } from '@/components/ai/ai-settings';
import { Button, Problem } from '@/components/ai/ui';
import { About } from '@/components/about/about';
import { UpdateNote } from '@/components/about/updates';
import { ActivityBar } from '@/components/teaching/activity-bar';
import { ProgressDialog } from '@/components/teaching/progress';
import { VoiceSettings } from '@/components/voice/voice-settings';
import { useDraft } from '@/lib/use-draft';
import { useLesson } from '@/lib/use-lesson';
import { useListening } from '@/lib/use-listening';
import type { Speech } from '@/lib/use-speech';
import { useVoice } from '@/lib/use-voice';
import { isEcho } from '@/voice/echo';
import { Composer } from './composer';
import { LanguageMenus, type Pair } from './language-menus';
import { TurnView } from './turn-view';

/** Longer than hearing what someone said takes. Then she goes on speaking. */
const HEARING_TIMEOUT_MS = 6_000;

/** The lesson: both languages, everything said so far, and where the learner types or talks. */
export function Chat({
  pair,
  onPair,
  speech,
  onWaiting,
}: {
  pair: Pair;
  onPair: (pair: Pair) => void;
  speech: Speech;
  onWaiting: (waiting: 'idle' | 'thinking' | 'listening') => void;
}) {
  const { t } = useTranslation();
  const lesson = useLesson(pair.known, pair.learning, speech);
  const ai = useAi();
  const voice = useVoice();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const log = useRef<HTMLDivElement>(null);

  const { turns } = lesson;
  const answering = turns.at(-1)?.answering ?? false;
  const draft = useDraft(lesson.send);

  // Someone who starts talking while she speaks makes her pause. She stops once they really said
  // something, and goes on after a cough or her own voice from the speakers.
  const { line, setPaused, hush } = speech;
  const { pause, resume, hear } = draft;
  const interrupted = useRef<string | null>(null);
  const goOn = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onActivity = useCallback(
    (speaking: boolean) => {
      clearTimeout(goOn.current);
      if (!speaking) {
        goOn.current = setTimeout(() => {
          interrupted.current = null;
          setPaused(false);
          resume();
        }, HEARING_TIMEOUT_MS);
        return;
      }
      pause();
      interrupted.current = line?.text ?? null;
      if (line) setPaused(true);
    },
    [line, setPaused, pause, resume],
  );
  const onHeard = useCallback(
    (text: string) => {
      clearTimeout(goOn.current);
      const during = interrupted.current;
      interrupted.current = null;
      if (!text || (during !== null && isEcho(text, during))) {
        setPaused(false);
        resume();
        return;
      }
      hush();
      hear(text);
    },
    [setPaused, hush, hear, resume],
  );
  const openVoice = useCallback(() => setVoiceOpen(true), []);
  const listening = useListening({ onMissing: openVoice, onActivity, onHeard });
  const { state: ears, stop: stopListening } = listening;
  // Someone who turns the microphone off is done, also when they were still making a sound.
  useEffect(() => {
    if (ears === 'off') resume();
  }, [ears, resume]);
  // She listens for the two languages of this lesson.
  useEffect(() => stopListening, [pair.known, pair.learning, stopListening]);
  useEffect(() => () => clearTimeout(goOn.current), []);

  const waiting = answering ? 'thinking' : ears === 'on' ? 'listening' : 'idle';
  useEffect(() => onWaiting(waiting), [waiting, onWaiting]);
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
      <UpdateNote />
      <ActivityBar lesson={lesson.id} />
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
      {voice.status?.speaking.state !== 'ready' && voice.status && voice.settings?.voice_on && (
        <div className="space-y-3 rounded-2xl border border-soft p-4">
          <p>{t('voice.offer.text')}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={openVoice}>{t('voice.offer.open')}</Button>
            <Button onClick={() => voice.change({ voice_on: false })}>{t('voice.offer.no')}</Button>
          </div>
        </div>
      )}
      <Composer
        draft={draft}
        listening={listening}
        busy={answering || speech.line !== null}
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
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => setProgressOpen(true)}>{t('progress.open')}</Button>
          <Button onClick={openVoice}>{t('voice.settings')}</Button>
          <Button onClick={openSettings}>{t('ai.settings')}</Button>
          <Button onClick={() => setAboutOpen(true)}>{t('about.open')}</Button>
        </div>
      </div>
      <About open={aboutOpen} onClose={() => setAboutOpen(false)} />
      <ProgressDialog {...pair} open={progressOpen} onClose={() => setProgressOpen(false)} />
      <VoiceSettings voice={voice} open={voiceOpen} onClose={() => setVoiceOpen(false)} />
      <AiSettings state={ai} open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
