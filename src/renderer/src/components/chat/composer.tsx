import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MAX_MESSAGE_LENGTH } from '@shared/conversation';
import { Button, fieldClass } from '@/components/ai/ui';

/** Where the learner types. Enter sends, and Shift+Enter starts a new line. */
export function Composer({
  busy,
  onSend,
  onStop,
}: {
  /** She is answering or still speaking. */
  busy: boolean;
  /** False when it wasn't sent, so the words stay. */
  onSend: (text: string) => Promise<boolean>;
  onStop: () => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const send = async () => {
    const message = text.trim();
    if (!message || sending) return;
    setSending(true);
    // Something typed in the meantime stays.
    if (await onSend(message)) setText((now) => (now === text ? '' : now));
    setSending(false);
  };

  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <textarea
        aria-label={t('chat.message')}
        placeholder={t('chat.placeholder')}
        value={text}
        dir="auto"
        rows={1}
        maxLength={MAX_MESSAGE_LENGTH}
        className={`field-sizing-content max-h-40 resize-none py-2.5 ${fieldClass}`}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          // While someone picks Japanese or Korean characters, Enter belongs to that menu.
          if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          void send();
        }}
      />
      {busy && <Button onClick={onStop}>{t('chat.stop')}</Button>}
      <Button main type="submit" disabled={!text.trim() || sending}>
        {t('chat.send')}
      </Button>
    </form>
  );
}
