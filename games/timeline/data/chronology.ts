import { TimelineImportError, type NormalizedDataset } from '@/games/timeline/data/normalize';
import type { TimelineSlug } from '@/games/timeline/validators/source';

/**
 * Игровая последовательность и группы несовместимых событий.
 * Правила используют исходный номер прототипа i, не sourceOrder.
 */

export type GroupRule = {
  id: string;
  /** Включительные диапазоны i в порядке перечисления. */
  ranges: readonly (readonly [number, number])[];
};

export const CHRONOLOGY_GROUP_RULES: Record<TimelineSlug, readonly GroupRule[]> = {
  jesus: [
    { id: 'J1', ranges: [[3, 4]] },
    { id: 'J2', ranges: [[5, 7], [13, 13]] },
    { id: 'J3', ranges: [[9, 9], [48, 48]] },
    { id: 'J4', ranges: [[13, 34]] },
    { id: 'J5', ranges: [[35, 46]] },
  ],
  acts: [
    { id: 'A1', ranges: [[11, 12]] },
    { id: 'A2', ranges: [[13, 14]] },
    { id: 'A3', ranges: [[19, 21], [23, 24]] },
    { id: 'A4', ranges: [[33, 40]] },
    { id: 'A5', ranges: [[54, 68]] },
    { id: 'A6', ranges: [[69, 75]] },
    { id: 'A7', ranges: [[96, 99]] },
    { id: 'A8', ranges: [[105, 107]] },
  ],
};

export const TIMELINE_EVENT_COUNTS: Record<TimelineSlug, number> = {
  jesus: 58,
  acts: 112,
};

/** Поправка порядка acts: арест и речь Стефана предшествуют гибели. */
export const ACTS_ORDER_CORRECTION = [23, 24, 19, 20, 21, 22] as const;

export type ChronologyEntry = {
  externalId: string;
  /** Ранг в игровой последовательности от 1. */
  chronologyOrder: number;
};

export type ChronologyGroup = {
  id: string;
  externalIds: string[];
};

function fail(slug: TimelineSlug, field: string, index?: number): never {
  throw new TimelineImportError('INVALID_INDEX_SEQUENCE', slug, index, field);
}

export function expandGroupIndices(rule: GroupRule, slug: TimelineSlug): number[] {
  const indices = rule.ranges.flatMap(([from, to]) => {
    const range: number[] = [];
    for (let index = from; index <= to; index += 1) range.push(index);
    return range;
  });
  if (new Set(indices).size !== indices.length) fail(slug, `groups.${rule.id}`);
  return indices;
}

/** Группы в порядке таблицы как массивы i (вход checksum). */
export function groupIndices(slug: TimelineSlug): number[][] {
  return CHRONOLOGY_GROUP_RULES[slug].map((rule) => expandGroupIndices(rule, slug));
}

function indexToExternalId(dataset: NormalizedDataset): Map<number, string> {
  const map = new Map<number, string>();
  for (const event of dataset.events) {
    if (map.has(event.index)) fail(dataset.slug, 'i', event.index);
    map.set(event.index, event.externalId);
  }
  return map;
}

function assertFullSequence(slug: TimelineSlug, indices: readonly number[]): void {
  const expected = TIMELINE_EVENT_COUNTS[slug];
  const seen = new Set(indices);
  if (indices.length !== expected || seen.size !== expected) fail(slug, 'i');
  for (let index = 1; index <= expected; index += 1) {
    if (!seen.has(index)) fail(slug, 'i');
  }
}

/** Игровой порядок i: jesus по возрастанию, acts с поправкой после 18. */
export function orderIndices(slug: TimelineSlug, indices: readonly number[]): number[] {
  assertFullSequence(slug, indices);
  const sorted = [...indices].sort((left, right) => left - right);
  if (slug === 'jesus') return sorted;
  const head = sorted.filter((index) => index <= 18);
  const corrected = ACTS_ORDER_CORRECTION.filter((index) => sorted.includes(index));
  const tail = sorted.filter((index) => index > 24);
  return [...head, ...corrected, ...tail];
}

/** externalId в игровом порядке по slug. */
export function buildChronology(dataset: NormalizedDataset): string[] {
  const byIndex = indexToExternalId(dataset);
  return orderIndices(
    dataset.slug,
    dataset.events.map((event) => event.index),
  ).map((index) => byIndex.get(index)!);
}

/** Ранг каждого события от 1 в игровом порядке. */
export function buildChronologyEntries(dataset: NormalizedDataset): ChronologyEntry[] {
  return buildChronology(dataset).map((externalId, position) => ({
    externalId,
    chronologyOrder: position + 1,
  }));
}

/** Членства в группах: externalId в порядке i внутри группы. */
export function buildChronologyGroups(dataset: NormalizedDataset): ChronologyGroup[] {
  const byIndex = indexToExternalId(dataset);
  return CHRONOLOGY_GROUP_RULES[dataset.slug].map((rule) => {
    const externalIds = expandGroupIndices(rule, dataset.slug).map((index) => {
      const externalId = byIndex.get(index);
      if (!externalId) fail(dataset.slug, `groups.${rule.id}`, index);
      return externalId;
    });
    return { id: rule.id, externalIds };
  });
}
