import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { TaughtLanguage } from '@shared/languages';
import { fieldClass } from '@/components/ai/ui';
import { LANGUAGES } from '@/lib/languages';

export interface Pair {
  known: TaughtLanguage;
  learning: TaughtLanguage;
}

/** One menu. The language picked in the other one is left out. */
function Menu({
  label,
  value,
  without,
  onPick,
}: {
  label: string;
  value: TaughtLanguage;
  without: TaughtLanguage;
  onPick: (language: TaughtLanguage) => void;
}) {
  const id = useId();
  return (
    <div className="min-w-32 flex-1">
      <label htmlFor={id} className="text-sm text-soft">
        {label}
      </label>
      <select
        id={id}
        value={value}
        className={fieldClass}
        onChange={(event) => onPick(event.target.value as TaughtLanguage)}
      >
        {LANGUAGES.filter(({ code }) => code !== without).map(({ code, name }) => (
          <option key={code} value={code} lang={code}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}

export function LanguageMenus({ pair, onPick }: { pair: Pair; onPick: (pair: Pair) => void }) {
  const { t } = useTranslation();
  const { known, learning } = pair;
  return (
    <>
      <Menu
        label={t('languages.speak')}
        value={known}
        without={learning}
        onPick={(next) => onPick({ known: next, learning })}
      />
      <Menu
        label={t('languages.learning')}
        value={learning}
        without={known}
        onPick={(next) => onPick({ known, learning: next })}
      />
    </>
  );
}
