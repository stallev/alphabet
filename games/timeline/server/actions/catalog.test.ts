import { beforeEach, describe, expect, it, vi } from 'vitest';

const dalMock = vi.hoisted(() => ({
  listPublishedDatasets: vi.fn(),
  getPublishedDataset: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/games/timeline/server/catalog.server', () => dalMock);

import { getDataset } from './get-dataset';
import { listDatasets } from './list-datasets';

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

beforeEach(() => {
  vi.clearAllMocks();
});

describe('listDatasets', () => {
  it('serves a guest the published slice without any session check', async () => {
    dalMock.listPublishedDatasets.mockResolvedValue({ ok: true, data: [summary] });

    expect(await listDatasets('ru')).toEqual({ ok: true, data: [summary] });
    expect(dalMock.listPublishedDatasets).toHaveBeenCalledWith('ru');
  });

  it('rejects an invalid locale before the DAL', async () => {
    expect(await listDatasets('de')).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(await listDatasets({ locale: 'ru' })).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(dalMock.listPublishedDatasets).not.toHaveBeenCalled();
  });

  it('passes a NOT_AVAILABLE result through', async () => {
    dalMock.listPublishedDatasets.mockResolvedValue({ ok: false, code: 'NOT_AVAILABLE' });
    expect(await listDatasets('en')).toEqual({ ok: false, code: 'NOT_AVAILABLE' });
  });

  it('turns an exception into READ_FAILED without exposing details', async () => {
    dalMock.listPublishedDatasets.mockRejectedValue(new Error('db password leaked'));

    const result = await listDatasets('ru');

    expect(result).toEqual({ ok: false, code: 'READ_FAILED' });
    expect(JSON.stringify(result)).not.toContain('password');
  });
});

describe('getDataset', () => {
  it('returns the detail DTO for a valid request', async () => {
    dalMock.getPublishedDataset.mockResolvedValue({ ok: true, data: detail });

    expect(await getDataset({ slug: 'jesus', version: 1, locale: 'en' })).toEqual({
      ok: true,
      data: detail,
    });
    expect(dalMock.getPublishedDataset).toHaveBeenCalledWith({
      slug: 'jesus',
      version: 1,
      locale: 'en',
    });
  });

  it('rejects extra fields and a non-positive version before the DAL', async () => {
    expect(
      await getDataset({ slug: 'jesus', version: 1, locale: 'ru', metadata: true }),
    ).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(await getDataset({ slug: 'jesus', version: -1, locale: 'ru' })).toEqual({
      ok: false,
      code: 'BAD_INPUT',
    });
    expect(await getDataset(null)).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(dalMock.getPublishedDataset).not.toHaveBeenCalled();
  });

  it('passes a removed version result through', async () => {
    dalMock.getPublishedDataset.mockResolvedValue({ ok: false, code: 'NOT_AVAILABLE' });
    expect(await getDataset({ slug: 'acts', version: 1, locale: 'ru' })).toEqual({
      ok: false,
      code: 'NOT_AVAILABLE',
    });
  });

  it('turns an exception into READ_FAILED without exposing details', async () => {
    dalMock.getPublishedDataset.mockRejectedValue(new Error('postgres://secret'));

    const result = await getDataset({ slug: 'acts', version: 1, locale: 'ru' });

    expect(result).toEqual({ ok: false, code: 'READ_FAILED' });
    expect(JSON.stringify(result)).not.toContain('secret');
  });
});
