import { useCallback, useMemo, useState } from 'react';
import type { ReplyMood } from '@shared/conversation';

export interface SpokenLine {
  /** Which line on the screen this is. */
  key: string;
  text: string;
  mood: ReplyMood;
}

/** What Harmony still has to say, one line after another. */
export function useSpeech() {
  const [queue, setQueue] = useState<SpokenLine[]>([]);
  const say = useCallback((lines: SpokenLine[]) => {
    if (lines.length > 0) setQueue((waiting) => [...waiting, ...lines]);
  }, []);
  /** The first line was said. */
  const next = useCallback(() => setQueue((waiting) => waiting.slice(1)), []);
  const hush = useCallback(() => setQueue([]), []);
  const line = queue[0] ?? null;
  return useMemo(() => ({ line, say, next, hush }), [line, say, next, hush]);
}
export type Speech = ReturnType<typeof useSpeech>;
