import 'server-only';

import { prisma } from '@/server/db/client';
import type { ActiveLocale } from '@/shared/domain/locale';

import {
  formatReference,
  getDatasetInputSchema,
  listDatasetsInputSchema,
  projectDatasetDetail,
  projectDatasetSummary,
  type CatalogErrorCode,
  type DatasetDetail,
  type DatasetSummary,
} from '@/games/timeline/validators/catalog';
import { TIMELINE_SLUGS } from '@/games/timeline/validators/source';

/**
 * Серверное чтение публичного каталога Timeline.
 * Всегда фильтрует published=true; DTO собирается точной проекцией без metadata
 * и исходного JSON. Наружу возвращаются только коды, без деталей исключений.
 */

export type CatalogResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: CatalogErrorCode };

const FALLBACK_LOCALE: ActiveLocale = 'ru';

type TranslationCountRow = {
  slug: string;
  version: number;
  locale: string;
  _count: { _all: number };
};

function translationKey(slug: string, version: number, locale: string): string {
  return `${slug}\u0000${version}\u0000${locale}`;
}

function countTranslations(rows: readonly TranslationCountRow[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    counts.set(translationKey(row.slug, row.version, row.locale), row._count._all);
  }
  return counts;
}

/**
 * Локаль выбирается для набора целиком: полный перевод запрошенной локали,
 * иначе полный ru, иначе набор неполный (null → INVALID_DATA).
 */
function resolveContentLocale(
  requested: ActiveLocale,
  eventCount: number,
  counts: ReadonlyMap<string, number>,
  slug: string,
  version: number,
): ActiveLocale | null {
  if (eventCount <= 0) return null;
  if (counts.get(translationKey(slug, version, requested)) === eventCount) {
    return requested;
  }
  if (counts.get(translationKey(slug, version, FALLBACK_LOCALE)) === eventCount) {
    return FALLBACK_LOCALE;
  }
  return null;
}

export async function listPublishedDatasets(
  locale: unknown,
): Promise<CatalogResult<DatasetSummary[]>> {
  const input = listDatasetsInputSchema.safeParse({ locale });
  if (!input.success) return { ok: false, code: 'BAD_INPUT' };

  try {
    const rows = await prisma.timelineDataset.findMany({
      where: { published: true },
      select: {
        slug: true,
        version: true,
        _count: { select: { events: true } },
      },
    });
    if (rows.length === 0) return { ok: true, data: [] };

    const translations = await prisma.timelineEventTranslation.groupBy({
      by: ['slug', 'version', 'locale'],
      where: {
        OR: rows.map((row) => ({ slug: row.slug, version: row.version })),
      },
      _count: { _all: true },
    });
    const counts = countTranslations(translations);

    const bySlug = new Map<string, { version: number; count: number }>();
    for (const row of rows) {
      if (bySlug.has(row.slug)) return { ok: false, code: 'INVALID_DATA' };
      bySlug.set(row.slug, { version: row.version, count: row._count.events });
    }

    const summaries: DatasetSummary[] = [];
    for (const slug of TIMELINE_SLUGS) {
      const row = bySlug.get(slug);
      if (!row) continue;
      const contentLocale = resolveContentLocale(
        input.data.locale,
        row.count,
        counts,
        slug,
        row.version,
      );
      if (!contentLocale) return { ok: false, code: 'INVALID_DATA' };
      const summary = projectDatasetSummary({
        slug,
        version: row.version,
        count: row.count,
        contentLocale,
      });
      if (!summary) return { ok: false, code: 'INVALID_DATA' };
      summaries.push(summary);
    }
    if (summaries.length !== bySlug.size) return { ok: false, code: 'INVALID_DATA' };

    return { ok: true, data: summaries };
  } catch {
    return { ok: false, code: 'READ_FAILED' };
  }
}

export async function getPublishedDataset(
  request: unknown,
): Promise<CatalogResult<DatasetDetail>> {
  const input = getDatasetInputSchema.safeParse(request);
  if (!input.success) return { ok: false, code: 'BAD_INPUT' };
  const { slug, version, locale } = input.data;

  try {
    const dataset = await prisma.timelineDataset.findFirst({
      where: { slug, version, published: true },
      select: {
        slug: true,
        version: true,
        _count: { select: { events: true } },
      },
    });
    if (!dataset) return { ok: false, code: 'NOT_AVAILABLE' };

    const translations = await prisma.timelineEventTranslation.groupBy({
      by: ['slug', 'version', 'locale'],
      where: { slug, version },
      _count: { _all: true },
    });
    const counts = countTranslations(translations);
    const eventCount = dataset._count.events;
    const contentLocale = resolveContentLocale(locale, eventCount, counts, slug, version);
    if (!contentLocale) return { ok: false, code: 'INVALID_DATA' };

    const events = await prisma.timelineEvent.findMany({
      where: { slug, version },
      orderBy: { chronologyOrder: 'asc' },
      select: {
        externalId: true,
        chronologyOrder: true,
        translations: {
          where: { locale: contentLocale },
          select: { title: true },
        },
        references: {
          orderBy: { position: 'asc' },
          take: 1,
          select: { book: true, chapter: true, verses: true },
        },
        chronologyRules: { select: { groupId: true } },
      },
    });
    if (events.length !== eventCount) return { ok: false, code: 'INVALID_DATA' };

    const detail = projectDatasetDetail({
      slug: dataset.slug,
      version: dataset.version,
      count: eventCount,
      contentLocale,
      events: events.map((event) => {
        const reference = event.references[0];
        return {
          id: event.externalId,
          title: event.translations[0]?.title,
          rank: event.chronologyOrder,
          reference: reference ? formatReference(reference) : undefined,
          groups: event.chronologyRules.map((rule) => rule.groupId),
        };
      }),
    });
    if (!detail) return { ok: false, code: 'INVALID_DATA' };

    return { ok: true, data: detail };
  } catch {
    return { ok: false, code: 'READ_FAILED' };
  }
}
