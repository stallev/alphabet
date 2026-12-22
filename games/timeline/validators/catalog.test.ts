import { describe, expect, it } from 'vitest';

import {
  datasetDetailSchema,
  datasetSummarySchema,
  formatReference,
  getDatasetInputSchema,
  getDatasetResponseSchema,
  listDatasetsInputSchema,
  listDatasetsResponseSchema,
  parseGetDatasetResponse,
  parseListDatasetsResponse,
  projectDatasetDetail,
  projectDatasetSummary,
  TIMELINE_VERSION_MAX,
} from './catalog';

const summary = {
  slug: 'jesus' as const,
  version: 1,
  count: 58,
  contentLocale: 'ru' as const,
};

const detail = {
  ...summary,
  events: [
    {
      id: 'nativity',
      title: 'Рождество',
      rank: 1,
      reference: 'Матфея 1:1',
      groups: ['J1'],
    },
  ],
};

describe('listDatasetsInputSchema', () => {
  it('accepts only the locale field', () => {
    expect(listDatasetsInputSchema.safeParse({ locale: 'ru' }).success).toBe(true);
    expect(listDatasetsInputSchema.safeParse({ locale: 'en' }).success).toBe(true);
  });

  it('rejects an unknown locale', () => {
    expect(listDatasetsInputSchema.safeParse({ locale: 'de' }).success).toBe(false);
  });

  it('rejects extra fields', () => {
    expect(
      listDatasetsInputSchema.safeParse({ locale: 'ru', slug: 'jesus' }).success,
    ).toBe(false);
  });
});

describe('getDatasetInputSchema', () => {
  it('accepts a published-shape request', () => {
    expect(
      getDatasetInputSchema.safeParse({ slug: 'acts', version: 1, locale: 'en' }).success,
    ).toBe(true);
  });

  it('rejects an unknown slug, non-positive or non-integer version and bad locale', () => {
    const base = { slug: 'acts', version: 1, locale: 'ru' };
    expect(getDatasetInputSchema.safeParse({ ...base, slug: 'other' }).success).toBe(false);
    expect(getDatasetInputSchema.safeParse({ ...base, version: 0 }).success).toBe(false);
    expect(getDatasetInputSchema.safeParse({ ...base, version: 1.5 }).success).toBe(false);
    expect(
      getDatasetInputSchema.safeParse({ ...base, version: TIMELINE_VERSION_MAX + 1 }).success,
    ).toBe(false);
    expect(getDatasetInputSchema.safeParse({ ...base, locale: 'uk' }).success).toBe(false);
  });

  it('rejects extra fields', () => {
    expect(
      getDatasetInputSchema.safeParse({
        slug: 'acts',
        version: 1,
        locale: 'ru',
        includeEvents: true,
      }).success,
    ).toBe(false);
  });
});

describe('DTO schemas', () => {
  it('accept the contract shape', () => {
    expect(datasetSummarySchema.safeParse(summary).success).toBe(true);
    expect(datasetDetailSchema.safeParse(detail).success).toBe(true);
    expect(listDatasetsResponseSchema.safeParse({ ok: true, data: [summary] }).success).toBe(true);
    expect(getDatasetResponseSchema.safeParse({ ok: true, data: detail }).success).toBe(true);
    expect(
      listDatasetsResponseSchema.safeParse({ ok: false, code: 'NOT_AVAILABLE' }).success,
    ).toBe(true);
  });

  it('reject unknown keys in a response', () => {
    expect(
      listDatasetsResponseSchema.safeParse({ ok: true, data: [summary], error: 'x' }).success,
    ).toBe(false);
    expect(
      datasetDetailSchema.safeParse({ ...detail, metadata: { secret: true } }).success,
    ).toBe(false);
    expect(
      datasetDetailSchema.safeParse({
        ...detail,
        events: [{ ...detail.events[0], summary: 'internal' }],
      }).success,
    ).toBe(false);
  });
});

describe('projections', () => {
  it('keep only the DTO fields and drop the source JSON', () => {
    const projected = projectDatasetSummary({
      ...summary,
      checksum: 'abc',
      metadata: { source: 'root-json' },
    });
    expect(projected).toEqual(summary);
    expect(JSON.stringify(projected)).not.toContain('root-json');

    const projectedDetail = projectDatasetDetail({
      ...detail,
      metadata: { source: 'root-json' },
      events: [
        {
          ...detail.events[0],
          metadata: { source: 'event-json' },
          summary: 'internal',
          groups: ['J2', 'J1'],
        },
      ],
    });
    expect(projectedDetail).toEqual({
      ...detail,
      events: [{ ...detail.events[0], groups: ['J1', 'J2'] }],
    });
    expect(JSON.stringify(projectedDetail)).not.toContain('event-json');
    expect(JSON.stringify(projectedDetail)).not.toContain('internal');
  });

  it('return null for invalid records instead of a partial DTO', () => {
    expect(
      projectDatasetSummary({ slug: 'other', version: 1, count: 1, contentLocale: 'ru' }),
    ).toBeNull();
    expect(
      projectDatasetDetail({ ...detail, events: [{ ...detail.events[0], title: '' }] }),
    ).toBeNull();
  });
});

describe('parse responses on the client', () => {
  it('return null for malformed payloads', () => {
    expect(parseListDatasetsResponse({ ok: true, data: [{ slug: 'jesus' }] })).toBeNull();
    expect(parseGetDatasetResponse({ ok: false, code: 'LEAK' })).toBeNull();
    expect(parseListDatasetsResponse({ ok: false, code: 'READ_FAILED' })).toEqual({
      ok: false,
      code: 'READ_FAILED',
    });
  });
});

describe('formatReference', () => {
  it('joins book, chapter and verses', () => {
    expect(formatReference({ book: 'Деяния', chapter: 2, verses: '1–4' })).toBe(
      'Деяния 2:1–4',
    );
  });
});
