import { useCallback, useEffect, useRef, useState } from 'react';
import type { Lesson, Turn } from '@shared/conversation';
import type { TaughtLanguage } from '@shared/languages';
import type { Speech } from './use-speech';

export const lineKey = (turn: Turn, index: number) => `${turn.id}-${index}`;

/**
 * The lesson in these two languages, as main has it. Main saves everything and sends every change
 * of a turn, so nothing here is guessed.
 */
export function useLesson(
  known: TaughtLanguage,
  learning: TaughtLanguage,
  { say, hush }: Pick<Speech, 'say' | 'hush'>,
) {
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [failed, setFailed] = useState(false);
  const lessonId = useRef<string | null>(null);
  /** How many lines of each turn she has said, or were there before. */
  const said = useRef(new Map<number, number>());

  const sayNew = useCallback(
    (turn: Turn) => {
      const from = said.current.get(turn.id) ?? 0;
      said.current.set(turn.id, turn.lines.length);
      const mood = turn.mood ?? 'warm';
      say(
        turn.lines
          .map(({ text, lang }, index) => ({ key: lineKey(turn, index), text, lang, mood }))
          .slice(from),
      );
    },
    [say],
  );

  const show = useCallback(
    (next: Lesson | null) => {
      hush();
      lessonId.current = next?.id ?? null;
      said.current = new Map(next?.turns.map((turn) => [turn.id, turn.lines.length]));
      setLesson(next);
      // She greets a learner who hasn't said anything yet. An older lesson simply continues.
      const [first, second] = next?.turns ?? [];
      if (first && !second && first.learnerText === null) {
        said.current.clear();
        sayNew(first);
      }
    },
    [hush, sayNew],
  );

  useEffect(
    () =>
      window.api.conversation.onTurn((turn) => {
        if (turn.lessonId !== lessonId.current) return;
        sayNew(turn);
        setLesson((current) => {
          if (current?.id !== turn.lessonId) return current;
          const at = current.turns.findIndex(({ id }) => id === turn.id);
          const turns = at === -1 ? [...current.turns, turn] : current.turns.with(at, turn);
          return { ...current, turns };
        });
      }),
    [sayNew],
  );

  useEffect(() => {
    let gone = false;
    window.api.conversation.open().then(
      (opened) => {
        if (gone) return;
        setFailed(false);
        show(opened);
      },
      () => {
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
    };
  }, [known, learning, show]);

  /** Runs something the learner asked for. False when it didn't work. */
  const attempt = useCallback(async (action: () => Promise<unknown>) => {
    try {
      await action();
      setFailed(false);
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  }, []);

  return {
    id: lesson?.id ?? null,
    turns: lesson?.turns ?? [],
    failed,
    send: (text: string, spoken: boolean) => {
      hush();
      return attempt(() => window.api.conversation.send({ text, spoken }));
    },
    retry: () => {
      hush();
      return attempt(() => window.api.conversation.retry());
    },
    stop: () => {
      hush();
      return attempt(() => window.api.conversation.stop());
    },
    startNew: () => attempt(async () => show(await window.api.conversation.startNew())),
  };
}
