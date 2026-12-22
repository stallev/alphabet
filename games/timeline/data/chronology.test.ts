import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  buildChronology,
  buildChronologyEntries,
  buildChronologyGroups,
  groupIndices,
  orderIndices,
} from '@/games/timeline/data/chronology';
import { normalizeActsSource, normalizeJesusSource } from '@/games/timeline/data/normalize';
import { ORDERED_EXTERNAL_IDS } from '@/games/timeline/data/ordered-ids';

function readSource(relativePath: string): unknown {
  return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), relativePath), 'utf8'));
}

const jesusDataset = () => normalizeJesusSource(readSource('docs/source_data/timeline/jesus/events.json'));
const actsDataset = () => normalizeActsSource(readSource('docs/source_data/timeline/acts/chronology.json'));

describe('chronology order', () => {
  it('equals the pinned externalId order for both slugs', () => {
    expect(buildChronology(jesusDataset())).toEqual([...ORDERED_EXTERNAL_IDS.jesus]);
    expect(buildChronology(actsDataset())).toEqual([...ORDERED_EXTERNAL_IDS.acts]);
  });

  it('numbers ranks densely from 1', () => {
    for (const entries of [buildChronologyEntries(jesusDataset()), buildChronologyEntries(actsDataset())]) {
      expect(entries.map((entry) => entry.chronologyOrder)).toEqual(entries.map((_, i) => i + 1));
    }
  });

  it('places acts ranks 18,23,24,19 in the corrected order', () => {
    const dataset = actsDataset();
    const rankByIndex = new Map(
      buildChronology(dataset).map((externalId, position) => [
        dataset.events.find((event) => event.externalId === externalId)!.index,
        position + 1,
      ]),
    );
    expect([18, 23, 24, 19, 20, 21, 22, 25].map((index) => rankByIndex.get(index))).toEqual([
      18, 19, 20, 21, 22, 23, 24, 25,
    ]);
  });

  it('keeps jesus in ascending i order', () => {
    expect(orderIndices('jesus', Array.from({ length: 58 }, (_, i) => i + 1))).toEqual(
      Array.from({ length: 58 }, (_, i) => i + 1),
    );
  });
});

describe('chronology groups', () => {
  it('has the documented membership counts', () => {
    expect(buildChronologyGroups(jesusDataset()).map((group) => group.externalIds.length)).toEqual([2, 4, 2, 22, 12]);
    expect(buildChronologyGroups(actsDataset()).map((group) => group.externalIds.length)).toEqual([2, 2, 5, 8, 15, 7, 4, 3]);
  });

  it('has 42 / 46 memberships and 17 / 66 events outside groups', () => {
    for (const [dataset, outside] of [[jesusDataset(), 17], [actsDataset(), 66]] as const) {
      const groups = buildChronologyGroups(dataset);
      const memberships = groups.reduce((sum, group) => sum + group.externalIds.length, 0);
      const union = new Set(groups.flatMap((group) => group.externalIds));
      expect(memberships).toBe(dataset.events.length === 58 ? 42 : 46);
      expect(dataset.events.length - union.size).toBe(outside);
    }
  });

  it('overlaps J2 and J4 only at i=13', () => {
    const dataset = jesusDataset();
    const groups = buildChronologyGroups(dataset);
    const j2 = new Set(groups.find((group) => group.id === 'J2')!.externalIds);
    const j4 = new Set(groups.find((group) => group.id === 'J4')!.externalIds);
    const shared = [...j2].filter((externalId) => j4.has(externalId));
    const id13 = dataset.events.find((event) => event.index === 13)!.externalId;
    expect(shared).toEqual([id13]);
  });

  it('marks the documented incompatible pairs', () => {
    for (const [dataset, left, right, incompatible] of [
      [jesusDataset(), 5, 13, true],
      [jesusDataset(), 5, 14, false],
      [jesusDataset(), 9, 48, true],
      [actsDataset(), 23, 19, true],
    ] as const) {
      const groups = buildChronologyGroups(dataset);
      const id = (index: number) => dataset.events.find((event) => event.index === index)!.externalId;
      const together = groups.some((group) => group.externalIds.includes(id(left)) && group.externalIds.includes(id(right)));
      expect(together).toBe(incompatible);
    }
  });

  it('exposes groups as i arrays in table order for the checksum', () => {
    expect(groupIndices('jesus')[0]).toEqual([3, 4]);
    expect(groupIndices('acts')[2]).toEqual([19, 20, 21, 23, 24]);
    expect(groupIndices('jesus')[3][0]).toBe(13);
    expect(groupIndices('jesus')[3].at(-1)).toBe(34);
  });
});
