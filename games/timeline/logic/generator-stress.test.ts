import { describe, expect, it } from 'vitest';

import {
  CHRONOLOGY_GROUP_RULES,
  expandGroupIndices,
  orderIndices,
} from '@/games/timeline/data/chronology';
import { ORDERED_EXTERNAL_IDS } from '@/games/timeline/data/ordered-ids';

import { isPreparationError, prepare } from './prepare';
import type {
  BlockConfig,
  CompareQuestion,
  Config,
  Dataset,
  InsertQuestion,
  LineQuestion,
  Mode,
  Plan,
  RepairQuestion,
  RestoreQuestion,
} from './types';

/**
 * R08-T8: массовый прогон генератора §1.3 карты приёмки.
 * Регулярная матрица выполняется всегда, длинный прогон 1000 seed на набор
 * и два максимума 5×99 включаются явно через TIMELINE_STRESS=1.
 * Проверки ниже независимы от генератора: пересчитывают ссылки, порядок,
 * совместимость групп и единственность решения repair прямым перебором.
 * Отчёт с seed, частотами и повторами печатается в stdout.
 */

const MODES: Mode[] = ['compare', 'line', 'restore', 'repair', 'insert'];
const SLUGS = ['jesus', 'acts'] as const;
type Slug = (typeof SLUGS)[number];
const STRESS = process.env.TIMELINE_STRESS === '1';
const COUNTS = [1, 4, 5, 6, 99];
const SEEDS = [0, 1, 4_294_967_295];

function makeDataset(slug: Slug): Dataset {
  const ids = ORDERED_EXTERNAL_IDS[slug];
  const gameOrder = orderIndices(
    slug,
    Array.from({ length: ids.length }, (_, index) => index + 1),
  );
  const events = ids.map((id, position) => {
    const sourceIndex = gameOrder[position];
    const groups = CHRONOLOGY_GROUP_RULES[slug]
      .filter((rule) => expandGroupIndices(rule, slug).includes(sourceIndex))
      .map((rule) => rule.id)
      .sort();
    return {
      id,
      title: `Event ${id}`,
      rank: position + 1,
      reference: `Ref ${position + 1}`,
      groups,
    };
  });
  return { slug, version: 1, events };
}

const datasets: Record<Slug, Dataset> = {
  jesus: makeDataset('jesus'),
  acts: makeDataset('acts'),
};

function makeConfig(slug: Slug, blocks: BlockConfig[]): Config {
  return { slug, version: 1, names: ['A', 'B', 'C'], limit: null, seconds: null, blocks };
}

function planOf(slug: Slug, config: Config, seed: number): Plan {
  const result = prepare(config, datasets[slug], seed);
  if (isPreparationError(result)) {
    throw new Error(`prepare failed: ${result.code} ${result.mode ?? ''}`);
  }
  return result;
}

interface FrequencyReport {
  programs: number;
  questions: number;
  byMode: Record<Mode, number>;
  eventUses: Map<string, number>;
  setKeys: Set<string>;
  pairKeys: Set<string>;
  repeatedSets: number;
  repeatedPairs: number;
}

function newReport(): FrequencyReport {
  return {
    programs: 0,
    questions: 0,
    byMode: { compare: 0, line: 0, restore: 0, repair: 0, insert: 0 },
    eventUses: new Map(),
    setKeys: new Set(),
    pairKeys: new Set(),
    repeatedSets: 0,
    repeatedPairs: 0,
  };
}

function rankMap(dataset: Dataset): Map<string, number> {
  return new Map(dataset.events.map((event) => [event.id, event.rank]));
}

function groupMap(dataset: Dataset): Map<string, string[]> {
  return new Map(dataset.events.map((event) => [event.id, event.groups]));
}

function compatible(groups: Map<string, string[]>, left: string, right: string): boolean {
  const mine = groups.get(left) ?? [];
  const theirs = groups.get(right) ?? [];
  return !mine.some((group) => theirs.includes(group));
}

function ascending(ids: readonly string[], ranks: Map<string, number>): boolean {
  return ids.every(
    (id, position) => position === 0 || (ranks.get(ids[position - 1]) ?? 0) < (ranks.get(id) ?? 0),
  );
}

function insertionPosition(line: readonly string[], card: string, ranks: Map<string, number>): number {
  const cardRank = ranks.get(card) ?? 0;
  return line.filter((id) => (ranks.get(id) ?? 0) < cardRank).length + 1;
}

/**
 * Прямой перебор всех переносов показа: ровно одно упорядоченное решение,
 * и оно перемещает именно target.
 */
function repairSolutions(shown: readonly string[], ranks: Map<string, number>) {
  const solutions: Array<{ moved: string; from: number; to: number }> = [];
  for (let from = 1; from <= shown.length; from += 1) {
    for (let to = 1; to <= shown.length; to += 1) {
      if (from === to) continue;
      const moved = shown[from - 1];
      const shortened = shown.filter((_, position) => position !== from - 1);
      const result = [
        ...shortened.slice(0, to - 1),
        moved,
        ...shortened.slice(to - 1),
      ];
      if (ascending(result, ranks)) solutions.push({ moved, from, to });
    }
  }
  return solutions;
}

