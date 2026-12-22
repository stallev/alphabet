import type { Prisma, PrismaClient } from '@/generated/client';

import { TimelineImportError } from '@/games/timeline/data/normalize';
import {
  assertPreparedDatasets,
  type PreparedDataset,
} from '@/games/timeline/data/prepare-import';
import type { TimelineSlug } from '@/games/timeline/validators/source';

/**
 * Транзакционная запись обоих наборов Timeline v1.
 * Клиент БД передаёт CLI после проверки режима и окружения; модуль сам к БД не подключается.
 */

export type ImportCatalogMode = 'apply-test' | 'apply-production';

export type ImportedDatasetSummary = {
  slug: TimelineSlug;
  version: number;
  status: 'created' | 'skipped';
  published: boolean;
  events: number;
  translations: number;
  references: number;
  groups: number;
};

export type ImportCatalogResult = {
  mode: ImportCatalogMode;
  createdDatasets: number;
  skippedDatasets: number;
  createdEvents: number;
  skippedEvents: number;
  datasets: ImportedDatasetSummary[];
};

export type ImportCatalogOptions = {
  mode: ImportCatalogMode;
  maxAttempts?: number;
};

const DEFAULT_MAX_ATTEMPTS = 3;
const TRANSLATION_LOCALE = 'ru';

type Transaction = Prisma.TransactionClient;

function toJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

function deepEqual(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
    return left.every((item, index) => deepEqual(item, right[index]));
  }
  if (
    left &&
    right &&
    typeof left === 'object' &&
    typeof right === 'object' &&
    !Array.isArray(left) &&
    !Array.isArray(right)
  ) {
    const leftEntries = Object.entries(left as Record<string, unknown>);
    const rightRecord = right as Record<string, unknown>;
    if (leftEntries.length !== Object.keys(rightRecord).length) return false;
    return leftEntries.every(([key, value]) => Object.hasOwn(rightRecord, key) && deepEqual(value, rightRecord[key]));
  }
  return false;
}

function summaryFor(dataset: PreparedDataset, status: 'created' | 'skipped', published: boolean): ImportedDatasetSummary {
  return {
    slug: dataset.slug,
    version: dataset.version,
    status,
    published,
    events: dataset.events.length,
    translations: dataset.events.length,
    references: dataset.events.reduce((sum, event) => sum + event.refs.length, 0),
    groups: dataset.groups.reduce((sum, group) => sum + group.externalIds.length, 0),
  };
}

function isRetryable(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  return code === 'P2034' || code === 'P2002' || code === '40001' || code === '40P01';
}

/**
 * Одна транзакция Serializable на оба набора. Ошибка второго набора откатывает и первый.
 * Повторная команда с тем же ключом и checksum не меняет строки, включая published.
 */
export async function importCatalog(
  prisma: PrismaClient,
  datasets: readonly PreparedDataset[],
  options: ImportCatalogOptions,
): Promise<ImportCatalogResult> {
  assertPreparedDatasets(datasets);
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const summaries = await prisma.$transaction(
        async (tx) => {
          const result: ImportedDatasetSummary[] = [];
          for (const dataset of datasets) {
            result.push(await importDataset(tx, dataset, options.mode));
          }
          return result;
        },
        { isolationLevel: 'Serializable', timeout: 120_000 },
      );
      const created = summaries.filter((summary) => summary.status === 'created');
      return {
        mode: options.mode,
        createdDatasets: created.length,
        skippedDatasets: summaries.length - created.length,
        createdEvents: created.reduce((sum, summary) => sum + summary.events, 0),
        skippedEvents: summaries
          .filter((summary) => summary.status === 'skipped')
          .reduce((sum, summary) => sum + summary.events, 0),
        datasets: summaries,
      };
    } catch (error) {
      lastError = error;
      if (error instanceof TimelineImportError) throw error;
      if (isRetryable(error)) {
        if (attempt < maxAttempts) continue;
        throw new TimelineImportError('VERSION_CONFLICT');
      }
      throw new TimelineImportError('IMPORT_FAILED', undefined, undefined, undefined, {
        cause: error,
      });
    }
  }
  throw lastError;
}

