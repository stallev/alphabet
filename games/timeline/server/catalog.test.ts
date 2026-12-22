import { beforeEach, describe, expect, it, vi } from 'vitest';

const prismaMock = vi.hoisted(() => ({
  timelineDataset: { findMany: vi.fn(), findFirst: vi.fn() },
  timelineEventTranslation: { groupBy: vi.fn() },
  timelineEvent: { findMany: vi.fn() },
}));

vi.mock('server-only', () => ({}));
vi.mock('@/server/db/client', () => ({ prisma: prismaMock }));

import { getPublishedDataset, listPublishedDatasets } from './catalog.server';

const translationsFor = (slug: string, version: number, locale: string, count: number) => ({
  slug,
  version,
  locale,
  _count: { _all: count },
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('listPublishedDatasets', () => {
  it('rejects invalid locale without touching the database', async () => {
    expect(await listPublishedDatasets('de')).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(prismaMock.timelineDataset.findMany).not.toHaveBeenCalled();
  });

  it('reads only published datasets and returns an empty list when there are none', async () => {
    prismaMock.timelineDataset.findMany.mockResolvedValue([]);
    expect(await listPublishedDatasets('ru')).toEqual({ ok: true, data: [] });
    expect(prismaMock.timelineDataset.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { published: true } }),
    );
  });

  it('orders jesus then acts regardless of database order and keeps only DTO fields', async () => {
    prismaMock.timelineDataset.findMany.mockResolvedValue([
      { slug: 'acts', version: 2, _count: { events: 112 } },
      { slug: 'jesus', version: 1, _count: { events: 58 } },
    ]);
    prismaMock.timelineEventTranslation.groupBy.mockResolvedValue([
      translationsFor('acts', 2, 'ru', 112),
      translationsFor('acts', 2, 'en', 112),
      translationsFor('jesus', 1, 'ru', 58),
      translationsFor('jesus', 1, 'en', 58),
    ]);

    const result = await listPublishedDatasets('en');

    expect(result).toEqual({
      ok: true,
      data: [
        { slug: 'jesus', version: 1, count: 58, contentLocale: 'en' },
        { slug: 'acts', version: 2, count: 112, contentLocale: 'en' },
      ],
    });
    if (result.ok) {
      expect(Object.keys(result.data[0]).sort()).toEqual([
        'contentLocale',
        'count',
        'slug',
        'version',
      ]);
    }
  });

  it('falls back to ru for the whole dataset when the EN translation is incomplete', async () => {
    prismaMock.timelineDataset.findMany.mockResolvedValue([
      { slug: 'jesus', version: 1, _count: { events: 58 } },
    ]);
    prismaMock.timelineEventTranslation.groupBy.mockResolvedValue([
      translationsFor('jesus', 1, 'ru', 58),
      translationsFor('jesus', 1, 'en', 57),
    ]);

    expect(await listPublishedDatasets('en')).toEqual({
      ok: true,
      data: [{ slug: 'jesus', version: 1, count: 58, contentLocale: 'ru' }],
    });
  });

  it('returns INVALID_DATA when RU translations are incomplete', async () => {
    prismaMock.timelineDataset.findMany.mockResolvedValue([
      { slug: 'jesus', version: 1, _count: { events: 58 } },
    ]);
    prismaMock.timelineEventTranslation.groupBy.mockResolvedValue([
      translationsFor('jesus', 1, 'ru', 57),
    ]);

    expect(await listPublishedDatasets('ru')).toEqual({
      ok: false,
      code: 'INVALID_DATA',
    });
  });

  it('returns INVALID_DATA for a published slug outside the catalog', async () => {
    prismaMock.timelineDataset.findMany.mockResolvedValue([
      { slug: 'unknown', version: 1, _count: { events: 3 } },
    ]);
    prismaMock.timelineEventTranslation.groupBy.mockResolvedValue([]);

    expect(await listPublishedDatasets('ru')).toEqual({
      ok: false,
      code: 'INVALID_DATA',
    });
  });

  it('maps a database exception to READ_FAILED without details', async () => {
    prismaMock.timelineDataset.findMany.mockRejectedValue(
      new Error('connect ECONNREFUSED postgres://secret'),
    );

    const result = await listPublishedDatasets('ru');

    expect(result).toEqual({ ok: false, code: 'READ_FAILED' });
    expect(JSON.stringify(result)).not.toContain('secret');
  });
});

