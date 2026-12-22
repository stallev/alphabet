import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { PrismaClient } from '@/generated/client';
import {
  prepareAllSources,
  TIMELINE_SOURCE_PATHS,
  type PreparedDataset,
} from '@/games/timeline/data/prepare-import';
import { importCatalog } from '@/games/timeline/server/import-catalog';
import type { TimelineSlug } from '@/games/timeline/validators/source';

/**
 * Интеграционная проверка D на изолированной тестовой БД.
 * Включается только TIMELINE_INTEGRATION=1 и совпадением DATABASE_URL с TIMELINE_TEST_DATABASE.
 * Обычный npm run test не подключается к БД и не импортирует клиент.
 */

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const enabled =
  process.env.TIMELINE_INTEGRATION === '1' &&
  Boolean(process.env.TIMELINE_TEST_DATABASE) &&
  process.env.DATABASE_URL === process.env.TIMELINE_TEST_DATABASE &&
  process.env.NODE_ENV === 'test';

function readSource(slug: TimelineSlug): unknown {
  return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), TIMELINE_SOURCE_PATHS[slug]), 'utf8'));
}

function checksum(rows: unknown[]): string {
  return createHash('sha256').update(JSON.stringify(rows), 'utf8').digest('hex');
}

async function alphabetSnapshot(prisma: PrismaClient) {
  const users = await prisma.user.findMany({ select: { id: true, updatedAt: true }, orderBy: { id: 'asc' } });
  const suites = await prisma.questionSuite.findMany({ select: { id: true, updatedAt: true }, orderBy: { id: 'asc' } });
  const questions = await prisma.question.findMany({ select: { id: true, suiteId: true }, orderBy: { id: 'asc' } });
  return {
    users: users.length,
    suites: suites.length,
    questions: questions.length,
    checksum: checksum([users, suites, questions]),
  };
}

async function datasetCounts(prisma: PrismaClient, slug: TimelineSlug) {
  const where = { slug, version: 1 };
  return {
    events: await prisma.timelineEvent.count({ where }),
    translations: await prisma.timelineEventTranslation.count({ where }),
    references: await prisma.timelineEventReference.count({ where }),
    rules: await prisma.timelineChronologyRule.count({ where }),
  };
}

describe.skipIf(!enabled)('timeline import integration', () => {
  let prisma: PrismaClient;
  let datasets: PreparedDataset[] = [];

  beforeAll(async () => {
    const client = await import('@/server/db/client');
    prisma = client.prisma;
    // Восстановление: дочерние таблицы раньше родительских, только Timeline.
    await prisma.timelineChronologyRule.deleteMany({});
    await prisma.timelineEventReference.deleteMany({});
    await prisma.timelineEventTranslation.deleteMany({});
    await prisma.timelineEvent.deleteMany({});
    await prisma.timelineDataset.deleteMany({});
    datasets = prepareAllSources(readSource);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('imports 170 events, references, groups and publications without touching Alphabet', async () => {
    const alphabetBefore = await alphabetSnapshot(prisma);
    const result = await importCatalog(prisma, datasets, { mode: 'apply-test' });

    expect(result.createdDatasets).toBe(2);
    expect(result.createdEvents).toBe(170);
    expect(await datasetCounts(prisma, 'jesus')).toEqual({
      events: 58,
      translations: 58,
      references: 142,
      rules: 42,
    });
    expect(await datasetCounts(prisma, 'acts')).toEqual({
      events: 112,
      translations: 112,
      references: 118,
      rules: 46,
    });
    expect(await prisma.timelineDataset.findMany({ where: { published: true } })).toHaveLength(2);

    const firstEvent = await prisma.timelineEvent.findFirst({
      where: { slug: 'acts', version: 1, chronologyOrder: 19 },
      select: { externalId: true },
    });
    expect(firstEvent?.externalId).toBe('acts-6-8-15-stepan-arest');
    expect(
      await prisma.timelineChronologyRule.count({
        where: { slug: 'acts', version: 1, groupId: 'A3' },
      }),
    ).toBe(5);

    expect(await alphabetSnapshot(prisma)).toEqual(alphabetBefore);
  });

  it('repeats as 0 new rows and 170 skipped events', async () => {
    const before = await prisma.timelineEvent.count({});
    const result = await importCatalog(prisma, datasets, { mode: 'apply-test' });
    expect(result.createdDatasets).toBe(0);
    expect(result.skippedDatasets).toBe(2);
    expect(result.createdEvents).toBe(0);
    expect(result.skippedEvents).toBe(170);
    expect(await prisma.timelineEvent.count({})).toBe(before);
    expect(await prisma.timelineDataset.findMany({ where: { published: true } })).toHaveLength(2);
  });

  it('enforces one published version per slug', async () => {
    await prisma.timelineDataset.create({
      data: { slug: 'jesus', version: 2, published: false, checksum: 'a'.repeat(64), metadata: {} },
    });
    try {
      await expect(
        prisma.timelineDataset.update({
          where: { slug_version: { slug: 'jesus', version: 2 } },
          data: { published: true },
        }),
      ).rejects.toThrow();
    } finally {
      await prisma.timelineDataset.delete({ where: { slug_version: { slug: 'jesus', version: 2 } } });
    }
  });

  it('rolls back both datasets when one fails on an empty catalog', async () => {
    // Тестовый сброс только Timeline в порядке восстановления.
    await prisma.timelineChronologyRule.deleteMany({});
    await prisma.timelineEventReference.deleteMany({});
    await prisma.timelineEventTranslation.deleteMany({});
    await prisma.timelineEvent.deleteMany({});
    await prisma.timelineDataset.deleteMany({});

    // Сбой второго набора: повторный chronologyOrder в acts нарушает UNIQUE.
    const broken: PreparedDataset[] = [
      datasets[0],
      {
        ...datasets[1],
        events: datasets[1].events.map((event, index) =>
          index === 1 ? { ...event, chronologyOrder: datasets[1].events[0].chronologyOrder } : event,
        ),
      },
    ];
    try {
      await importCatalog(prisma, broken, { mode: 'apply-test', maxAttempts: 1 });
      throw new Error('expected import failure');
    } catch (error) {
      expect((error as { code?: string }).code).toBe('VERSION_CONFLICT');
    }
    expect(await prisma.timelineDataset.count({})).toBe(0);
    expect(await prisma.timelineEvent.count({})).toBe(0);
    expect(await prisma.timelineEventReference.count({})).toBe(0);
    expect(await prisma.timelineChronologyRule.count({})).toBe(0);
  });
});
