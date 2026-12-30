import { useTranslation } from 'react-i18next';
import { MAX_MESSAGE_LENGTH } from '@shared/conversation';
import { Button, fieldClass, Problem } from '@/components/ai/ui';
import type { Draft } from '@/lib/use-draft';
import type { Listening } from '@/lib/use-listening';

/** Where the learner types or talks. Enter sends, and Shift+Enter starts a new line. */
export function Composer({
  draft,
  listening,
  busy,
  onStop,
}: {
  draft: Draft;
  listening: Listening;
  /** She is answering or still speaking. */
  busy: boolean;
  onStop: () => void;
}) {
  const { t } = useTranslation();
  const { state, speaking, meter, problem } = listening;
  const hint = draft.waiting ? 'voice.heard' : speaking ? 'voice.hears' : 'voice.listening';
  return (
    <div className="space-y-2">
      {problem && <Problem>{t(`voice.problem.${problem}`)}</Problem>}
      {state !== 'off' && (
        <div className="flex items-center gap-3 px-1 text-soft">
          <p role="status">{t(state === 'starting' ? 'voice.starting' : hint)}</p>
          <meter ref={meter} aria-label={t('voice.level')} className="h-2 flex-1" value={0} />
        </div>
      )}
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void draft.send();
        }}
      >
        <textarea
          aria-label={t('chat.message')}
          placeholder={t('chat.placeholder')}
          value={draft.text}
          dir="auto"
          rows={1}
          maxLength={MAX_MESSAGE_LENGTH}
          className={`field-sizing-content max-h-40 resize-none py-2.5 ${fieldClass}`}
          onPointerDown={draft.hold}
          onChange={(event) => draft.edit(event.target.value)}
          onKeyDown={(event) => {
            // While someone picks Japanese or Korean characters, Enter belongs to that menu.
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) {
              draft.hold();
              return;
            }
            event.preventDefault();
            void draft.send();
          }}
        />
        <Button
          aria-pressed={state !== 'off'}
          onClick={() => (state === 'off' ? void listening.start() : listening.stop())}
        >
          {t(state === 'off' ? 'voice.talk' : 'voice.stopListening')}
        </Button>
        {busy && <Button onClick={onStop}>{t('chat.stop')}</Button>}
        <Button main type="submit" disabled={!draft.text.trim() || draft.sending}>
          {t('chat.send')}
        </Button>
      </form>
    </div>
  );
}
