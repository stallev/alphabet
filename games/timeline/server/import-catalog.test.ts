import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { PrismaClient } from '@/generated/client';
import { TimelineImportError, type TimelineImportErrorCode } from '@/games/timeline/data/normalize';
import {
  prepareAllSources,
  TIMELINE_SOURCE_PATHS,
  type PreparedDataset,
} from '@/games/timeline/data/prepare-import';
import { importCatalog } from '@/games/timeline/server/import-catalog';
import type { TimelineSlug } from '@/games/timeline/validators/source';

type Row = Record<string, unknown>;

function readSource(slug: TimelineSlug): unknown {
  return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), TIMELINE_SOURCE_PATHS[slug]), 'utf8'));
}

const prepared = () => prepareAllSources(readSource);

function pick(row: Row, select?: Record<string, boolean>): Row {
  if (!select) return { ...row };
  return Object.fromEntries(
    Object.entries(select)
      .filter(([, included]) => included)
      .map(([key]) => [key, row[key]]),
  );
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

class FakeDatabase {
  datasets: Row[] = [];
  events: Row[] = [];
  translations: Row[] = [];
  references: Row[] = [];
  rules: Row[] = [];
  commits = 0;
  rollbacks = 0;
  nextTransactionError: unknown;
  failCreateMany = new Map<string, { error: Error; skip: number }>();

  maybeFail(table: string) {
    const failure = this.failCreateMany.get(table);
    if (!failure) return;
    if (failure.skip > 0) {
      failure.skip -= 1;
      return;
    }
    throw failure.error;
  }

  snapshot() {
    return clone({
      datasets: this.datasets,
      events: this.events,
      translations: this.translations,
      references: this.references,
      rules: this.rules,
    });
  }

  restore(snapshot: ReturnType<FakeDatabase['snapshot']>) {
    this.datasets = snapshot.datasets;
    this.events = snapshot.events;
    this.translations = snapshot.translations;
    this.references = snapshot.references;
    this.rules = snapshot.rules;
  }

  datasetKey(row: Row) {
    return `${row.slug}\u0000${row.version}`;
  }

  eventKey(row: Row) {
    return `${row.slug}\u0000${row.version}\u0000${row.externalId}`;
  }

  insert(table: string, rows: Row[]) {
    const target = this[table as keyof FakeDatabase] as Row[];
    for (const row of rows) {
      if (table === 'datasets' && target.some((item) => this.datasetKey(item) === this.datasetKey(row))) {
        throw { code: 'P2002' };
      }
      if (table === 'events') {
        if (target.some((item) => this.eventKey(item) === this.eventKey(row))) throw { code: 'P2002' };
        if (target.some((item) => item.slug === row.slug && item.version === row.version && item.sourceOrder === row.sourceOrder)) throw { code: 'P2002' };
        if (target.some((item) => item.slug === row.slug && item.version === row.version && item.chronologyOrder === row.chronologyOrder)) throw { code: 'P2002' };
      }
      target.push(clone(row));
    }
  }

  findMany(table: string, where: Row, select?: Record<string, boolean>, orderBy?: Record<string, 'asc' | 'desc'>) {
    const target = this[table as keyof FakeDatabase] as Row[];
    let rows = target.filter((row) =>
      Object.entries(where).every(([key, value]) =>
        value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)
          ? Object.entries(value as Row).every(([innerKey, innerValue]) => row[innerKey] === innerValue)
          : row[key] === value,
      ),
    );
    if (orderBy) {
      const [field, direction] = Object.entries(orderBy)[0];
      rows = [...rows].sort((left, right) =>
        direction === 'asc'
          ? Number(left[field]) - Number(right[field]) || String(left[field]).localeCompare(String(right[field]))
          : Number(right[field]) - Number(left[field]),
      );
    }
    return rows.map((row) => pick(row, select));
  }

  tx() {
    return {
      timelineDataset: {
        findUnique: async ({ where, select }: { where: Row; select?: Record<string, boolean> }) => {
          const { slug, version } = where.slug_version as Row;
          const row = this.datasets.find((item) => item.slug === slug && item.version === version);
          return row ? pick(row, select) : null;
        },
        findFirst: async ({ where, select }: { where: Row; select?: Record<string, boolean> }) => {
          const row = this.datasets.find((item) =>
            Object.entries(where).every(([key, value]) => item[key] === value),
          );
          return row ? pick(row, select) : null;
        },
        create: async ({ data }: { data: Row }) => {
          this.insert('datasets', [data]);
          return data;
        },
        update: async ({ where, data, select }: { where: Row; data: Row; select?: Record<string, boolean> }) => {
          const { slug, version } = where.slug_version as Row;
          const row = this.datasets.find((item) => item.slug === slug && item.version === version);
          if (!row) throw { code: 'P2025' };
          if (data.published === true && this.datasets.some((item) => item.slug === slug && item.published === true && item !== row)) {
            throw { code: 'P2002' };
          }
          Object.assign(row, data);
          return pick(row, select);
        },
      },
      timelineEvent: {
        createMany: async ({ data }: { data: Row[] }) => {
          this.maybeFail('events');
          this.insert('events', data);
          return { count: data.length };
        },
        findMany: async ({ where, select, orderBy }: { where: Row; select?: Record<string, boolean>; orderBy?: Record<string, 'asc' | 'desc'> }) =>
          this.findMany('events', where, select, orderBy),
      },
      timelineEventTranslation: {
        createMany: async ({ data }: { data: Row[] }) => {
          this.maybeFail('translations');
          this.insert('translations', data);
          return { count: data.length };
        },
        findMany: async ({ where, select }: { where: Row; select?: Record<string, boolean> }) =>
          this.findMany('translations', where, select),
      },
      timelineEventReference: {
        createMany: async ({ data }: { data: Row[] }) => {
          this.maybeFail('references');
          this.insert('references', data);
          return { count: data.length };
        },
        findMany: async ({ where, select }: { where: Row; select?: Record<string, boolean> }) =>
          this.findMany('references', where, select),
      },
      timelineChronologyRule: {
        createMany: async ({ data }: { data: Row[] }) => {
          this.maybeFail('rules');
          this.insert('rules', data);
          return { count: data.length };
        },
        findMany: async ({ where, select }: { where: Row; select?: Record<string, boolean> }) =>
          this.findMany('rules', where, select),
      },
    };
  }

  client(): PrismaClient {
    return {
      $transaction: async (run: (tx: unknown) => Promise<unknown>) => {
        if (this.nextTransactionError) {
          const error = this.nextTransactionError;
          this.nextTransactionError = undefined;
          throw error;
        }
        const snapshot = this.snapshot();
        try {
          const result = await run(this.tx());
          this.commits += 1;
          return result;
        } catch (error) {
          this.restore(snapshot);
          this.rollbacks += 1;
          throw error;
        }
      },
    } as unknown as PrismaClient;
  }
}

