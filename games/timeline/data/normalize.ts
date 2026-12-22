import { ZodError } from 'zod';

import {
  parseActsSource,
  parseJesusSource,
  TIMELINE_SLUGS,
  TIMELINE_VERSION,
  type ActsEvent,
  type TimelineSlug,
} from '@/games/timeline/validators/source';

/**
 * Адаптеры двух источников Timeline v1 → единый DTO импорта.
 * Ошибки не содержат payload: только код, slug, индекс события и путь поля.
 */

export const JESUS_EVENT_COUNT = 58;
export const ACTS_EVENT_COUNT = 112;

/** Длины вспомогательных корневых массивов chronology.json в v1. */
export const ACTS_AUX_ARRAY_SIZES = {
  anchors: 9,
  places: 61,
  epistles: 19,
  sources: 170,
} as const;

export type TimelineImportErrorCode =
  | 'INVALID_SOURCE'
  | 'INVALID_METADATA'
  | 'DUPLICATE_ID'
  | 'DUPLICATE_TITLE'
  | 'EMPTY_REFERENCE'
  | 'EMPTY_VALUE'
  | 'INVALID_INDEX_SEQUENCE'
  | 'CHECKSUM_MISMATCH'
  | 'VERSION_CONFLICT'
  | 'ENVIRONMENT_NOT_CONFIRMED'
  | 'PRODUCTION_GUARD'
  | 'INVALID_ARGUMENTS'
  | 'IMPORT_FAILED';

export class TimelineImportError extends Error {
  readonly code: TimelineImportErrorCode;
  readonly slug: TimelineSlug | undefined;
  readonly index: number | undefined;
  readonly field: string | undefined;

  constructor(
    code: TimelineImportErrorCode,
    slug?: TimelineSlug,
    index?: number,
    field?: string,
    options?: { cause?: unknown },
  ) {
    const where = [
      ...(index === undefined ? [] : [`event[${index}]`]),
      ...(field ? [field] : []),
    ].join(' · ');
    super([code, slug, where].filter(Boolean).join(' · '), options);
    this.name = 'TimelineImportError';
    this.code = code;
    this.slug = slug;
    this.index = index;
    this.field = field;
  }
}

export type NormalizedReference = {
  book: string;
  chapter: number;
  verses: string;
};

export type NormalizedEvent = {
  /** id источника; первичный ключ события. */
  externalId: string;
  /** Номер прототипа i: order / 10 для jesus, seq для acts. */
  index: number;
  /** Исходный порядок: order для jesus, seq для acts. */
  sourceOrder: number;
  title: string;
  summary: string;
  periodId: string;
  dateFrom: number;
  dateTo: number;
  certainty: string;
  sourceIds: string[];
  refs: NormalizedReference[];
  /** Исходный объект события целиком, без потери вложенных полей. */
  metadata: Record<string, unknown>;
};

export type NormalizedDataset = {
  slug: TimelineSlug;
  version: typeof TIMELINE_VERSION;
  /** jesus: {}, acts: все корневые поля кроме events. */
  metadata: Record<string, unknown>;
  /** События в порядке i (1..N). */
  events: NormalizedEvent[];
  /** Разобранный исходный документ для checksum. */
  source: unknown;
};

const ID_PATTERN = /^[a-z0-9-]+$/;

function fail(
  code: TimelineImportErrorCode,
  slug: TimelineSlug,
  index?: number,
  field?: string,
): never {
  throw new TimelineImportError(code, slug, index, field);
}

function fromZodError(error: ZodError, slug: TimelineSlug): TimelineImportError {
  const issue = error.issues[0];
  const path = issue?.path ?? [];
  let index: number | undefined;
  let fieldParts: PropertyKey[] = [...path];
  if (slug === 'acts' && path[0] === 'events') {
    index = typeof path[1] === 'number' ? path[1] : undefined;
    fieldParts = path.slice(2);
  } else if (slug === 'jesus' && typeof path[0] === 'number') {
    index = path[0];
    fieldParts = path.slice(1);
  }
  return new TimelineImportError(
    'INVALID_SOURCE',
    slug,
    index,
    fieldParts.length > 0 ? fieldParts.map(String).join('.') : undefined,
  );
}

function requireNonEmpty(value: string, slug: TimelineSlug, index: number, field: string): void {
  if (value.trim().length === 0) fail('EMPTY_VALUE', slug, index, field);
}

type RawEvent = {
  id: string;
  title: string;
  summary: string;
  periodId: string;
  sourceIds: string[];
  refs: { book: string; chapter: number; verses: string }[];
  date: { from: number; to: number; certainty: string };
  sourceOrder: number;
  index: number;
  /** Исходный объект события до добавления sourceOrder/index. */
  original: Record<string, unknown>;
};

/**
 * Общие проверки v1: id, тексты, sourceIds, refs, даты, уникальность id/title
 * и полная последовательность i.
 */