async function importDataset(
  tx: Transaction,
  dataset: PreparedDataset,
  mode: ImportCatalogMode,
): Promise<ImportedDatasetSummary> {
  const key = { slug: dataset.slug, version: dataset.version };
  const existing = await tx.timelineDataset.findUnique({
    where: { slug_version: key },
    select: { slug: true, version: true, published: true, checksum: true, metadata: true },
  });

  if (existing) {
    if (existing.checksum !== dataset.checksum) {
      throw new TimelineImportError('VERSION_CONFLICT', dataset.slug);
    }
    if (mode === 'apply-production' && !existing.published) {
      throw new TimelineImportError('VERSION_CONFLICT', dataset.slug);
    }
    if (!(await verifyDataset(tx, dataset, existing.metadata))) {
      throw new TimelineImportError('VERSION_CONFLICT', dataset.slug);
    }
    return summaryFor(dataset, 'skipped', existing.published);
  }

  if (mode === 'apply-production') {
    const otherVersion = await tx.timelineDataset.findFirst({
      where: { slug: dataset.slug },
      select: { slug: true },
    });
    if (otherVersion) throw new TimelineImportError('VERSION_CONFLICT', dataset.slug);
  }

  await tx.timelineDataset.create({
    data: {
      ...key,
      published: false,
      checksum: dataset.checksum,
      metadata: toJson(dataset.metadata),
    },
  });
  await tx.timelineEvent.createMany({
    data: dataset.events.map((event) => ({
      ...key,
      externalId: event.externalId,
      sourceOrder: event.sourceOrder,
      chronologyOrder: event.chronologyOrder,
      periodId: event.periodId,
      dateFrom: event.dateFrom,
      dateTo: event.dateTo,
      certainty: event.certainty,
      metadata: toJson(event.metadata),
    })),
  });
  await tx.timelineEventTranslation.createMany({
    data: dataset.events.map((event) => ({
      ...key,
      externalId: event.externalId,
      locale: TRANSLATION_LOCALE,
      title: event.title,
      summary: event.summary,
    })),
  });
  await tx.timelineEventReference.createMany({
    data: dataset.events.flatMap((event) =>
      event.refs.map((reference, position) => ({
        ...key,
        externalId: event.externalId,
        position,
        book: reference.book,
        chapter: reference.chapter,
        verses: reference.verses,
      })),
    ),
  });
  await tx.timelineChronologyRule.createMany({
    data: dataset.groups.flatMap((group) =>
      group.externalIds.map((externalId) => ({
        ...key,
        groupId: group.id,
        externalId,
      })),
    ),
  });

  if (!(await verifyDataset(tx, dataset, dataset.metadata))) {
    throw new TimelineImportError('IMPORT_FAILED', dataset.slug);
  }

  const active = await tx.timelineDataset.findFirst({
    where: { slug: dataset.slug, published: true },
    select: { slug: true },
  });
  let published = false;
  if (!active) {
    const updated = await tx.timelineDataset.update({
      where: { slug_version: key },
      data: { published: true },
      select: { published: true },
    });
    published = updated.published;
  }
  return summaryFor(dataset, 'created', published);
}

/** Полнота и соответствие записанных полей и связей результату нормализации. */
async function verifyDataset(tx: Transaction, dataset: PreparedDataset, metadata: unknown): Promise<boolean> {
  if (!deepEqual(metadata, dataset.metadata)) return false;
  const key = { slug: dataset.slug, version: dataset.version };

  const events = await tx.timelineEvent.findMany({
    where: key,
    orderBy: { chronologyOrder: 'asc' },
    select: {
      externalId: true,
      sourceOrder: true,
      chronologyOrder: true,
      periodId: true,
      dateFrom: true,
      dateTo: true,
      certainty: true,
    },
  });
  if (events.length !== dataset.events.length) return false;
  for (const [index, expected] of dataset.events.entries()) {
    const actual = events[index];
    if (
      !actual ||
      actual.externalId !== expected.externalId ||
      actual.sourceOrder !== expected.sourceOrder ||
      actual.chronologyOrder !== expected.chronologyOrder ||
      actual.periodId !== expected.periodId ||
      actual.dateFrom !== expected.dateFrom ||
      actual.dateTo !== expected.dateTo ||
      actual.certainty !== expected.certainty
    ) {
      return false;
    }
  }

  const translations = await tx.timelineEventTranslation.findMany({
    where: key,
    select: { externalId: true, locale: true, title: true, summary: true },
  });
  if (translations.length !== dataset.events.length) return false;
  const translationById = new Map(translations.map((item) => [item.externalId, item]));
  for (const event of dataset.events) {
    const actual = translationById.get(event.externalId);
    if (
      !actual ||
      actual.locale !== TRANSLATION_LOCALE ||
      actual.title !== event.title ||
      actual.summary !== event.summary
    ) {
      return false;
    }
  }

  const references = await tx.timelineEventReference.findMany({
    where: key,
    select: { externalId: true, position: true, book: true, chapter: true, verses: true },
  });
  const expectedReferenceCount = dataset.events.reduce((sum, event) => sum + event.refs.length, 0);
  if (references.length !== expectedReferenceCount) return false;
  const referenceByKey = new Map(
    references.map((item) => [`${item.externalId}\u0000${item.position}`, item]),
  );
  for (const event of dataset.events) {
    for (const [position, reference] of event.refs.entries()) {
      const actual = referenceByKey.get(`${event.externalId}\u0000${position}`);
      if (
        !actual ||
        actual.book !== reference.book ||
        actual.chapter !== reference.chapter ||
        actual.verses !== reference.verses
      ) {
        return false;
      }
    }
  }

  const rules = await tx.timelineChronologyRule.findMany({
    where: key,
    select: { groupId: true, externalId: true },
  });
  const expectedRuleCount = dataset.groups.reduce((sum, group) => sum + group.externalIds.length, 0);
  if (rules.length !== expectedRuleCount) return false;
  const ruleKeys = new Set(rules.map((item) => `${item.groupId}\u0000${item.externalId}`));
  for (const group of dataset.groups) {
    for (const externalId of group.externalIds) {
      if (!ruleKeys.has(`${group.id}\u0000${externalId}`)) return false;
    }
  }

  return true;
}