function expectCode(error: unknown, code: TimelineImportErrorCode): void {
  expect(error).toBeInstanceOf(TimelineImportError);
  expect((error as TimelineImportError).code).toBe(code);
}

async function expectRejects(promise: Promise<unknown>, code: TimelineImportErrorCode): Promise<void> {
  try {
    await promise;
  } catch (error) {
    expectCode(error, code);
    return;
  }
  throw new Error(`expected rejection ${code}`);
}

describe('importCatalog on the fake store', () => {
  it('creates and publishes both datasets atomically', async () => {
    const db = new FakeDatabase();
    const result = await importCatalog(db.client(), prepared(), { mode: 'apply-test' });
    expect(result.createdDatasets).toBe(2);
    expect(result.skippedDatasets).toBe(0);
    expect(result.createdEvents).toBe(170);
    expect(result.datasets.map((dataset) => dataset.published)).toEqual([true, true]);
    expect(db.datasets).toHaveLength(2);
    expect(db.events).toHaveLength(170);
    expect(db.translations).toHaveLength(170);
    expect(db.references).toHaveLength(260);
    expect(db.rules).toHaveLength(88);
  });

  it('repeats as 0 inserts and 170 skipped events', async () => {
    const db = new FakeDatabase();
    await importCatalog(db.client(), prepared(), { mode: 'apply-test' });
    const before = db.snapshot();
    const result = await importCatalog(db.client(), prepared(), { mode: 'apply-test' });
    expect(result.createdDatasets).toBe(0);
    expect(result.skippedDatasets).toBe(2);
    expect(result.createdEvents).toBe(0);
    expect(result.skippedEvents).toBe(170);
    expect(db.snapshot()).toEqual(before);
    expect(db.datasets.every((dataset) => dataset.published === true)).toBe(true);
  });

  it('rejects a checksum conflict without writing', async () => {
    const db = new FakeDatabase();
    await importCatalog(db.client(), prepared(), { mode: 'apply-test' });
    const before = db.snapshot();
    const datasets = prepared();
    const tampered: PreparedDataset = { ...datasets[0], checksum: 'f'.repeat(64) };
    await expectRejects(
      importCatalog(db.client(), [tampered, datasets[1]], { mode: 'apply-test' }),
      'VERSION_CONFLICT',
    );
    expect(db.snapshot()).toEqual(before);
  });

  it('rejects an incomplete existing dataset', async () => {
    const db = new FakeDatabase();
    await importCatalog(db.client(), prepared(), { mode: 'apply-test' });
    db.events.pop();
    await expectRejects(
      importCatalog(db.client(), prepared(), { mode: 'apply-test' }),
      'VERSION_CONFLICT',
    );
  });

  it('rolls back the first dataset when the second fails', async () => {
    const db = new FakeDatabase();
    db.failCreateMany.set('events', { error: new Error('second dataset failed'), skip: 1 });
    await expectRejects(
      importCatalog(db.client(), prepared(), { mode: 'apply-test', maxAttempts: 1 }),
      'IMPORT_FAILED',
    );
    expect(db.datasets).toHaveLength(0);
    expect(db.events).toHaveLength(0);
    expect(db.rollbacks).toBe(1);
  });

  it('retries a serialization conflict and reads again', async () => {
    const db = new FakeDatabase();
    db.nextTransactionError = { code: 'P2034' };
    const result = await importCatalog(db.client(), prepared(), { mode: 'apply-test' });
    expect(result.createdDatasets).toBe(2);
    expect(db.commits).toBe(1);
  });

  it('creates v1 unpublished when another version is published', async () => {
    const db = new FakeDatabase();
    db.datasets.push({ slug: 'jesus', version: 2, published: true, checksum: 'a'.repeat(64), metadata: {} });
    const result = await importCatalog(db.client(), prepared(), { mode: 'apply-test' });
    const jesus = result.datasets.find((dataset) => dataset.slug === 'jesus')!;
    expect(jesus.status).toBe('created');
    expect(jesus.published).toBe(false);
    expect(result.datasets.find((dataset) => dataset.slug === 'acts')!.published).toBe(true);
  });

  it('refuses production import over another version or a withdrawn publication', async () => {
    const db = new FakeDatabase();
    db.datasets.push({ slug: 'jesus', version: 2, published: true, checksum: 'a'.repeat(64), metadata: {} });
    await expectRejects(
      importCatalog(db.client(), prepared(), { mode: 'apply-production', maxAttempts: 1 }),
      'VERSION_CONFLICT',
    );

    const withdrawn = new FakeDatabase();
    await importCatalog(withdrawn.client(), prepared(), { mode: 'apply-test' });
    withdrawn.datasets[0].published = false;
    await expectRejects(
      importCatalog(withdrawn.client(), prepared(), { mode: 'apply-production', maxAttempts: 1 }),
      'VERSION_CONFLICT',
    );
  });
});
