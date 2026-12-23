import { describe, expect, it } from 'vitest';

import { validatePlan, type PlanValidation } from './validate-plan';
import type {
  BlockConfig,
  CompareQuestion,
  Config,
  Dataset,
  InsertQuestion,
  LineQuestion,
  Mode,
  Plan,
  Question,
  RepairQuestion,
  RestoreQuestion,
} from './types';

const dataset: Dataset = {
  slug: 'jesus',
  version: 1,
  events: Array.from({ length: 12 }, (_, index) => ({
    id: `e${index + 1}`,
    title: `Event ${index + 1}`,
    rank: index + 1,
    reference: `r${index + 1}`,
    groups: [] as string[],
  })),
};

function configFor(mode: Mode, count = 2): Config {
  return {
    slug: 'jesus',
    version: 1,
    names: ['A', 'B'],
    limit: null,
    seconds: null,
    blocks: [{ mode, count, speed: false }],
  };
}

function planFor(mode: Mode, questions: Question[]): Plan {
  return { generatorVersion: 1, seed: 1, blocks: [{ mode, questions }] };
}

function withGroups(changes: Record<string, string[]>): Dataset {
  return {
    ...dataset,
    events: dataset.events.map((event) =>
      changes[event.id] ? { ...event, groups: changes[event.id] } : event,
    ),
  };
}

function expectInvalid(result: PlanValidation, mode: Mode, reason: string): void {
  expect(result).toEqual({ ok: false, mode, reason });
}

const validCompare: CompareQuestion[] = [
  { mode: 'compare', left: 'e1', right: 'e2' },
  { mode: 'compare', left: 'e3', right: 'e4' },
];
const validLine: LineQuestion[] = [
  { mode: 'line', line: ['e1', 'e2'], card: 'e3' },
  { mode: 'line', line: ['e1', 'e2', 'e3'], card: 'e4' },
];
const validRestore: RestoreQuestion[] = [
  { mode: 'restore', events: ['e2', 'e1', 'e4', 'e3'] },
];
const validRepair: RepairQuestion[] = [
  { mode: 'repair', events: ['e1', 'e4', 'e2', 'e3', 'e5'], target: 'e4' },
];
const validInsert: InsertQuestion[] = [
  { mode: 'insert', line: ['e1', 'e2', 'e3', 'e4'], card: 'e5' },
];

describe('validate-plan · valid shapes', () => {
  it('accepts a valid plan for every mode', () => {
    expect(validatePlan(configFor('compare'), dataset, planFor('compare', validCompare))).toEqual({ ok: true });
    expect(validatePlan(configFor('line'), dataset, planFor('line', validLine))).toEqual({ ok: true });
    expect(validatePlan(configFor('restore', 1), dataset, planFor('restore', validRestore))).toEqual({ ok: true });
    expect(validatePlan(configFor('repair', 1), dataset, planFor('repair', validRepair))).toEqual({ ok: true });
    expect(validatePlan(configFor('insert', 1), dataset, planFor('insert', validInsert))).toEqual({ ok: true });
  });
});

