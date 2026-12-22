import { createHash } from 'node:crypto';

import {
  buildChronologyEntries,
  buildChronologyGroups,
  groupIndices,
  type ChronologyGroup,
} from '@/games/timeline/data/chronology';
import {
  normalizeTimelineSource,
  TimelineImportError,
  type NormalizedDataset,
  type NormalizedEvent,
} from '@/games/timeline/data/normalize';
import {
  TIMELINE_SLUGS,
  TIMELINE_VERSION,
  type TimelineSlug,
} from '@/games/timeline/validators/source';

/**
 * Подготовка импорта: нормализация → игровой порядок → группы → checksum.
 * Не подключается к БД; CLI prisma/import-timeline.ts читает два фиксированных файла.
 */

/** Единственные допустимые источники v1, относительно корня репозитория. */
export const TIMELINE_SOURCE_PATHS: Record<TimelineSlug, string> = {
  jesus: 'docs/source_data/timeline/jesus/events.json',
  acts: 'docs/source_data/timeline/acts/chronology.json',
};

export type PreparedEvent = NormalizedEvent & {
  chronologyOrder: number;
};

export type PreparedDataset = {
  slug: TimelineSlug;
  version: typeof TIMELINE_VERSION;
  checksum: string;
  metadata: Record<string, unknown>;
  events: PreparedEvent[];
  groups: ChronologyGroup[];
};

export type ImportMode = 'dry-run' | 'apply-test' | 'apply-production';

export type ChecksumInput = {
  slug: TimelineSlug;
  version: number;
  source: unknown;
  orderedGroups: number[][];
  orderedExternalIds: string[];
};

/**
 * SHA-256 по UTF-8 JSON.stringify([slug, version, parsedSource, orderedGroups, orderedExternalIds]).
 * parsedSource сохраняет исходный порядок полей JSON.parse.
 */
export function computeChecksum(input: ChecksumInput): string {
  const payload = [
    input.slug,
    input.version,
    input.source,
    input.orderedGroups,
    input.orderedExternalIds,
  ];
  return createHash('sha256').update(JSON.stringify(payload), 'utf8').digest('hex');
}

function prepareFromNormalized(dataset: NormalizedDataset): PreparedDataset {
  const entries = buildChronologyEntries(dataset);
  const orderByExternalId = new Map(entries.map((entry) => [entry.externalId, entry.chronologyOrder]));
  const groups = buildChronologyGroups(dataset);
  const checksum = computeChecksum({
    slug: dataset.slug,
    version: dataset.version,
    source: dataset.source,
    orderedGroups: groupIndices(dataset.slug),
    orderedExternalIds: entries.map((entry) => entry.externalId),
  });
  return {
    slug: dataset.slug,
    version: dataset.version,
    checksum,
    metadata: dataset.metadata,
    events: dataset.events
      .map((event) => ({
        ...event,
        chronologyOrder: orderByExternalId.get(event.externalId)!,
      }))
      .sort((left, right) => left.chronologyOrder - right.chronologyOrder),
    groups,
  };
}

export function prepareDataset(slug: TimelineSlug, raw: unknown): PreparedDataset {
  return prepareFromNormalized(normalizeTimelineSource(slug, raw));
}

export function prepareAllSources(readSource: (slug: TimelineSlug) => unknown): PreparedDataset[] {
  return TIMELINE_SLUGS.map((slug) => prepareDataset(slug, readSource(slug)));
}

/** Строки отчёта dry-run: счётчики и checksum, без payload и metadata. */
export function formatDryRunReport(datasets: readonly PreparedDataset[]): string[] {
  return datasets.map(
    (dataset) =>
      `dry-run ${dataset.slug} v${dataset.version}: events=${dataset.events.length} refs=${dataset.events.reduce(
        (sum, event) => sum + event.refs.length,
        0,
      )} groups=${dataset.groups.length} checksum=${dataset.checksum}`,
  );
}

/** Ровно один флаг режима и никаких посторонних аргументов. */
export function parseImportArgs(argv: readonly string[]): ImportMode {
  const modes = argv.filter(
    (arg) => arg === '--dry-run' || arg === '--apply-test' || arg === '--apply-production',
  );
  if (argv.length !== 1 || modes.length !== 1) {
    throw new TimelineImportError('INVALID_ARGUMENTS');
  }
  return modes[0].slice(2) as ImportMode;
}

/**
 * --apply-test: явная TIMELINE_TEST_DATABASE должна совпасть с DATABASE_URL процесса.
 * Совпадение строк само по себе не подтверждает изоляцию; стенд подтверждает владелец.
 */
export function assertApplyTestEnvironment(env: Record<string, string | undefined>): void {
  const testDatabase = env.TIMELINE_TEST_DATABASE;
  if (!testDatabase || env.DATABASE_URL !== testDatabase) {
    throw new TimelineImportError('ENVIRONMENT_NOT_CONFIRMED');
  }
}

/**
 * --apply-production: только после регламента старта. Отказ при тестовых флагах,
 * отсутствии или несовпадении одобренных checksum обоих наборов.
 */
export function assertApplyProductionEnvironment(
  env: Record<string, string | undefined>,
  datasets: readonly PreparedDataset[],
): void {
  if (env.TIMELINE_INTEGRATION || env.TIMELINE_TEST_DATABASE) {
    throw new TimelineImportError('PRODUCTION_GUARD');
  }
  for (const dataset of datasets) {
    const key = dataset.slug === 'jesus' ? 'TIMELINE_JESUS_CHECKSUM' : 'TIMELINE_ACTS_CHECKSUM';
    const expected = env[key];
    if (!expected || expected !== dataset.checksum) {
      throw new TimelineImportError('CHECKSUM_MISMATCH', dataset.slug);
    }
  }
}

export function assertPreparedDatasets(datasets: readonly PreparedDataset[]): void {
  if (datasets.length !== TIMELINE_SLUGS.length) {
    throw new TimelineImportError('INVALID_ARGUMENTS');
  }
  const slugs = new Set(datasets.map((dataset) => dataset.slug));
  if (slugs.size !== TIMELINE_SLUGS.length || !TIMELINE_SLUGS.every((slug) => slugs.has(slug))) {
    throw new TimelineImportError('INVALID_ARGUMENTS');
  }
}
