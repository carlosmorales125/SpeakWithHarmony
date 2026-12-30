import { useEffect, useRef, type ReactNode } from 'react';
import type { TaughtLanguage } from '@shared/languages';
import { LANGUAGES } from '@/lib/languages';

/** One of the two questions on first open. Every language is written in its own name. */
export function LanguageQuestion({
  question,
  questionLanguage,
  suggested = null,
  without = null,
  onPick,
  children,
}: {
  question: string;
  questionLanguage: TaughtLanguage;
  /** Shown first. */
  suggested?: TaughtLanguage | null;
  without?: TaughtLanguage | null;
  onPick: (language: TaughtLanguage) => void;
  children?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // The question changes without a new page, so a screen reader needs to be taken there.
  useEffect(() => heading.current?.focus(), [question]);

  const options = LANGUAGES.filter(({ code }) => code !== without).sort(
    (a, b) => Number(b.code === suggested) - Number(a.code === suggested),
  );
  return (
    <section className="flex min-h-0 flex-col gap-5">
      <div className="flex items-center gap-4">
        {children}
        <h2
          ref={heading}
          tabIndex={-1}
          lang={questionLanguage}
          dir="auto"
          className="font-display text-3xl outline-none"
        >
          {question}
        </h2>
      </div>
      <ul className="grid grid-cols-2 gap-2 overflow-y-auto p-1 xl:grid-cols-3">
        {options.map(({ code, name }) => (
          <li key={code}>
            <button
              type="button"
              lang={code}
              onClick={() => onPick(code)}
              className={`min-h-11 w-full rounded-xl border px-3 text-lg hover:bg-rose hover:text-deep ${
                code === suggested ? 'border-rose bg-deep font-semibold' : 'border-soft/40'
              }`}
            >
              {name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
