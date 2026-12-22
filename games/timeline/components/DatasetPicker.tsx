'use client';

import { useId, useState, useTransition } from 'react';

import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import { listDatasets } from '@/games/timeline/server/actions/list-datasets';
import {
  parseListDatasetsResponse,
  type CatalogErrorCode,
  type ListDatasetsResponse,
} from '@/games/timeline/validators/catalog';
import type { ActiveLocale } from '@/shared/domain/locale';
import { useGameT } from '@/shared/i18n/GameI18nProvider';
import { format } from '@/shared/i18n/format';
import { plural } from '@/shared/i18n/plural';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/Button';

export interface DatasetPickerProps {
  locale: ActiveLocale;
  initialResult: ListDatasetsResponse;
}

const ERROR_KEY: Record<CatalogErrorCode, keyof TimelineDictionary['errors']> = {
  BAD_INPUT: 'invalidRequest',
  NOT_AVAILABLE: 'datasetUnavailable',
  INVALID_DATA: 'datasetInvalid',
  READ_FAILED: 'loadFailed',
};

function asResponse(value: unknown): ListDatasetsResponse {
  return parseListDatasetsResponse(value) ?? { ok: false, code: 'INVALID_DATA' };
}

export function DatasetPicker({ locale, initialResult }: DatasetPickerProps) {
  const t = useGameT<TimelineDictionary>();
  const groupName = useId();
  const [result, setResult] = useState<ListDatasetsResponse>(() =>
    asResponse(initialResult),
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const data = result.ok ? result.data : null;
  const activeSlug =
    selected && data?.some((dataset) => dataset.slug === selected)
      ? selected
      : (data?.[0]?.slug ?? null);

  const retry = () => {
    startTransition(async () => {
      let next: ListDatasetsResponse;
      try {
        next = asResponse(await listDatasets(locale));
      } catch {
        next = { ok: false, code: 'READ_FAILED' };
      }
      setResult(next);
    });
  };

  const retryButton = (
    <Button variant="secondary" onClick={retry} loading={pending}>
      {t.retry}
    </Button>
  );

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 md:px-6 md:py-10">
      <p className="sr-only" aria-live="polite">
        {pending ? t.loading : ''}
      </p>

      <header className="flex flex-col gap-2">
        <h2 className="text-2xl font-extrabold tracking-tight text-fg md:text-3xl">
          {t.catalog.title}
        </h2>
        <p className="max-w-2xl text-base text-fg-muted">{t.catalog.lead}</p>
      </header>

      {result.ok ? (
        result.data.length === 0 ? (
          <div
            role="status"
            className="flex flex-col items-center gap-4 rounded-card border border-border bg-surface p-6 text-center shadow-card"
          >
            <p className="text-lg font-semibold text-fg">{t.empty.datasets}</p>
            {retryButton}
          </div>
        ) : (
          <fieldset
            className="flex min-w-0 flex-col gap-4"
            aria-busy={pending || undefined}
          >
            <legend className="text-sm font-semibold text-fg-muted">
              {t.catalog.select}
            </legend>
            <div className="grid gap-3 md:grid-cols-2">
              {result.data.map((dataset) => {
                const checked = dataset.slug === activeSlug;
                return (
                  <label
                    key={dataset.slug}
                    className={cn(
                      'flex cursor-pointer flex-col gap-2 rounded-card border bg-surface p-4 shadow-card focus-within:ring-2 focus-within:ring-ring',
                      checked ? 'border-primary' : 'border-border',
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type="radio"
                        name={groupName}
                        value={dataset.slug}
                        checked={checked}
                        onChange={() => setSelected(dataset.slug)}
                        className="size-5 shrink-0 accent-primary"
                      />
                      <span className="text-lg font-bold text-fg">
                        {t.dataset[dataset.slug]}
                      </span>
                    </span>
                    <span className="ps-8 text-sm font-semibold text-fg-muted">
                      {format(plural(locale, t.events, dataset.count), {
                        count: dataset.count,
                      })}
                    </span>
                    <span className="ps-8 text-sm text-fg-muted">
                      {format(t.catalog.language, {
                        language: t.languages[dataset.contentLocale],
                      })}
                    </span>
                    {locale === 'en' && dataset.contentLocale === 'ru' ? (
                      <span className="ps-8 text-sm font-semibold text-fg">
                        {t.catalog.russianFallback}
                      </span>
                    ) : null}
                  </label>
                );
              })}
            </div>
          </fieldset>
        )
      ) : (
        <div
          role="alert"
          className="flex flex-col items-center gap-2 rounded-card border border-border bg-surface p-6 text-center shadow-card"
        >
          <p className="text-lg font-semibold text-fg">{t.catalog.errorTitle}</p>
          <p className="text-sm text-fg-muted">{t.errors[ERROR_KEY[result.code]]}</p>
          <div className="mt-2">{retryButton}</div>
        </div>
      )}
    </section>
  );
}
