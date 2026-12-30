import { useTranslation } from 'react-i18next';
import type { Problem, Turn } from '@shared/conversation';
import { Button } from '@/components/ai/ui';
import { lineKey } from '@/lib/use-lesson';

/** What the learner can only put right in the AI settings. */
const IN_SETTINGS: Problem[] = [
  ...(['no_model', 'bad_key', 'no_credits', 'model_missing'] as const),
  ...(['data_policy', 'daily_limit', 'local_offline'] as const),
];

/** What the learner typed, what Harmony said, and why there is no more. */
export function TurnView({
  turn,
  speaking,
  last,
  onRetry,
  onSettings,
}: {
  turn: Turn;
  /** The line her lips are saying. */
  speaking: string | null;
  last: boolean;
  onRetry: () => void;
  onSettings: () => void;
}) {
  const { t } = useTranslation();
  const { learnerText, lines, problem } = turn;
  return (
    <li className="space-y-1">
      {learnerText !== null && (
        <p
          dir="auto"
          className="ms-auto w-fit max-w-[85%] rounded-2xl rounded-ee-sm bg-rose px-4 py-2 break-words whitespace-pre-wrap text-deep"
        >
          {learnerText}
        </p>
      )}
      {lines.map(({ lang, text, translation }, index) => {
        const key = lineKey(turn, index);
        return (
          <div
            key={key}
            data-speaking={key === speaking}
            className="rounded-xl px-3 py-1.5 break-words data-[speaking=true]:bg-deep"
          >
            <p lang={lang} dir="auto" className="text-xl">
              {text}
            </p>
            {translation && (
              <p dir="auto" className="text-soft">
                {translation}
              </p>
            )}
          </div>
        );
      })}
      {problem && (
        <div className="space-y-2 px-3 py-1">
          <p className="text-soft">{t(`chat.problem.${problem}`)}</p>
          {last && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={onRetry}>{t('chat.retry')}</Button>
              {IN_SETTINGS.includes(problem) && (
                <Button onClick={onSettings}>{t('ai.settings')}</Button>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
