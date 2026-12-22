import { z } from 'zod';

import { ACTIVE_LOCALES } from '@/shared/domain/locale';

import { TIMELINE_SLUGS } from './source';

/**
 * Публичный каталог Timeline: строгая валидация входов и точная проекция DTO.
 * DTO содержит только поля контракта §1.3; metadata и исходный JSON событий
 * не покидают серверный DAL.
 */

/** Верхняя граница Int32 для номера версии набора. */
export const TIMELINE_VERSION_MAX = 2_147_483_647;

export const timelineLocaleSchema = z.enum(ACTIVE_LOCALES);
export const timelinePublicSlugSchema = z.enum(TIMELINE_SLUGS);

export const listDatasetsInputSchema = z.strictObject({
  locale: timelineLocaleSchema,
});

export const getDatasetInputSchema = z.strictObject({
  slug: timelinePublicSlugSchema,
  version: z.number().int().positive().max(TIMELINE_VERSION_MAX),
  locale: timelineLocaleSchema,
});

export const CATALOG_ERROR_CODES = [
  'BAD_INPUT',
  'NOT_AVAILABLE',
  'INVALID_DATA',
  'READ_FAILED',
] as const;

export type CatalogErrorCode = (typeof CATALOG_ERROR_CODES)[number];

export const catalogErrorCodeSchema = z.enum(CATALOG_ERROR_CODES);

export const datasetEventSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  rank: z.number().int().positive(),
  reference: z.string().min(1),
  groups: z.array(z.string()),
});

export const datasetSummarySchema = z.strictObject({
  slug: timelinePublicSlugSchema,
  version: z.number().int().positive(),
  count: z.number().int().nonnegative(),
  contentLocale: timelineLocaleSchema,
});

export const datasetDetailSchema = z.strictObject({
  slug: timelinePublicSlugSchema,
  version: z.number().int().positive(),
  count: z.number().int().nonnegative(),
  contentLocale: timelineLocaleSchema,
  events: z.array(datasetEventSchema),
});

export const listDatasetsResponseSchema = z.discriminatedUnion('ok', [
  z.strictObject({ ok: z.literal(true), data: z.array(datasetSummarySchema) }),
  z.strictObject({ ok: z.literal(false), code: catalogErrorCodeSchema }),
]);

export const getDatasetResponseSchema = z.discriminatedUnion('ok', [
  z.strictObject({ ok: z.literal(true), data: datasetDetailSchema }),
  z.strictObject({ ok: z.literal(false), code: catalogErrorCodeSchema }),
]);

export type DatasetEvent = z.infer<typeof datasetEventSchema>;
export type DatasetSummary = z.infer<typeof datasetSummarySchema>;
export type DatasetDetail = z.infer<typeof datasetDetailSchema>;
export type ListDatasetsResponse = z.infer<typeof listDatasetsResponseSchema>;
export type GetDatasetResponse = z.infer<typeof getDatasetResponseSchema>;

/**
 * Проекции отбрасывают всё, что не входит в DTO: metadata, summary, служебные
 * поля строки. Невалидная запись возвращает null, а не частичный DTO.
 */
export function projectDatasetSummary(record: {
  slug: unknown;
  version: unknown;
  count: unknown;
  contentLocale: unknown;
  [key: string]: unknown;
}): DatasetSummary | null {
  const parsed = datasetSummarySchema.safeParse({
    slug: record.slug,
    version: record.version,
    count: record.count,
    contentLocale: record.contentLocale,
  });
  return parsed.success ? parsed.data : null;
}

export function projectDatasetDetail(record: {
  slug: unknown;
  version: unknown;
  count: unknown;
  contentLocale: unknown;
  events: readonly {
    id: unknown;
    title: unknown;
    rank: unknown;
    reference: unknown;
    groups: readonly unknown[];
    [key: string]: unknown;
  }[];
  [key: string]: unknown;
}): DatasetDetail | null {
  const parsed = datasetDetailSchema.safeParse({
    slug: record.slug,
    version: record.version,
    count: record.count,
    contentLocale: record.contentLocale,
    events: record.events.map((event) => ({
      id: event.id,
      title: event.title,
      rank: event.rank,
      reference: event.reference,
      groups: [...event.groups].sort((left, right) =>
        String(left).localeCompare(String(right)),
      ),
    })),
  });
  return parsed.success ? parsed.data : null;
}

/** Проверка ответа на клиенте до планирования; null означает INVALID_DATA. */
export function parseListDatasetsResponse(value: unknown): ListDatasetsResponse | null {
  const parsed = listDatasetsResponseSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function parseGetDatasetResponse(value: unknown): GetDatasetResponse | null {
  const parsed = getDatasetResponseSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Первая ссылка события в формате «book chapter:verses». */
export function formatReference(reference: {
  book: string;
  chapter: number;
  verses: string;
}): string {
  return `${reference.book} ${reference.chapter}:${reference.verses}`;
}
