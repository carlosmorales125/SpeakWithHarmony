import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  canTeach,
  costOf100Replies,
  isFree,
  problemsFor,
  sameModel,
  type ModelInfo,
  type ModelRef,
} from '@shared/models';
import type { Ai } from './ai-settings';
import { fieldClass } from './ui';

const SHOWN = 20;

/** Local models first, then the cheapest. Local ones that can't teach stay, with the reason. */
function offeredFrom({ overview }: Ai): ModelInfo[] {
  return [...overview.local.models, ...overview.openRouter.models]
    .filter((model) => model.provider === 'local' || canTeach(model))
    .sort(
      (a, b) =>
        Number(canTeach(b)) - Number(canTeach(a)) ||
        Number(b.provider === 'local') - Number(a.provider === 'local') ||
        (costOf100Replies(a) ?? 0) - (costOf100Replies(b) ?? 0) ||
        a.name.localeCompare(b.name),
    );
}

export function ModelSection({ ai, refresh }: { ai: Ai; refresh: () => Promise<void> }) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [search, setSearch] = useState('');
  /** Shown at once: reading everything again can take a while. */
  const [picking, setPicking] = useState<{ model: ModelRef | null } | null>(null);
  const { openRouter } = ai.overview;
  const automatic = picking ? picking.model === null : ai.overview.automatic;
  const chosen = picking ? picking.model : ai.overview.chosen;
  const offered = offeredFrom(ai);
  if (offered.length === 0 && openRouter.state !== 'unavailable') return null;

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = offered.filter((model) =>
    words.every((word) => `${model.name} ${model.id}`.toLowerCase().includes(word)),
  );
  const pick = (model: ModelRef | null) => {
    const mine = { model };
    setPicking(mine);
    void window.api.settings
      .set({ model })
      .then(refresh, refresh)
      .finally(() => setPicking((now) => (now === mine ? null : now)));
  };
  const dollars = new Intl.NumberFormat(i18n.language, {
    style: 'currency',
    currency: 'USD',
    maximumSignificantDigits: 2,
  });
  const price = (model: ModelInfo) => {
    if (model.provider === 'local') return t('ai.model.local');
    if (isFree(model)) return t('ai.model.free');
    return t('ai.model.cost', { cost: dollars.format(costOf100Replies(model) ?? 0) });
  };

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-3">
      <h3 id={`${id}-title`} className="text-xl font-semibold">
        {t('ai.model.title')}
      </h3>
      {openRouter.state === 'unavailable' && <p>{t('ai.model.offline')}</p>}
      {offered.length > SHOWN && (
        <label className="block space-y-1">
          <span className="font-semibold">{t('ai.model.search')}</span>
          <input
            type="search"
            className={fieldClass}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      )}
      <p role="status" className="text-soft">
        {matches.length > SHOWN && t('ai.model.shown', { shown: SHOWN, total: matches.length })}
      </p>
      <fieldset aria-labelledby={`${id}-title`}>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="radio"
            name={id}
            className="size-5 accent-rose"
            checked={automatic}
            onChange={() => pick(null)}
          />
          {t('ai.model.automatic')}
        </label>
        {matches.slice(0, SHOWN).map((model) => {
          const ref = { provider: model.provider, model: model.id };
          return (
            <label
              key={`${model.provider} ${model.id}`}
              className="flex items-start gap-3 border-t border-soft/30 py-3"
            >
              <input
                type="radio"
                name={id}
                className="mt-1 size-5 shrink-0 accent-rose"
                disabled={!canTeach(model)}
                checked={!automatic && sameModel(ref, chosen)}
                onChange={() => pick(ref)}
              />
              <span className="min-w-0">
                <span dir="auto" className="block font-semibold break-words">
                  {model.name}
                </span>
                <span className="block text-soft">{price(model)}</span>
                {problemsFor(model).map((problem) => (
                  <span key={problem} className="block">
                    {t(`ai.model.problem.${problem}`)}
                  </span>
                ))}
              </span>
            </label>
          );
        })}
      </fieldset>
    </section>
  );
}
