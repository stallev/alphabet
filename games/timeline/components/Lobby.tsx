'use client';

import { useId, useState, useTransition, type KeyboardEvent } from 'react';
import { useStore } from 'zustand';

import { Options } from '@/games/timeline/components/Options';
import {
  DEFAULT_PROGRAM,
  Program,
  blockQuestionCount,
  programIsValid,
  programQuestionTotal,
  type ProgramBlockDraft,
} from '@/games/timeline/components/Program';
import { MAX_TEAMS, TeamFields, teamNamesValid } from '@/games/timeline/components/TeamFields';
import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import type { ErrorLimit, SecondsLimit } from '@/games/timeline/logic/types';
import { listDatasets } from '@/games/timeline/server/actions/list-datasets';
import type { TimelineStore } from '@/games/timeline/store';
import { usePreparation, type PreparationFailure } from '@/games/timeline/usePreparation';
import {
  parseListDatasetsResponse,
  type CatalogErrorCode,
  type ListDatasetsResponse,
} from '@/games/timeline/validators/catalog';
import { validateConfig } from '@/games/timeline/validators/config';
import type { ActiveLocale } from '@/shared/domain/locale';
import { SettingsPanel } from '@/shared/game-kit/SettingsPanel';
import { useGameT } from '@/shared/i18n/GameI18nProvider';
import { format } from '@/shared/i18n/format';
import { plural } from '@/shared/i18n/plural';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/Button';

/**
 * Лобби партии, §1.1 UI и §1.2 клиента: программа слева, настройки справа,
 * одна кнопка запуска после сводки. Неудачная подготовка сохраняет ввод.
 */

const ERROR_KEY: Record<CatalogErrorCode, keyof TimelineDictionary['errors']> = {
  BAD_INPUT: 'invalidRequest',
  NOT_AVAILABLE: 'datasetUnavailable',
  INVALID_DATA: 'datasetInvalid',
  READ_FAILED: 'loadFailed',
};

function asResponse(value: unknown): ListDatasetsResponse {
  return parseListDatasetsResponse(value) ?? { ok: false, code: 'INVALID_DATA' };
}

interface DatasetFieldProps {
  catalog: ListDatasetsResponse;
  activeSlug: string | null;
  locale: ActiveLocale;
  retrying: boolean;
  onSelect: (slug: string) => void;
  onRetry: () => void;
}

function DatasetField({
  catalog,
  activeSlug,
  locale,
  retrying,
  onSelect,
  onRetry,
}: DatasetFieldProps) {
  const t = useGameT<TimelineDictionary>();
  const groupName = useId();

  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="text-base font-bold text-fg">{t.lobby.datasetTitle}</legend>
      {catalog.ok ? (
        catalog.data.length === 0 ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-fg-muted">{t.empty.datasets}</p>
            <Button variant="secondary" size="sm" onClick={onRetry} loading={retrying}>
              {t.retry}
            </Button>
          </div>
        ) : (
          <div className="grid gap-2">
            {catalog.data.map((dataset) => {
              const checked = dataset.slug === activeSlug;
              return (
                <label
                  key={dataset.slug}
                  className={cn(
                    'flex cursor-pointer flex-col gap-1 rounded-ctl border p-3 focus-within:ring-2 focus-within:ring-ring',
                    checked ? 'border-primary bg-primary/5' : 'border-border bg-surface',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={groupName}
                      value={dataset.slug}
                      checked={checked}
                      onChange={() => onSelect(dataset.slug)}
                      className="size-4 shrink-0 accent-primary"
                    />
                    <span className="text-base font-bold text-fg">
                      {t.dataset[dataset.slug]}
                    </span>
                  </span>
                  <span className="ps-6 text-sm text-fg-muted">
                    {format(plural(locale, t.events, dataset.count), {
                      count: dataset.count,
                    })}{' '}
                    · {format(t.catalog.language, { language: t.languages[dataset.contentLocale] })}
                  </span>
                  {locale === 'en' && dataset.contentLocale === 'ru' ? (
                    <span className="ps-6 text-sm font-semibold text-fg">
                      {t.catalog.russianFallback}
                    </span>
                  ) : null}
                </label>
              );
            })}
          </div>
        )
      ) : (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-sm font-semibold text-fg">{t.catalog.errorTitle}</p>
          <p className="text-sm text-fg-muted">{t.errors[ERROR_KEY[catalog.code]]}</p>
          <Button variant="secondary" size="sm" onClick={onRetry} loading={retrying}>
            {t.retry}
          </Button>
        </div>
      )}
    </fieldset>
  );
}

export interface LobbyProps {
  locale: ActiveLocale;
  initialResult: ListDatasetsResponse;
  store: TimelineStore;
}