describe('getPublishedDataset', () => {
  it('rejects extra fields and invalid versions without touching the database', async () => {
    expect(
      await getPublishedDataset({ slug: 'jesus', version: 1, locale: 'ru', extra: true }),
    ).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(
      await getPublishedDataset({ slug: 'jesus', version: 0, locale: 'ru' }),
    ).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(prismaMock.timelineDataset.findFirst).not.toHaveBeenCalled();
  });

  it('queries a published version only and hides a missing or removed dataset', async () => {
    prismaMock.timelineDataset.findFirst.mockResolvedValue(null);

    expect(
      await getPublishedDataset({ slug: 'acts', version: 3, locale: 'ru' }),
    ).toEqual({ ok: false, code: 'NOT_AVAILABLE' });
    expect(prismaMock.timelineDataset.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { slug: 'acts', version: 3, published: true },
      }),
    );
  });

  it('falls back to ru and projects events with first reference and sorted groups', async () => {
    prismaMock.timelineDataset.findFirst.mockResolvedValue({
      slug: 'jesus',
      version: 1,
      _count: { events: 2 },
    });
    prismaMock.timelineEventTranslation.groupBy.mockResolvedValue([
      translationsFor('jesus', 1, 'ru', 2),
      translationsFor('jesus', 1, 'en', 1),
    ]);
    prismaMock.timelineEvent.findMany.mockResolvedValue([
      {
        externalId: 'nativity',
        chronologyOrder: 1,
        translations: [{ title: 'Рождество' }],
        references: [{ book: 'Матфея', chapter: 1, verses: '1' }],
        chronologyRules: [{ groupId: 'J2' }, { groupId: 'J1' }],
      },
      {
        externalId: 'presentation',
        chronologyOrder: 2,
        translations: [{ title: 'Сретение' }],
        references: [{ book: 'Луки', chapter: 2, verses: '22–38' }],
        chronologyRules: [],
      },
    ]);

    const result = await getPublishedDataset({ slug: 'jesus', version: 1, locale: 'en' });

    expect(result).toEqual({
      ok: true,
      data: {
        slug: 'jesus',
        version: 1,
        count: 2,
        contentLocale: 'ru',
        events: [
          {
            id: 'nativity',
            title: 'Рождество',
            rank: 1,
            reference: 'Матфея 1:1',
            groups: ['J1', 'J2'],
          },
          {
            id: 'presentation',
            title: 'Сретение',
            rank: 2,
            reference: 'Луки 2:22–38',
            groups: [],
          },
        ],
      },
    });
    expect(prismaMock.timelineEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { slug: 'jesus', version: 1 },
        orderBy: { chronologyOrder: 'asc' },
        select: expect.objectContaining({
          translations: expect.objectContaining({ where: { locale: 'ru' } }),
        }),
      }),
    );
    if (result.ok) {
      expect(Object.keys(result.data).sort()).toEqual([
        'contentLocale',
        'count',
        'events',
        'slug',
        'version',
      ]);
      expect(Object.keys(result.data.events[0]).sort()).toEqual([
        'groups',
        'id',
        'rank',
        'reference',
        'title',
      ]);
    }
  });

  it('returns INVALID_DATA when a translation or reference is missing', async () => {
    prismaMock.timelineDataset.findFirst.mockResolvedValue({
      slug: 'jesus',
      version: 1,
      _count: { events: 1 },
    });
    prismaMock.timelineEventTranslation.groupBy.mockResolvedValue([
      translationsFor('jesus', 1, 'ru', 1),
    ]);
    prismaMock.timelineEvent.findMany.mockResolvedValue([
      {
        externalId: 'nativity',
        chronologyOrder: 1,
        translations: [],
        references: [{ book: 'Матфея', chapter: 1, verses: '1' }],
        chronologyRules: [],
      },
    ]);

    expect(
      await getPublishedDataset({ slug: 'jesus', version: 1, locale: 'ru' }),
    ).toEqual({ ok: false, code: 'INVALID_DATA' });
  });

  it('returns INVALID_DATA when the event count differs from the dataset count', async () => {
    prismaMock.timelineDataset.findFirst.mockResolvedValue({
      slug: 'jesus',
      version: 1,
      _count: { events: 2 },
    });
    prismaMock.timelineEventTranslation.groupBy.mockResolvedValue([
      translationsFor('jesus', 1, 'ru', 2),
    ]);
    prismaMock.timelineEvent.findMany.mockResolvedValue([
      {
        externalId: 'nativity',
        chronologyOrder: 1,
        translations: [{ title: 'Рождество' }],
        references: [{ book: 'Матфея', chapter: 1, verses: '1' }],
        chronologyRules: [],
      },
    ]);

    expect(
      await getPublishedDataset({ slug: 'jesus', version: 1, locale: 'ru' }),
    ).toEqual({ ok: false, code: 'INVALID_DATA' });
  });

  it('maps a database exception to READ_FAILED without details', async () => {
    prismaMock.timelineDataset.findFirst.mockRejectedValue(
      new Error('postgres://user:password@host'),
    );

    const result = await getPublishedDataset({ slug: 'acts', version: 1, locale: 'ru' });

    expect(result).toEqual({ ok: false, code: 'READ_FAILED' });
    expect(JSON.stringify(result)).not.toContain('password');
  });
});
