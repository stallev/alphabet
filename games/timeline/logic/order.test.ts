import { describe, expect, it } from 'vitest';

import { QuestionHistory, indexDataset } from './candidates';
import { buildOrderQuestion, repairSolution, type OrderMode } from './order';
import { createSeededRandom } from './random';
import type { Dataset, InsertQuestion, RepairQuestion, RestoreQuestion } from './types';

const dataset: Dataset = {
  slug: 'jesus',
  version: 1,
  events: Array.from({ length: 12 }, (_, index) => ({
    id: `e${index + 1}`,
    title: `Event ${index + 1}`,
    rank: index + 1,
    reference: `r${index + 1}`,
    groups: [],
  })),
};
const index = indexDataset(dataset);
const rankOf = (eventId: string): number => Number(eventId.slice(1));

function build(mode: OrderMode, seed: number) {
  const question = buildOrderQuestion(mode, {
    index,
    random: createSeededRandom(seed),
    history: new QuestionHistory(),
  });
  expect(question).not.toBeNull();
  return question!;
}

describe('restore · shuffled four', () => {
  it('shows four distinct events in a non-ascending order', () => {
    for (let seed = 0; seed < 10; seed += 1) {
      const question = build('restore', seed) as RestoreQuestion;
      expect(question.events).toHaveLength(4);
      expect(new Set(question.events).size).toBe(4);
      const ascending = question.events.every(
        (id, position) => position === 0 || rankOf(question.events[position - 1]) < rankOf(id),
      );
      expect(ascending, `seed ${seed}`).toBe(false);
    }
    expect(build('restore', 3)).toEqual(build('restore', 3));
  });
});

describe('repair · single solution', () => {
  it('proves the unique return by enumeration and rejects a neighbour swap', () => {
    const ranks = new Map([
      ['A', 1],
      ['B', 2],
      ['C', 3],
      ['D', 4],
      ['E', 5],
    ]);
    const rank = (id: string) => ranks.get(id)!;
    expect(repairSolution(['A', 'D', 'B', 'C', 'E'], 'D', rank)).toEqual({
      source: 2,
      destination: 4,
    });
    expect(repairSolution(['A', 'C', 'B', 'D', 'E'], 'B', rank)).toBeNull();
  });

  it('never generates an adjacent swap and always has exactly one solution', () => {
    for (let seed = 0; seed < 20; seed += 1) {
      const question = build('repair', seed) as RepairQuestion;
      expect(question.events).toHaveLength(5);
      expect(new Set(question.events).size).toBe(5);
      const source = question.events.indexOf(question.target) + 1;
      const destination =
        question.events
          .filter((id) => id !== question.target)
          .filter((id) => rankOf(id) < rankOf(question.target)).length + 1;
      expect(source, `seed ${seed}`).toBeGreaterThan(0);
      expect(Math.abs(source - destination), `seed ${seed}`).toBeGreaterThanOrEqual(2);
      expect(repairSolution(question.events, question.target, rankOf)).toEqual({
        source,
        destination,
      });
    }
  });
});

describe('insert · five places', () => {
  it('keeps a sorted line of four and reaches both extreme positions', () => {
    const positions = new Set<number>();
    for (let seed = 0; seed < 10; seed += 1) {
      const question = build('insert', seed) as InsertQuestion;
      expect(question.line).toHaveLength(4);
      expect(question.line).toEqual(
        [...question.line].sort((left, right) => rankOf(left) - rankOf(right)),
      );
      expect(question.line).not.toContain(question.card);
      expect(new Set([...question.line, question.card]).size).toBe(5);
      positions.add(
        question.line.filter((id) => rankOf(id) < rankOf(question.card)).length + 1,
      );
    }
    expect(positions.has(1)).toBe(true);
    expect(positions.has(5)).toBe(true);
  });
});

describe('order · exhausted reserve', () => {
  it('returns NO_PLAN when cards and reserve are exhausted', () => {
    const tiny: Dataset = { ...dataset, events: dataset.events.slice(0, 3) };
    const tinyIndex = indexDataset(tiny);
    for (const mode of ['restore', 'repair', 'insert'] as OrderMode[]) {
      const result = buildOrderQuestion(mode, {
        index: tinyIndex,
        random: createSeededRandom(0),
        history: new QuestionHistory(),
      });
      expect(result, mode).toBeNull();
    }
  });
});
