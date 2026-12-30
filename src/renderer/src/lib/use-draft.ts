import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_MESSAGE_LENGTH } from '@shared/conversation';

/** How long someone has to change what Harmony heard before it is sent. */
export const SEND_AFTER_MS = 2_000;

/** What the learner is about to send, typed or said. What was said sends itself after a moment. */
export function useDraft(onSend: (text: string) => Promise<boolean>) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  /** It holds something Harmony heard and is about to be sent. */
  const [waiting, setWaiting] = useState(false);
  const busy = useRef(false);
  const latest = useRef(onSend);
  useEffect(() => {
    latest.current = onSend;
  }, [onSend]);

  const send = useCallback(async () => {
    const message = text.trim();
    if (!message || busy.current) return;
    busy.current = true;
    setSending(true);
    setWaiting(false);
    // Something typed or said in the meantime stays.
    if (await latest.current(message)) {
      setText((now) => (now.startsWith(text) ? now.slice(text.length).trimStart() : now));
    }
    busy.current = false;
    setSending(false);
  }, [text]);

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => void send(), SEND_AFTER_MS);
    return () => clearTimeout(timer);
  }, [waiting, send]);

  /** Anything the learner does with the text keeps it from being sent by itself. */
  const hold = useCallback(() => setWaiting(false), []);
  const edit = useCallback((next: string) => {
    setWaiting(false);
    setText(next);
  }, []);
  const hear = useCallback((said: string) => {
    setText((now) => `${now.trimEnd()} ${said}`.trim().slice(0, MAX_MESSAGE_LENGTH));
    setWaiting(true);
  }, []);
  return { text, sending, waiting, edit, hold, hear, send };
}
export type Draft = ReturnType<typeof useDraft>;
