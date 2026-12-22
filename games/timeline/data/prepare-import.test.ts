import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { ORDERED_EXTERNAL_IDS } from '@/games/timeline/data/ordered-ids';
import {
  assertApplyProductionEnvironment,
  assertApplyTestEnvironment,
  computeChecksum,
  formatDryRunReport,
  parseImportArgs,
  prepareAllSources,
  prepareDataset,
  TIMELINE_SOURCE_PATHS,
  type PreparedDataset,
} from '@/games/timeline/data/prepare-import';
import { TimelineImportError, type TimelineImportErrorCode } from '@/games/timeline/data/normalize';
import type { TimelineSlug } from '@/games/timeline/validators/source';

function readSource(slug: TimelineSlug): unknown {
  return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), TIMELINE_SOURCE_PATHS[slug]), 'utf8'));
}

function prepared(): PreparedDataset[] {
  return prepareAllSources(readSource);
}

function expectCode(run: () => unknown, code: TimelineImportErrorCode): void {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(TimelineImportError);
    expect((error as TimelineImportError).code).toBe(code);
    return;
  }
  throw new Error(`expected ${code}`);
}

describe('prepare import', () => {
  it('prepares both datasets with counts, groups and a sha-256 checksum', () => {
    const datasets = prepared();
    expect(datasets.map((dataset) => dataset.slug)).toEqual(['jesus', 'acts']);
    expect(datasets.map((dataset) => dataset.events.length)).toEqual([58, 112]);
    expect(datasets.map((dataset) => dataset.events.reduce((sum, event) => sum + event.refs.length, 0))).toEqual([142, 118]);
    expect(datasets.map((dataset) => dataset.groups.length)).toEqual([5, 8]);
    for (const dataset of datasets) {
      expect(dataset.version).toBe(1);
      expect(dataset.checksum).toMatch(/^[0-9a-f]{64}$/);
      expect(dataset.events.map((event) => event.chronologyOrder)).toEqual(
        dataset.events.map((_, index) => index + 1),
      );
    }
  });

  it('matches the pinned normalization equality without metadata', () => {
    for (const dataset of prepared()) {
      expect(dataset.events.map((event) => event.externalId)).toEqual([
        ...ORDERED_EXTERNAL_IDS[dataset.slug],
      ]);
    }
  });

  it('is deterministic and sensitive to order and source changes', () => {
    const first = prepared();
    const second = prepared();
    expect(second.map((dataset) => dataset.checksum)).toEqual(first.map((dataset) => dataset.checksum));
    const changedOrder = computeChecksum({
      slug: 'jesus',
      version: 1,
      source: first[0].metadata,
      orderedGroups: [[3, 4]],
      orderedExternalIds: ['a', 'b'],
    });
    const changedOrderAgain = computeChecksum({
      slug: 'jesus',
      version: 1,
      source: first[0].metadata,
      orderedGroups: [[4, 3]],
      orderedExternalIds: ['a', 'b'],
    });
    expect(changedOrder).not.toBe(changedOrderAgain);
    const raw = readSource('jesus') as Record<string, unknown>[];
    raw[0].summary = `${raw[0].summary} `;
    const changedSource = prepareDataset('jesus', raw);
    expect(changedSource.checksum).not.toBe(first[0].checksum);
  });

  it('prints only counters and checksums in the dry-run report', () => {
    const lines = formatDryRunReport(prepared());
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^dry-run jesus v1: events=58 refs=142 groups=5 checksum=[0-9a-f]{64}$/);
    expect(lines[1]).toMatch(/^dry-run acts v1: events=112 refs=118 groups=8 checksum=[0-9a-f]{64}$/);
  });
});

describe('import CLI arguments', () => {
  it('accepts exactly one known mode flag', () => {
    expect(parseImportArgs(['--dry-run'])).toBe('dry-run');
    expect(parseImportArgs(['--apply-test'])).toBe('apply-test');
    expect(parseImportArgs(['--apply-production'])).toBe('apply-production');
  });

  it('rejects a foreign flag or extra arguments', () => {
    expectCode(() => parseImportArgs([]), 'INVALID_ARGUMENTS');
    expectCode(() => parseImportArgs(['--db-push']), 'INVALID_ARGUMENTS');
    expectCode(() => parseImportArgs(['--dry-run', '--apply-test']), 'INVALID_ARGUMENTS');
    expectCode(() => parseImportArgs(['--dry-run', 'extra']), 'INVALID_ARGUMENTS');
  });
});

describe('apply environment guards', () => {
  const testEnv = {
    DATABASE_URL: 'postgresql://timeline-test',
    TIMELINE_TEST_DATABASE: 'postgresql://timeline-test',
  };

  it('accepts --apply-test only with the explicit matching test database', () => {
    expect(() => assertApplyTestEnvironment(testEnv)).not.toThrow();
    expectCode(() => assertApplyTestEnvironment({ DATABASE_URL: testEnv.DATABASE_URL }), 'ENVIRONMENT_NOT_CONFIRMED');
    expectCode(
      () => assertApplyTestEnvironment({ ...testEnv, DATABASE_URL: 'postgresql://other' }),
      'ENVIRONMENT_NOT_CONFIRMED',
    );
  });

  it('accepts --apply-production only with approved checksums and no test flags', () => {
    const datasets = prepared();
    const env = {
      TIMELINE_JESUS_CHECKSUM: datasets[0].checksum,
      TIMELINE_ACTS_CHECKSUM: datasets[1].checksum,
    };
    expect(() => assertApplyProductionEnvironment(env, datasets)).not.toThrow();
    expectCode(
      () => assertApplyProductionEnvironment({ ...env, TIMELINE_TEST_DATABASE: 'postgresql://timeline-test' }, datasets),
      'PRODUCTION_GUARD',
    );
    expectCode(
      () => assertApplyProductionEnvironment({ ...env, TIMELINE_INTEGRATION: '1' }, datasets),
      'PRODUCTION_GUARD',
    );
    expectCode(() => assertApplyProductionEnvironment({}, datasets), 'CHECKSUM_MISMATCH');
    expectCode(
      () => assertApplyProductionEnvironment({ ...env, TIMELINE_ACTS_CHECKSUM: 'f'.repeat(64) }, datasets),
      'CHECKSUM_MISMATCH',
    );
  });
});