function distinct(ids: readonly string[]): boolean {
  return new Set(ids).size === ids.length;
}

function recordQuestion(report: FrequencyReport, ids: readonly string[], mode: Mode): void {
  report.questions += 1;
  report.byMode[mode] += 1;
  for (const id of ids) report.eventUses.set(id, (report.eventUses.get(id) ?? 0) + 1);
  const key = [...ids].sort().join('|');
  if (report.setKeys.has(key)) report.repeatedSets += 1;
  report.setKeys.add(key);
  const sorted = [...ids].sort();
  for (let left = 0; left < sorted.length; left += 1) {
    for (let right = left + 1; right < sorted.length; right += 1) {
      const pair = `${sorted[left]}|${sorted[right]}`;
      if (report.pairKeys.has(pair)) report.repeatedPairs += 1;
      report.pairKeys.add(pair);
    }
  }
}

/** Возвращает первое нарушение плана или null. */
function checkPlan(config: Config, dataset: Dataset, plan: Plan, report: FrequencyReport): string | null {
  const ranks = rankMap(dataset);
  const groups = groupMap(dataset);
  const known = (id: string) => ranks.has(id);
  if (plan.blocks.length !== config.blocks.length) return 'block count';

  for (let position = 0; position < plan.blocks.length; position += 1) {
    const block = plan.blocks[position];
    const configured = config.blocks[position];
    if (block.mode !== configured.mode) return `block ${position} mode`;
    if (block.questions.length !== configured.count) return `block ${position} count`;

    switch (block.mode) {
      case 'compare': {
        const questions = block.questions as CompareQuestion[];
        for (let index = 0; index < questions.length; index += 1) {
          const question = questions[index];
          if (question.left === question.right) return `compare ${index} same`;
          if (!known(question.left) || !known(question.right)) return `compare ${index} unknown`;
          if (!compatible(groups, question.left, question.right)) return `compare ${index} group`;
          if (index > 0) {
            const previous = questions[index - 1];
            if (!compatible(groups, previous.right, question.right)) {
              return `compare ${index} carry group`;
            }
            const recent = questions.slice(Math.max(0, index - 4), index);
            for (const banned of [...recent.map((q) => q.left), ...recent.map((q) => q.right)]) {
              if (banned === question.right) return `compare ${index} banned`;
            }
          }
          recordQuestion(report, [question.left, question.right], 'compare');
        }
        for (let start = 0; start < questions.length; start += 1) {
          const maximum = Math.min(5, questions.length - start);
          for (let length = 1; length <= maximum; length += 1) {
            const chain = [questions[start].left, questions[start].right];
            for (let step = 1; step < length; step += 1) chain.push(questions[start + step].right);
            if (!distinct(chain)) return `compare ${start} series ${length}`;
          }
        }
        break;
      }
      case 'line': {
        const questions = block.questions as LineQuestion[];
        let cursor = 0;
        let remaining = questions.length;
        while (remaining > 0) {
          const size = Math.min(4, remaining);
          remaining -= size;
          let previousLine: string[] = [];
          let previousCard: string | null = null;
          for (let step = 0; step < size; step += 1) {
            const question = questions[cursor];
            cursor += 1;
            if (question.line.length !== step + 2) return `line ${cursor} length`;
            const all = [...question.line, question.card];
            if (!all.every(known) || !distinct(all)) return `line ${cursor} ids`;
            if (!ascending(question.line, ranks)) return `line ${cursor} order`;
            if (question.line.includes(question.card)) return `line ${cursor} target`;
            for (let left = 0; left < all.length; left += 1) {
              for (let right = left + 1; right < all.length; right += 1) {
                if (!compatible(groups, all[left], all[right])) return `line ${cursor} group`;
              }
            }
            if (step === 0) {
              if (question.line.length !== 2) return `line ${cursor} start`;
            } else {
              const expected = [...previousLine, previousCard as string].sort(
                (left, right) => (ranks.get(left) ?? 0) - (ranks.get(right) ?? 0),
              );
              if (expected.join('|') !== question.line.join('|')) {
                return `line ${cursor} continuity`;
              }
            }
            previousLine = [...question.line];
            previousCard = question.card;
            recordQuestion(report, all, 'line');
          }
        }
        break;
      }
      case 'restore': {
        const questions = block.questions as RestoreQuestion[];
        for (let index = 0; index < questions.length; index += 1) {
          const events = questions[index].events;
          if (events.length !== 4 || !distinct(events) || !events.every(known)) {
            return `restore ${index} ids`;
          }
          if (ascending(events, ranks)) return `restore ${index} order`;
          for (let left = 0; left < events.length; left += 1) {
            for (let right = left + 1; right < events.length; right += 1) {
              if (!compatible(groups, events[left], events[right])) {
                return `restore ${index} group`;
              }
            }
          }
          recordQuestion(report, events, 'restore');
        }
        break;
      }
      case 'repair': {
        const questions = block.questions as RepairQuestion[];
        for (let index = 0; index < questions.length; index += 1) {
          const question = questions[index];
          if (question.events.length !== 5 || !distinct(question.events)) {
            return `repair ${index} ids`;
          }
          if (!question.events.every(known) || !question.events.includes(question.target)) {
            return `repair ${index} target`;
          }
          for (let left = 0; left < question.events.length; left += 1) {
            for (let right = left + 1; right < question.events.length; right += 1) {
              if (!compatible(groups, question.events[left], question.events[right])) {
                return `repair ${index} group`;
              }
            }
          }
          const solutions = repairSolutions(question.events, ranks);
          if (solutions.length !== 1) return `repair ${index} solutions ${solutions.length}`;
          if (solutions[0].moved !== question.target) return `repair ${index} moved`;
          recordQuestion(report, question.events, 'repair');
        }
        break;
      }
      case 'insert': {
        const questions = block.questions as InsertQuestion[];
        for (let index = 0; index < questions.length; index += 1) {
          const question = questions[index];
          const all = [...question.line, question.card];
          if (question.line.length !== 4 || !distinct(all) || !all.every(known)) {
            return `insert ${index} ids`;
          }
          if (!ascending(question.line, ranks)) return `insert ${index} order`;
          if (question.line.includes(question.card)) return `insert ${index} target`;
          if (insertionPosition(question.line, question.card, ranks) < 1) {
            return `insert ${index} position`;
          }
          for (let left = 0; left < all.length; left += 1) {
            for (let right = left + 1; right < all.length; right += 1) {
              if (!compatible(groups, all[left], all[right])) return `insert ${index} group`;
            }
          }
          recordQuestion(report, all, 'insert');
        }
        break;
      }
    }
  }
  return null;
}