function validateEvents(
  rawEvents: readonly RawEvent[],
  slug: TimelineSlug,
  expectedCount: number,
): void {
  if (rawEvents.length !== expectedCount) {
    fail('INVALID_SOURCE', slug, undefined, 'events.length');
  }
  const seenIds = new Map<string, number>();
  const seenTitles = new Map<string, number>();
  const seenIndices = new Set<number>();

  rawEvents.forEach((event, position) => {
    const externalId = event.id;
    if (externalId !== externalId.trim() || !ID_PATTERN.test(externalId)) {
      fail('INVALID_SOURCE', slug, position, 'id');
    }
    if (seenIds.has(externalId)) fail('DUPLICATE_ID', slug, position, 'id');
    seenIds.set(externalId, position);

    requireNonEmpty(event.title, slug, position, 'title');
    if (seenTitles.has(event.title)) fail('DUPLICATE_TITLE', slug, position, 'title');
    seenTitles.set(event.title, position);
    requireNonEmpty(event.summary, slug, position, 'summary');
    requireNonEmpty(event.periodId, slug, position, 'periodId');

    if (event.sourceIds.length === 0) fail('EMPTY_VALUE', slug, position, 'sourceIds');
    event.sourceIds.forEach((sourceId, sourceIndex) => {
      requireNonEmpty(sourceId, slug, position, `sourceIds.${sourceIndex}`);
    });

    if (event.refs.length === 0) fail('EMPTY_REFERENCE', slug, position, 'refs');
    event.refs.forEach((reference, referenceIndex) => {
      requireNonEmpty(reference.book, slug, position, `refs.${referenceIndex}.book`);
      requireNonEmpty(reference.verses, slug, position, `refs.${referenceIndex}.verses`);
      if (!Number.isInteger(reference.chapter) || reference.chapter <= 0) {
        fail('INVALID_SOURCE', slug, position, `refs.${referenceIndex}.chapter`);
      }
    });

    if (
      !Number.isInteger(event.date.from) ||
      !Number.isInteger(event.date.to) ||
      event.date.from > event.date.to
    ) {
      fail('INVALID_SOURCE', slug, position, 'date');
    }
    if (event.date.certainty !== 'range') {
      fail('INVALID_SOURCE', slug, position, 'date.certainty');
    }

    if (!Number.isInteger(event.index) || event.index < 1 || event.index > expectedCount) {
      fail('INVALID_INDEX_SEQUENCE', slug, position, 'i');
    }
    if (seenIndices.has(event.index)) fail('INVALID_INDEX_SEQUENCE', slug, position, 'i');
    seenIndices.add(event.index);
  });

  for (let index = 1; index <= expectedCount; index += 1) {
    if (!seenIndices.has(index)) fail('INVALID_INDEX_SEQUENCE', slug, undefined, 'i');
  }
}

function toNormalizedEvent(rawEvent: RawEvent): NormalizedEvent {
  return {
    externalId: rawEvent.id,
    index: rawEvent.index,
    sourceOrder: rawEvent.sourceOrder,
    title: rawEvent.title,
    summary: rawEvent.summary,
    periodId: rawEvent.periodId,
    dateFrom: rawEvent.date.from,
    dateTo: rawEvent.date.to,
    certainty: rawEvent.date.certainty,
    sourceIds: [...rawEvent.sourceIds],
    refs: rawEvent.refs.map((reference) => ({
      book: reference.book,
      chapter: reference.chapter,
      verses: reference.verses,
    })),
    metadata: rawEvent.original,
  };
}

export function normalizeJesusSource(raw: unknown): NormalizedDataset {
  const slug: TimelineSlug = 'jesus';
  let parsed;
  try {
    parsed = parseJesusSource(raw);
  } catch (error) {
    if (error instanceof ZodError) throw fromZodError(error, slug);
    throw error;
  }
  const rawEvents: RawEvent[] = parsed.map((event) => ({
    ...event,
    sourceOrder: event.order,
    index: event.order % 10 === 0 ? event.order / 10 : Number.NaN,
    original: event as Record<string, unknown>,
  }));
  validateEvents(rawEvents, slug, JESUS_EVENT_COUNT);
  const events = [...rawEvents]
    .sort((left, right) => left.index - right.index)
    .map(toNormalizedEvent);
  return { slug, version: TIMELINE_VERSION, metadata: {}, events, source: raw };
}

export function normalizeActsSource(raw: unknown): NormalizedDataset {
  const slug: TimelineSlug = 'acts';
  let parsed;
  try {
    parsed = parseActsSource(raw);
  } catch (error) {
    if (error instanceof ZodError) throw fromZodError(error, slug);
    throw error;
  }
  const { events: actsEvents, ...metadata } = parsed as unknown as {
    events: ActsEvent[];
  } & Record<string, unknown>;
  const rawEvents: RawEvent[] = actsEvents.map((event) => ({
    ...event,
    sourceOrder: event.seq,
    index: event.seq,
    original: event as Record<string, unknown>,
  }));
  validateEvents(rawEvents, slug, ACTS_EVENT_COUNT);
  validateActsMetadata(metadata, rawEvents.length);
  const events = [...rawEvents]
    .sort((left, right) => left.index - right.index)
    .map(toNormalizedEvent);
  return {
    slug,
    version: TIMELINE_VERSION,
    metadata: metadata as Record<string, unknown>,
    events,
    source: raw,
  };
}

function validateActsMetadata(metadata: Record<string, unknown>, eventCount: number): void {
  const slug: TimelineSlug = 'acts';
  const stats = (metadata.meta as { stats?: Record<string, unknown> } | undefined)?.stats;
  if (!stats || typeof stats !== 'object') fail('INVALID_METADATA', slug, undefined, 'meta.stats');
  if (stats.events !== eventCount) fail('INVALID_METADATA', slug, undefined, 'meta.stats.events');
  for (const [key, expected] of Object.entries(ACTS_AUX_ARRAY_SIZES)) {
    const value = metadata[key];
    if (!Array.isArray(value) || value.length !== expected) {
      fail('INVALID_METADATA', slug, undefined, key);
    }
    if (stats[key] !== value.length) fail('INVALID_METADATA', slug, undefined, `meta.stats.${key}`);
  }
}

export function normalizeTimelineSource(slug: TimelineSlug, raw: unknown): NormalizedDataset {
  if (!TIMELINE_SLUGS.includes(slug)) fail('INVALID_SOURCE', slug);
  return slug === 'jesus' ? normalizeJesusSource(raw) : normalizeActsSource(raw);
}