export function Lobby({ locale, initialResult, store }: LobbyProps) {
  const t = useGameT<TimelineDictionary>();
  const effects = useStore(store, (state) => state.effects);

  const [program, setProgram] = useState<ProgramBlockDraft[]>(() =>
    DEFAULT_PROGRAM.map((block) => ({ ...block })),
  );
  const [teamCount, setTeamCount] = useState(3);
  const [names, setNames] = useState<string[]>(() => Array.from({ length: MAX_TEAMS }, () => ''));
  const [limit, setLimit] = useState<ErrorLimit>(5);
  const [seconds, setSeconds] = useState<SecondsLimit>(30);
  const [catalog, setCatalog] = useState<ListDatasetsResponse>(() => asResponse(initialResult));
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [retrying, startRetry] = useTransition();

  const datasets = catalog.ok ? catalog.data : [];
  const activeDataset =
    datasets.find((dataset) => dataset.slug === selectedSlug) ?? datasets[0] ?? null;
  const selection = activeDataset
    ? { slug: activeDataset.slug, version: activeDataset.version }
    : null;

  const { busy, failure, prepareMatch, clearFailure } = usePreparation({
    locale,
    selection,
    onPrepared: (input) => store.getState().startMatch(input),
  });

  const programValid = programIsValid(program);
  const namesValid = teamNamesValid(names, teamCount);
  const canStart = programValid && namesValid && activeDataset !== null && !busy;
  const totalQuestions = programQuestionTotal(program);
  const summary = format(t.lobby.summary, {
    blocks: format(plural(locale, t.lobby.blocks, program.length), {
      count: program.length,
    }),
    questions: format(plural(locale, t.lobby.questions, totalQuestions), {
      count: totalQuestions,
    }),
  });

  const retryCatalog = () => {
    startRetry(async () => {
      try {
        setCatalog(asResponse(await listDatasets(locale)));
      } catch {
        setCatalog({ ok: false, code: 'READ_FAILED' });
      }
    });
  };

  const selectDataset = (slug: string) => {
    setSelectedSlug(slug);
    clearFailure();
  };

  const start = () => {
    if (!canStart || !activeDataset) return;
    const result = validateConfig({
      slug: activeDataset.slug,
      version: activeDataset.version,
      names: names.slice(0, teamCount),
      limit,
      seconds,
      blocks: program.map((block) => ({
        mode: block.mode,
        count: blockQuestionCount(block) ?? 1,
        speed: block.speed,
      })),
    });
    if (!result.ok) return;
    void prepareMatch(result.config);
  };

  // Enter в текстовом поле подчиняется тем же правилам, что и кнопка запуска.
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Enter') return;
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.type !== 'text' && target.type !== 'number') return;
    event.preventDefault();
    start();
  };

  const failureText = (value: PreparationFailure): string => {
    if (value.code === 'NO_PLAN') {
      return format(t.preparation.noPlan, { mode: t.modes[value.mode] });
    }
    return value.code === 'INVALID_DATA'
      ? t.preparation.invalidData
      : t.preparation.readFailed;
  };

  return (
    <section
      aria-busy={busy || undefined}
      onKeyDown={onKeyDown}
      className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-6 md:py-8"
    >
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-fg md:text-3xl">
          {t.lobby.title}
        </h1>
        <p className="max-w-2xl text-base text-fg-muted">{t.lobby.lead}</p>
      </header>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Program
          blocks={program}
          onChange={setProgram}
          timerEnabled={seconds !== null}
        />

        <SettingsPanel
          title={t.lobby.settingsTitle}
          startLabel={t.lobby.start}
          startDisabled={!canStart}
          onStart={start}
        >
          <DatasetField
            catalog={catalog}
            activeSlug={activeDataset?.slug ?? null}
            locale={locale}
            retrying={retrying}
            onSelect={selectDataset}
            onRetry={retryCatalog}
          />

          <TeamFields
            count={teamCount}
            names={names}
            onCountChange={setTeamCount}
            onNameChange={(index, value) =>
              setNames((current) =>
                current.map((name, at) => (at === index ? value : name)),
              )
            }
          />

          <Options
            limit={limit}
            seconds={seconds}
            effects={effects}
            onLimitChange={setLimit}
            onSecondsChange={setSeconds}
            onEffectsChange={(patch) => store.getState().setEffects(patch)}
          />

          <div aria-live="polite" className="flex flex-col gap-2">
            <p className="text-sm font-semibold text-fg">{summary}</p>
            {busy ? (
              <p className="text-sm text-fg-muted">{t.preparation.loading}</p>
            ) : null}
            {failure ? (
              <p role="alert" className="text-sm text-danger">
                {failureText(failure)}
              </p>
            ) : null}
          </div>
        </SettingsPanel>
      </div>
    </section>
  );
}
