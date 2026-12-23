import { describe, expect, it } from 'vitest';

import {
  CHRONOLOGY_GROUP_RULES,
  expandGroupIndices,
  orderIndices,
} from '@/games/timeline/data/chronology';
import { ORDERED_EXTERNAL_IDS } from '@/games/timeline/data/ordered-ids';

import { isPreparationError, prepare, type PreparationResult } from './prepare';
import { validatePlan } from './validate-plan';
import type { BlockConfig, Config, Dataset, Mode, Plan } from './types';

const MODES: Mode[] = ['compare', 'line', 'restore', 'repair', 'insert'];

function makeDataset(slug: 'jesus' | 'acts'): Dataset {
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

function makeConfig(slug: 'jesus' | 'acts', blocks: BlockConfig[]): Config {
  return {
    slug,
    version: 1,
    names: ['A', 'B'],
    limit: null,
    seconds: null,
    blocks,
  };
}

function planOf(result: PreparationResult): Plan {
  if (isPreparationError(result)) {
    throw new Error(`prepare failed: ${result.code} ${result.mode ?? ''}`);
  }
  return result;
}

describe('prepare · determinism and shape', () => {
  it('returns the same serializable plan for the same inputs and another for a new seed', () => {
    const dataset = makeDataset('jesus');
    const config = makeConfig('jesus', [
      { mode: 'compare', count: 3, speed: false },
      { mode: 'line', count: 5, speed: false },
      { mode: 'restore', count: 2, speed: false },
      { mode: 'repair', count: 2, speed: false },
      { mode: 'insert', count: 2, speed: false },
    ]);
    const first = planOf(prepare(config, dataset, 42));
    expect(planOf(prepare(config, dataset, 42))).toEqual(first);
    expect(planOf(prepare(config, dataset, 43))).not.toEqual(first);
    expect(first.generatorVersion).toBe(1);
    expect(first.seed).toBe(42);
    expect(first.blocks.map((block) => block.questions.length)).toEqual([3, 5, 2, 2, 2]);
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
  });
});

describe('prepare · invalid data', () => {
  it('rejects a bad seed, count, duplicate mode or version', () => {
    const dataset = makeDataset('jesus');
    const config = makeConfig('jesus', [{ mode: 'compare', count: 2, speed: false }]);
    for (const seed of [-1, 1.5, 0x100000000]) {
      expect(isPreparationError(prepare(config, dataset, seed))).toBe(true);
    }
    for (const count of [0, 100]) {
      expect(
        isPreparationError(
          prepare(
            makeConfig('jesus', [{ mode: 'compare', count, speed: false }]),
            dataset,
            0,
          ),
        ),
      ).toBe(true);
    }
    expect(
      isPreparationError(
        prepare(
          makeConfig('jesus', [
            { mode: 'compare', count: 1, speed: false },
            { mode: 'compare', count: 1, speed: false },
          ]),
          dataset,
          0,
        ),
      ),
    ).toBe(true);
    expect(
      isPreparationError(
        prepare({ ...config, version: 2 }, dataset, 0),
      ),
    ).toBe(true);
  });

  it('rejects a duplicate rank, a foreign id or a substituted group', () => {
    const dataset = makeDataset('jesus');
    const config = makeConfig('jesus', [{ mode: 'restore', count: 1, speed: false }]);

    const duplicateRank: Dataset = {
      ...dataset,
      events: dataset.events.map((event, position) =>
        position === 1 ? { ...event, rank: 1 } : event,
      ),
    };
    expect(isPreparationError(prepare(config, duplicateRank, 0))).toBe(true);

    const foreignId: Dataset = {
      ...dataset,
      events: dataset.events.map((event, position) =>
        position === 0 ? { ...event, id: 'foreign' } : event,
      ),
    };
    expect(isPreparationError(prepare(config, foreignId, 0))).toBe(true);

    const groupSubstitution: Dataset = {
      ...dataset,
      events: dataset.events.map((event, position) =>
        position === 0 ? { ...event, groups: ['J1'] } : event,
      ),
    };
    expect(isPreparationError(prepare(config, groupSubstitution, 0))).toBe(true);
  });
});

describe('prepare · independent validation', () => {
  it('rejects the whole plan when the last compare branch is wrong', () => {
    const dataset = makeDataset('acts');
    const config = makeConfig('acts', [{ mode: 'compare', count: 3, speed: false }]);
    const plan = planOf(prepare(config, dataset, 7));
    expect(validatePlan(config, dataset, plan)).toEqual({ ok: true });

    const block = plan.blocks[0];
    if (block.mode !== 'compare') throw new Error('expected compare');
    const corrupted: Plan = {
      ...plan,
      blocks: [
        {
          mode: 'compare',
          questions: block.questions.map((question, position) => {
            const previous = block.questions[position - 1];
            if (
              position !== block.questions.length - 1 ||
              question.mode !== 'compare' ||
              previous?.mode !== 'compare'
            ) {
              return question;
            }
            return { ...question, right: previous.left };
          }),
        },
      ],
    };
    const result = validatePlan(config, dataset, corrupted);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.mode).toBe('compare');
  });
});

describe('prepare · full coverage', () => {
  it('plans both collections for every mode and count matrix', () => {
    const counts = [1, 4, 5, 6, 99];
    const seeds = [0, 1, 0xffffffff];
    for (const slug of ['jesus', 'acts'] as const) {
      const dataset = makeDataset(slug);
      for (const mode of MODES) {
        for (const count of counts) {
          for (const seed of seeds) {
            const plan = planOf(
              prepare(makeConfig(slug, [{ mode, count, speed: false }]), dataset, seed),
            );
            expect(plan.blocks[0].questions).toHaveLength(count);
            expect(plan.blocks[0].mode).toBe(mode);
          }
        }
      }
    }
  }, 120000);

  it('plans 495 questions in one program without hanging', () => {
    for (const slug of ['jesus', 'acts'] as const) {
      const dataset = makeDataset(slug);
      const blocks = MODES.map((mode) => ({ mode, count: 99, speed: false }));
      const plan = planOf(prepare(makeConfig(slug, blocks), dataset, 42));
      expect(plan.blocks.reduce((sum, block) => sum + block.questions.length, 0)).toBe(495);
    }
  }, 120000);
});
