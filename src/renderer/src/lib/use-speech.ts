import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReplyMood } from '@shared/conversation';
import type { TaughtLanguage } from '@shared/languages';
import type { Sound } from '@shared/voice';

export interface SpokenLine {
  /** Which line on the screen this is. */
  key: string;
  text: string;
  lang: TaughtLanguage;
  mood: ReplyMood;
}

/** How many lines are made ahead, so there is no wait between them. */
const AHEAD = 2;

/** What Harmony still has to say, one line after another. */
export function useSpeech() {
  const [queue, setQueue] = useState<SpokenLine[]>([]);
  const [paused, setPaused] = useState(false);
  const sounds = useRef(new Map<SpokenLine, Promise<Sound>>());

  /** Null when she is muted or has no voice. Then her lips move without sound. */
  const soundOf = useCallback((line: SpokenLine): Promise<Sound> => {
    const known = sounds.current.get(line);
    if (known) return known;
    const { text, lang } = line;
    const sound = window.api.voice.speak({ text, lang }).catch(() => null);
    sounds.current.set(line, sound);
    return sound;
  }, []);
  useEffect(() => {
    for (const line of sounds.current.keys()) {
      if (!queue.includes(line)) sounds.current.delete(line);
    }
    for (const line of queue.slice(0, AHEAD)) void soundOf(line);
  }, [queue, soundOf]);

  const say = useCallback((lines: SpokenLine[]) => {
    if (lines.length > 0) setQueue((waiting) => [...waiting, ...lines]);
  }, []);
  /** The first line was said. */
  const next = useCallback(() => setQueue((waiting) => waiting.slice(1)), []);
  const hush = useCallback(() => {
    setQueue([]);
    setPaused(false);
  }, []);
  const line = queue[0] ?? null;
  return useMemo(
    () => ({ line, paused, soundOf, say, next, hush, setPaused }),
    [line, paused, soundOf, say, next, hush],
  );
}
export type Speech = ReturnType<typeof useSpeech>;