describe('validate-plan · substituted inputs', () => {
  it('rejects a foreign id', () => {
    const questions: CompareQuestion[] = [
      { mode: 'compare', left: 'foreign', right: 'e2' },
      { mode: 'compare', left: 'e3', right: 'e4' },
    ];
    expectInvalid(
      validatePlan(configFor('compare'), dataset, planFor('compare', questions)),
      'compare',
      'UNKNOWN_EVENT',
    );
  });

  it('rejects a substituted rank through the line order', () => {
    const swapped: Dataset = {
      ...dataset,
      events: dataset.events.map((event) =>
        event.id === 'e1' ? { ...event, rank: 2 } : event.id === 'e2' ? { ...event, rank: 1 } : event,
      ),
    };
    expectInvalid(
      validatePlan(configFor('line'), swapped, planFor('line', validLine)),
      'line',
      'LINE_ORDER',
    );
  });

  it('rejects a substituted count or block list', () => {
    const plan = planFor('compare', validCompare);
    expectInvalid(
      validatePlan(
        configFor('compare', 3),
        dataset,
        plan,
      ),
      'compare',
      'QUESTION_COUNT',
    );
    expectInvalid(
      validatePlan(
        { ...configFor('compare'), blocks: [{ mode: 'compare', count: 2, speed: false }, { mode: 'insert', count: 1, speed: false }] as BlockConfig[] },
        dataset,
        plan,
      ),
      'compare',
      'BLOCK_COUNT',
    );
  });

  it('rejects a block or question of another mode', () => {
    const wrongQuestion: Plan = {
      generatorVersion: 1,
      seed: 1,
      blocks: [{ mode: 'line', questions: [validCompare[0]] }],
    };
    expectInvalid(
      validatePlan(configFor('line', 1), dataset, wrongQuestion),
      'line',
      'QUESTION_MODE',
    );
    const wrongBlock: Plan = {
      generatorVersion: 1,
      seed: 1,
      blocks: [{ mode: 'line', questions: validCompare }],
    };
    expectInvalid(
      validatePlan(configFor('compare'), dataset, wrongBlock),
      'compare',
      'BLOCK_MODE',
    );
  });

  it('rejects a substituted group in every mode', () => {
    expectInvalid(
      validatePlan(configFor('compare'), withGroups({ e1: ['G'], e2: ['G'] }), planFor('compare', validCompare)),
      'compare',
      'COMPARE_GROUP',
    );
    expectInvalid(
      validatePlan(configFor('line'), withGroups({ e2: ['G'], e3: ['G'] }), planFor('line', validLine)),
      'line',
      'LINE_GROUP',
    );
    expectInvalid(
      validatePlan(configFor('restore', 1), withGroups({ e1: ['G'], e2: ['G'] }), planFor('restore', validRestore)),
      'restore',
      'RESTORE_GROUP',
    );
    expectInvalid(
      validatePlan(configFor('repair', 1), withGroups({ e1: ['G'], e2: ['G'] }), planFor('repair', validRepair)),
      'repair',
      'REPAIR_GROUP',
    );
    expectInvalid(
      validatePlan(configFor('insert', 1), withGroups({ e1: ['G'], e5: ['G'] }), planFor('insert', validInsert)),
      'insert',
      'INSERT_GROUP',
    );
  });

  it('rejects a substituted compare branch', () => {
    const repeated: CompareQuestion[] = [
      { mode: 'compare', left: 'e1', right: 'e2' },
      { mode: 'compare', left: 'e3', right: 'e1' },
    ];
    expectInvalid(
      validatePlan(configFor('compare'), dataset, planFor('compare', repeated)),
      'compare',
      'COMPARE_REPEAT',
    );
    expectInvalid(
      validatePlan(configFor('compare'), withGroups({ e2: ['G'], e4: ['G'] }), planFor('compare', validCompare)),
      'compare',
      'CARRY_GROUP',
    );
    expectInvalid(
      validatePlan(
        configFor('compare', 3),
        dataset,
        planFor('compare', [
          { mode: 'compare', left: 'e1', right: 'e2' },
          { mode: 'compare', left: 'e3', right: 'e4' },
          { mode: 'compare', left: 'e5', right: 'e1' },
        ]),
      ),
      'compare',
      'BAN_LEFT',
    );
  });

  it('rejects a broken line continuity and a short line', () => {
    const broken: LineQuestion[] = [
      { mode: 'line', line: ['e1', 'e2'], card: 'e3' },
      { mode: 'line', line: ['e1', 'e2', 'e4'], card: 'e5' },
    ];
    expectInvalid(
      validatePlan(configFor('line'), dataset, planFor('line', broken)),
      'line',
      'LINE_CONTINUITY',
    );
    const short: LineQuestion[] = [
      { mode: 'line', line: ['e1', 'e2', 'e3'], card: 'e4' },
      { mode: 'line', line: ['e1', 'e2', 'e3', 'e4'], card: 'e5' },
    ];
    expectInvalid(
      validatePlan(configFor('line'), dataset, planFor('line', short)),
      'line',
      'LINE_LENGTH',
    );
  });
});

describe('validate-plan · mode invariants', () => {
  it('rejects restore ascending, duplicates and wrong size', () => {
    expectInvalid(
      validatePlan(configFor('restore', 1), dataset, planFor('restore', [{ mode: 'restore', events: ['e1', 'e2', 'e3', 'e4'] }])),
      'restore',
      'RESTORE_ORDER',
    );
    expectInvalid(
      validatePlan(configFor('restore', 1), dataset, planFor('restore', [{ mode: 'restore', events: ['e2', 'e2', 'e1', 'e3'] }])),
      'restore',
      'RESTORE_DUPLICATE',
    );
    expectInvalid(
      validatePlan(configFor('restore', 1), dataset, planFor('restore', [{ mode: 'restore', events: ['e2', 'e1', 'e3'] }])),
      'restore',
      'RESTORE_SIZE',
    );
  });

  it('rejects a repair with several solutions or a foreign target', () => {
    expectInvalid(
      validatePlan(configFor('repair', 1), dataset, planFor('repair', [{ mode: 'repair', events: ['e1', 'e3', 'e2', 'e4', 'e5'], target: 'e2' }])),
      'repair',
      'REPAIR_NOT_UNIQUE',
    );
    expectInvalid(
      validatePlan(configFor('repair', 1), dataset, planFor('repair', [{ mode: 'repair', events: ['e1', 'e3', 'e2', 'e4', 'e5'], target: 'e6' }])),
      'repair',
      'REPAIR_TARGET',
    );
  });

  it('rejects an unsorted insert line', () => {
    expectInvalid(
      validatePlan(configFor('insert', 1), dataset, planFor('insert', [{ mode: 'insert', line: ['e2', 'e1', 'e3', 'e4'], card: 'e5' }])),
      'insert',
      'INSERT_ORDER',
    );
  });

  it('rejects a wrong generator version or seed', () => {
    expectInvalid(
      validatePlan(configFor('compare'), dataset, { ...planFor('compare', validCompare), generatorVersion: 2 as 1 }),
      'compare',
      'GENERATOR_VERSION',
    );
    expectInvalid(
      validatePlan(configFor('compare'), dataset, { ...planFor('compare', validCompare), seed: -1 }),
      'compare',
      'SEED',
    );
  });
});