function checkProgram(slug: Slug, config: Config, seed: number, report: FrequencyReport): void {
  const plan = planOf(slug, config, seed);
  const problem = checkPlan(config, datasets[slug], plan, report);
  expect(problem, `slug=${slug} seed=${seed} blocks=${config.blocks.map((b) => b.mode)}: ${problem}`).toBeNull();
  report.programs += 1;
}

function summarize(slug: Slug, report: FrequencyReport): string {
  const uses = [...report.eventUses.values()];
  const total = uses.reduce((sum, value) => sum + value, 0);
  const top = [...report.eventUses.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  return [
    `[t8] slug=${slug}`,
    `programs=${report.programs}`,
    `questions=${report.questions}`,
    `modes=${JSON.stringify(report.byMode)}`,
    `events=${report.eventUses.size}`,
    `minUse=${uses.length ? Math.min(...uses) : 0}`,
    `maxUse=${uses.length ? Math.max(...uses) : 0}`,
    `avgUse=${uses.length ? (total / uses.length).toFixed(1) : '0'}`,
    `repeatedSets=${report.repeatedSets}`,
    `repeatedPairs=${report.repeatedPairs}`,
    `top=${JSON.stringify(Object.fromEntries(top))}`,
  ].join(' ');
}

describe('generator stress · regular matrix', () => {
  it('plans both collections for every mode, count and boundary seed', () => {
    for (const slug of SLUGS) {
      const report = newReport();
      for (const mode of MODES) {
        for (const count of COUNTS) {
          for (const seed of SEEDS) {
            checkProgram(slug, makeConfig(slug, [{ mode, count, speed: false }]), seed, report);
          }
        }
      }
      console.info(summarize(slug, report));
    }
  }, 120_000);
});

describe('generator stress · long run', () => {
  it.skipIf(!STRESS)(
    'plans 2000 shifted programs and two maxima without a single violation',
    () => {
      for (const slug of SLUGS) {
        const report = newReport();
        for (let seed = 0; seed < 1000; seed += 1) {
          const offset = seed % MODES.length;
          const modes = [...MODES.slice(offset), ...MODES.slice(0, offset)];
          const blocks = modes.map((mode) => ({
            mode,
            count: 1 + (seed % 10),
            speed: seed % 2 === 0,
          }));
          const config = makeConfig(slug, blocks);
          checkProgram(slug, config, seed, report);
          if (seed % 100 === 0) {
            const again = planOf(slug, config, seed);
            const first = planOf(slug, config, seed);
            expect(JSON.stringify(again)).toBe(JSON.stringify(first));
          }
        }
        const maximum = makeConfig(
          slug,
          MODES.map((mode) => ({ mode, count: 99, speed: false })),
        );
        const maximumPlan = planOf(slug, maximum, 42);
        const total = maximumPlan.blocks.reduce((sum, block) => sum + block.questions.length, 0);
        expect(total).toBe(495);
        checkProgram(slug, maximum, 42, report);
        console.info(summarize(slug, report));
      }
    },
    900_000,
  );
});
