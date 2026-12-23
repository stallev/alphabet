import { describe, expect, it } from 'vitest';

import { createMatch, reduce } from './match';
import type {
  Action,
  CompareQuestion,
  Config,
  Dataset,
  InsertQuestion,
  LineQuestion,
  MatchContext,
  Mode,
  Plan,
  PlanBlock,
  ReduceResult,
  RepairQuestion,
  RestoreQuestion,
  State,
} from './types';

const dataset: Dataset = {
  slug: 'jesus',
  version: 1,
  events: Array.from({ length: 8 }, (_, index) => ({
    id: `e${index + 1}`,
    title: `Event ${index + 1}`,
    rank: index + 1,
    reference: `r${index + 1}`,
    groups: [],
  })),
};

function makeConfig(overrides: Partial<Config> = {}): Config {
  return {
    slug: 'jesus',
    version: 1,
    names: ['A', 'B'],
    limit: null,
    seconds: null,
    blocks: [{ mode: 'compare', count: 3, speed: false }],
    ...overrides,
  };
}

function makePlan(blocks: PlanBlock[]): Plan {
  return { generatorVersion: 1, seed: 0, blocks };
}

function compareBlock(pairs: Array<[string, string]>): PlanBlock {
  return {
    mode: 'compare',
    questions: pairs.map(([left, right]) => ({ mode: 'compare', left, right })),
  };
}

function restoreBlock(eventSets: string[][]): PlanBlock {
  return {
    mode: 'restore',
    questions: eventSets.map((events) => ({ mode: 'restore', events })),
  };
}

function repairBlock(targets: Array<{ events: string[]; target: string }>): PlanBlock {
  return {
    mode: 'repair',
    questions: targets.map(({ events, target }) => ({ mode: 'repair', events, target })),
  };
}

function lineBlock(
  questions: Array<{ line: string[]; card: string }>,
): PlanBlock {
  return {
    mode: 'line',
    questions: questions.map(({ line, card }) => ({ mode: 'line', line, card })),
  };
}

function insertBlock(
  questions: Array<{ line: string[]; card: string }>,
): PlanBlock {
  return {
    mode: 'insert',
    questions: questions.map(({ line, card }) => ({ mode: 'insert', line, card })),
  };
}

function makeContext(config: Config, plan: Plan): MatchContext {
  return { config, dataset, plan };
}

function start(config: Config, plan: Plan): { state: State; context: MatchContext } {
  return {
    state: createMatch(config, dataset, plan, 'match-1'),
    context: makeContext(config, plan),
  };
}

function act(
  state: State,
  partial: Record<string, unknown> & { type: Action['type'] },
): Action {
  return {
    ...partial,
    matchId: state.matchId,
    revision: state.revision,
  } as Action;
}

function doAction(
  state: State,
  context: MatchContext,
  partial: Record<string, unknown> & { type: Action['type'] },
): ReduceResult {
  return reduce(state, act(state, partial), context);
}

function apply(
  state: State,
  context: MatchContext,
  partial: Record<string, unknown> & { type: Action['type'] },
): State {
  return doAction(state, context, partial).state;
}

describe('match · compare series', () => {
  it('keeps the team and the second card on CONTINUE, then passes the turn once', () => {
    const { state, context } = start(
      makeConfig(),
      makePlan([
        compareBlock([
          ['e1', 'e2'],
          ['e2', 'e3'],
          ['e3', 'e4'],
        ]),
      ]),
    );
    let current = apply(state, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'PICK', pick: 1, at: 0 });
    expect(current.stage).toBe('decision');
    expect(current.series).toBe(1);
    expect(current.teamIndex).toBe(0);
    expect(current.turn).toBe(1);
    expect(current.teams[0].score).toBe(5);

    current = apply(current, context, { type: 'CONTINUE', at: 0 });
    expect(current.carryEventId).toBe('e2');
    expect(current.teamIndex).toBe(0);
    expect(current.turn).toBe(1);

    current = apply(current, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'PICK', pick: 1, at: 0 });
    expect(current.teams[0].score).toBe(15);
    expect(current.series).toBe(2);

    current = apply(current, context, { type: 'PASS', at: 0 });
    expect(current.teamIndex).toBe(1);
    expect(current.turn).toBe(2);
    expect(current.series).toBe(0);
    expect(current.carryEventId).toBeNull();

    current = apply(current, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'PICK', pick: 1, at: 0 });
    expect(current.stage).toBe('finished');
    expect(current.teams[1].score).toBe(5);
    expect(current.winners).toEqual([0]);
  });

  it('sums five correct answers to 80 and offers no decision', () => {
    const { state, context } = start(
      makeConfig(),
      makePlan([
        compareBlock([
          ['e1', 'e2'],
          ['e2', 'e3'],
          ['e3', 'e4'],
          ['e4', 'e5'],
          ['e5', 'e6'],
          ['e6', 'e7'],
        ]),
      ]),
    );
    let current = apply(state, context, { type: 'OPEN', at: 0 });
    for (let index = 0; index < 5; index += 1) {
      current = apply(current, context, { type: 'PICK', pick: 1, at: 0 });
      if (index < 4) {
        expect(current.stage).toBe('decision');
        current = apply(current, context, { type: 'CONTINUE', at: 0 });
        current = apply(current, context, { type: 'OPEN', at: 0 });
      }
    }
    expect(current.stage).toBe('review');
    expect(current.teams[0].score).toBe(80);
    expect(current.series).toBe(5);

    current = apply(current, context, { type: 'NEXT', at: 0 });
    expect(current.teamIndex).toBe(1);
    expect(current.turn).toBe(2);
    expect(current.series).toBe(0);
  });
});

describe('match · queue and transitions', () => {
  it('transfers the turn immediately on a compare error and not again on NEXT', () => {
    const { state, context } = start(
      makeConfig(),
      makePlan([compareBlock([['e1', 'e2'], ['e2', 'e3']])]),
    );
    let current = apply(state, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'PICK', pick: 2, at: 0 });
    expect(current.stage).toBe('review');
    expect(current.teamIndex).toBe(1);
    expect(current.turn).toBe(2);
    expect(current.teams[0].errors).toBe(1);
    expect(current.lastResult?.transferApplied).toBe(true);

    current = apply(current, context, { type: 'NEXT', at: 0 });
    expect(current.questionIndex).toBe(1);
    expect(current.teamIndex).toBe(1);
    expect(current.turn).toBe(2);
    expect(current.transferApplied).toBe(false);
  });

  it('opens the next block after the countdown without a second transfer', () => {
    const config = makeConfig({
      blocks: [
        { mode: 'compare', count: 1, speed: false },
        { mode: 'insert', count: 1, speed: false },
      ],
    });
    const plan = makePlan([
      compareBlock([['e1', 'e2']]),
      insertBlock([{ line: ['e1', 'e2'], card: 'e3' }]),
    ]);
    const { state, context } = start(config, plan);
    let current = apply(state, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'PICK', pick: 2, at: 0 });
    expect(current.stage).toBe('transition');
    expect(current.teamIndex).toBe(1);
    expect(current.turn).toBe(2);

    const next = doAction(current, context, { type: 'NEXT', at: 2_000 });
    expect(next.state.blockIndex).toBe(1);
    expect(next.state.questionIndex).toBe(0);
    expect(next.state.teamIndex).toBe(1);
    expect(next.state.turn).toBe(2);
  });

  it('auto-completes the transition after 5000 ms', () => {
    const config = makeConfig({
      blocks: [
        { mode: 'compare', count: 1, speed: false },
        { mode: 'insert', count: 1, speed: false },
      ],
    });
    const plan = makePlan([
      compareBlock([['e1', 'e2']]),
      insertBlock([{ line: ['e1', 'e2'], card: 'e3' }]),
    ]);
    const { state, context } = start(config, plan);
    let current = apply(state, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'PICK', pick: 2, at: 0 });
    current = apply(current, context, { type: 'TICK', at: 4_999 });
    expect(current.stage).toBe('transition');
    current = apply(current, context, { type: 'TICK', at: 5_000 });
    expect(current.stage).toBe('ready');
    expect(current.blockIndex).toBe(1);
  });

  it('declares the last active team the winner regardless of score', () => {
    const { state, context } = start(
      makeConfig({ limit: 1 }),
      makePlan([compareBlock([['e1', 'e2'], ['e2', 'e3']])]),
    );
    let current = apply(state, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'PICK', pick: 2, at: 0 });
    expect(current.stage).toBe('finished');
    expect(current.winners).toEqual([1]);
    expect(current.finishedReason).toBe('last-team');
    expect(current.teamIndex).toBe(0);
    expect(current.turn).toBe(1);
  });

  it('declares every leader on a final tie', () => {
    const { state, context } = start(
      makeConfig(),
      makePlan([compareBlock([['e1', 'e2']])]),
    );
    let current = apply(state, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'PICK', pick: 2, at: 0 });
    expect(current.stage).toBe('finished');
    expect(current.winners).toEqual([0, 1]);
    expect(current.finishedReason).toBe('score');
  });
});

describe('match · time', () => {
  it('gives expiry priority over an answer at the limit', () => {
    const { state, context } = start(
      makeConfig({ seconds: 10, blocks: [{ mode: 'compare', count: 2, speed: true }] }),
      makePlan([compareBlock([['e1', 'e2'], ['e2', 'e3']])]),
    );
    let current = apply(state, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'TICK', at: 9_999 });
    expect(current.remainingMs).toBe(1);
    current = apply(current, context, { type: 'PICK', pick: 1, at: 10_000 });
    expect(current.lastResult?.reason).toBe('timeout');
    expect(current.lastResult?.bonus).toBe(0);
    expect(current.teams[0].errors).toBe(1);
    expect(current.stage).toBe('review');
  });

  it('freezes on a full choice, resumes after UNDO and pays the bonus by full-choice time', () => {
    const { state, context } = start(
      makeConfig({ seconds: 30, blocks: [{ mode: 'restore', count: 2, speed: true }] }),
      makePlan([restoreBlock([['e1', 'e2', 'e3', 'e4'], ['e4', 'e3', 'e2', 'e1']])]),
    );
    let current = apply(state, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'PICK', pick: 1, at: 1_000 });
    current = apply(current, context, { type: 'PICK', pick: 2, at: 2_000 });
    current = apply(current, context, { type: 'PICK', pick: 3, at: 3_000 });
    current = apply(current, context, { type: 'PICK', pick: 4, at: 4_000 });
    expect(current.stage).toBe('confirm');
    expect(current.remainingMs).toBe(26_000);
    expect(current.clockStartedAt).toBeNull();

    const ignored = doAction(current, context, { type: 'PICK', pick: 1, at: 5_000 });
    expect(ignored.state).toBe(current);
    expect(ignored.effects.accepted).toBe(false);

    current = apply(current, context, { type: 'UNDO', at: 5_000 });
    expect(current.stage).toBe('ask');
    expect(current.clockStartedAt).toBe(5_000);
    expect(current.remainingMs).toBe(26_000);

    current = apply(current, context, { type: 'TICK', at: 6_000 });
    expect(current.remainingMs).toBe(25_000);
    current = apply(current, context, { type: 'PICK', pick: 4, at: 6_000 });
    current = apply(current, context, { type: 'CONFIRM', at: 6_000 });
    expect(current.lastResult?.base).toBe(30);
    expect(current.lastResult?.bonus).toBe(3);
    expect(current.teams[0].score).toBe(33);
  });

  it('keeps the clock stopped across a pause', () => {
    const { state, context } = start(
      makeConfig({ seconds: 30, blocks: [{ mode: 'compare', count: 2, speed: true }] }),
      makePlan([compareBlock([['e1', 'e2'], ['e2', 'e3']])]),
    );
    let current = apply(state, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'TICK', at: 5_000 });
    expect(current.remainingMs).toBe(25_000);
    current = apply(current, context, { type: 'PAUSE', at: 5_000, reason: 'manual' });
    expect(current.paused).toEqual({ reason: 'manual' });
    expect(current.clockStartedAt).toBeNull();

    const blocked = doAction(current, context, { type: 'TICK', at: 20_000 });
    expect(blocked.state).toBe(current);

    current = apply(current, context, { type: 'RESUME', at: 20_000 });
    expect(current.paused).toBeNull();
    expect(current.clockStartedAt).toBe(20_000);
    current = apply(current, context, { type: 'TICK', at: 21_000 });
    expect(current.remainingMs).toBe(24_000);
  });
});

describe('match · modes', () => {
  it('pays repair stage one 10, then stage two 10 plus the two-stage bonus', () => {
    const { state, context } = start(
      makeConfig({ seconds: 30, blocks: [{ mode: 'repair', count: 2, speed: true }] }),
      makePlan([
        repairBlock([
          { events: ['e1', 'e2', 'e3', 'e4', 'e5'], target: 'e3' },
          { events: ['e2', 'e3', 'e4', 'e5', 'e6'], target: 'e4' },
        ]),
      ]),
    );
    let current = apply(state, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'PICK', pick: 3, at: 9_000 });
    current = apply(current, context, { type: 'CONFIRM', at: 9_000 });
    expect(current.stage).toBe('ready');
    expect(current.repairStage).toBe(2);
    expect(current.repairCostMs).toBe(9_000);
    expect(current.teams[0].score).toBe(10);

    current = apply(current, context, { type: 'OPEN', at: 9_000 });
    expect(current.remainingMs).toBe(30_000);
    current = apply(current, context, { type: 'PICK', pick: 3, at: 17_000 });
    current = apply(current, context, { type: 'CONFIRM', at: 17_000 });
    expect(current.lastResult?.base).toBe(10);
    expect(current.lastResult?.bonus).toBe(2);
    expect(current.lastResult?.firstStage).toBe(10);
    expect(current.teams[0].score).toBe(22);
  });

  it('keeps the first repair 10 after a second-stage error but counts one error', () => {
    const { state, context } = start(
      makeConfig({ seconds: 30, blocks: [{ mode: 'repair', count: 2, speed: true }] }),
      makePlan([
        repairBlock([
          { events: ['e1', 'e2', 'e3', 'e4', 'e5'], target: 'e3' },
          { events: ['e2', 'e3', 'e4', 'e5', 'e6'], target: 'e4' },
        ]),
      ]),
    );
    let current = apply(state, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'PICK', pick: 3, at: 1_000 });
    current = apply(current, context, { type: 'CONFIRM', at: 1_000 });
    current = apply(current, context, { type: 'OPEN', at: 1_000 });
    current = apply(current, context, { type: 'PICK', pick: 1, at: 2_000 });
    current = apply(current, context, { type: 'CONFIRM', at: 2_000 });
    expect(current.lastResult?.base).toBe(0);
    expect(current.lastResult?.firstStage).toBe(10);
    expect(current.teams[0].score).toBe(10);
    expect(current.teams[0].errors).toBe(1);
  });

  it('grows the line with owners, inserts wrong answers correctly without an owner and starts a new line after six', () => {
    const config = makeConfig({ blocks: [{ mode: 'line', count: 5, speed: false }] });
    const plan = makePlan([
      lineBlock([
        { line: ['e1', 'e2'], card: 'e3' },
        { line: ['e1', 'e2', 'e3'], card: 'e4' },
        { line: ['e1', 'e2', 'e3', 'e4'], card: 'e5' },
        { line: ['e1', 'e2', 'e3', 'e4', 'e5'], card: 'e6' },
        { line: ['e1', 'e2'], card: 'e3' },
      ]),
    ]);
    const { state, context } = start(config, plan);
    let current = apply(state, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'PICK', pick: 3, at: 0 });
    current = apply(current, context, { type: 'CONFIRM', at: 0 });
    expect(current.lastResult?.base).toBe(5);
    expect(current.line.map((card) => card.eventId)).toEqual(['e1', 'e2', 'e3']);
    expect(current.line[2].ownerTeamIndex).toBe(0);

    current = apply(current, context, { type: 'NEXT', at: 0 });
    current = apply(current, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'PICK', pick: 1, at: 0 });
    current = apply(current, context, { type: 'CONFIRM', at: 0 });
    expect(current.lastResult?.base).toBe(0);
    expect(current.line.map((card) => card.eventId)).toEqual([
      'e1', 'e2', 'e3', 'e4',
    ]);
    expect(current.line[3].ownerTeamIndex).toBeNull();

    for (let index = 0; index < 2; index += 1) {
      while (current.stage === 'review') {
        current = apply(current, context, { type: 'NEXT', at: 0 });
      }
      current = apply(current, context, { type: 'OPEN', at: 0 });
      current = apply(current, context, { type: 'PICK', pick: 5 + index, at: 0 });
      current = apply(current, context, { type: 'CONFIRM', at: 0 });
    }
    expect(current.line).toHaveLength(6);
    while (current.stage === 'review') {
      current = apply(current, context, { type: 'NEXT', at: 0 });
    }
    current = apply(current, context, { type: 'OPEN', at: 0 });
    expect(current.line.map((card) => card.eventId)).toEqual(['e1', 'e2']);
  });

  it('pays insert 10 and does not carry its line', () => {
    const config = makeConfig({ blocks: [{ mode: 'insert', count: 2, speed: false }] });
    const plan = makePlan([
      insertBlock([
        { line: ['e1', 'e2', 'e3', 'e4'], card: 'e5' },
        { line: ['e2', 'e3', 'e4', 'e5'], card: 'e1' },
      ]),
    ]);
    const { state, context } = start(config, plan);
    let current = apply(state, context, { type: 'OPEN', at: 0 });
    current = apply(current, context, { type: 'PICK', pick: 5, at: 0 });
    current = apply(current, context, { type: 'CONFIRM', at: 0 });
    expect(current.lastResult?.base).toBe(10);
    expect(current.teams[0].score).toBe(10);
    current = apply(current, context, { type: 'NEXT', at: 0 });
    current = apply(current, context, { type: 'OPEN', at: 0 });
    expect(current.line.map((card) => card.eventId)).toEqual([
      'e2', 'e3', 'e4', 'e5',
    ]);
    current = apply(current, context, { type: 'PICK', pick: 1, at: 0 });
    current = apply(current, context, { type: 'CONFIRM', at: 0 });
    expect(current.lastResult?.base).toBe(10);
    expect(current.teams[1].score).toBe(10);
  });
});

describe('match · guards', () => {
  it('rejects stale revisions and foreign match ids without effects', () => {
    const { state, context } = start(
      makeConfig(),
      makePlan([compareBlock([['e1', 'e2'], ['e2', 'e3']])]),
    );
    const opened = apply(state, context, { type: 'OPEN', at: 0 });
    expect(opened.revision).toBe(1);

    const stale = reduce(
      opened,
      { type: 'OPEN', at: 0, matchId: opened.matchId, revision: 0 },
      context,
    );
    expect(stale.state).toBe(opened);
    expect(stale.effects.accepted).toBe(false);

    const foreign = reduce(
      opened,
      { type: 'OPEN', at: 0, matchId: 'other', revision: opened.revision },
      context,
    );
    expect(foreign.state).toBe(opened);
    expect(foreign.effects.accepted).toBe(false);

    const picked = apply(opened, context, { type: 'PICK', pick: 1, at: 0 });
    expect(picked.teams[0].score).toBe(5);
    const repeated = reduce(
      picked,
      { type: 'PICK', pick: 1, at: 0, matchId: picked.matchId, revision: opened.revision },
      context,
    );
    expect(repeated.state).toBe(picked);
    expect(repeated.state.teams[0].score).toBe(5);
  });

  it('ignores invalid picks and answers after the question is resolved', () => {
    const { state, context } = start(
      makeConfig(),
      makePlan([compareBlock([['e1', 'e2'], ['e2', 'e3']])]),
    );
    const opened = apply(state, context, { type: 'OPEN', at: 0 });
    const invalid = doAction(opened, context, { type: 'PICK', pick: 3, at: 0 });
    expect(invalid.state).toBe(opened);
    expect(invalid.effects.accepted).toBe(false);

    const decision = apply(opened, context, { type: 'PICK', pick: 1, at: 0 });
    expect(decision.stage).toBe('decision');
    const late = doAction(decision, context, { type: 'PICK', pick: 1, at: 0 });
    expect(late.state).toBe(decision);
    expect(late.effects.accepted).toBe(false);
    expect(decision.teams[0].score).toBe(5);
  });
});

const actsDataset: Dataset = { ...dataset, slug: 'acts' };

function rankOfEvent(eventId: string): number {
  return Number(eventId.slice(1));
}

function positionIn(line: readonly string[], card: string): number {
  return line.filter((id) => rankOfEvent(id) < rankOfEvent(card)).length + 1;
}

const engineBlocks: Record<Mode, PlanBlock> = {
  compare: compareBlock([
    ['e1', 'e2'],
    ['e2', 'e3'],
  ]),
  line: lineBlock([
    { line: ['e1', 'e2'], card: 'e3' },
    { line: ['e1', 'e2', 'e3'], card: 'e4' },
  ]),
  restore: restoreBlock([
    ['e3', 'e1', 'e4', 'e2'],
    ['e2', 'e4', 'e1', 'e3'],
  ]),
  repair: repairBlock([
    { events: ['e2', 'e1', 'e4', 'e3', 'e5'], target: 'e4' },
    { events: ['e1', 'e2', 'e3', 'e4', 'e5'], target: 'e2' },
  ]),
  insert: insertBlock([
    { line: ['e1', 'e2', 'e3', 'e4'], card: 'e5' },
    { line: ['e2', 'e3', 'e4', 'e5'], card: 'e1' },
  ]),
};

const engineDatasets: Array<[string, Dataset]> = [
  ['jesus', dataset],
  ['acts', actsDataset],
];
const ENGINE_MODES: Mode[] = ['compare', 'line', 'restore', 'repair', 'insert'];

function engineStart(
  mode: Mode,
  gameDataset: Dataset,
  seconds: Config['seconds'],
  count = 2,
): { state: State; context: MatchContext } {
  const config = makeConfig({
    slug: gameDataset.slug,
    seconds,
    blocks: [{ mode, count, speed: seconds !== null }],
  });
  const plan = makePlan([
    { mode, questions: engineBlocks[mode].questions.slice(0, count) },
  ]);
  const context: MatchContext = { config, dataset: gameDataset, plan };
  const state = createMatch(
    config,
    gameDataset,
    plan,
    `match-${gameDataset.slug}-${mode}-${count}`,
  );
  return { state, context };
}

describe('match · five modes on both collections', () => {
  it('plays every mode correctly and rejects a repeated action', () => {
    for (const [, gameDataset] of engineDatasets) {
      for (const mode of ENGINE_MODES) {
        const { state, context } = engineStart(mode, gameDataset, null);
        const block = context.plan.blocks[0];
        let current = apply(state, context, { type: 'OPEN', at: 0 });
        switch (mode) {
          case 'compare': {
            const question = block.questions[0] as CompareQuestion;
            const pick = rankOfEvent(question.left) < rankOfEvent(question.right) ? 1 : 2;
            current = apply(current, context, { type: 'PICK', pick, at: 0 });
            const rejected = doAction(current, context, { type: 'PICK', pick, at: 0 });
            expect(rejected.state).toBe(current);
            expect(current.stage).toBe('decision');
            break;
          }
          case 'line': {
            const question = block.questions[0] as LineQuestion;
            const pick = positionIn(question.line, question.card);
            current = apply(current, context, { type: 'PICK', pick, at: 0 });
            const rejected = doAction(current, context, { type: 'PICK', pick, at: 0 });
            expect(rejected.state).toBe(current);
            current = apply(current, context, { type: 'CONFIRM', at: 0 });
            break;
          }
          case 'insert': {
            const question = block.questions[0] as InsertQuestion;
            const pick = positionIn(question.line, question.card);
            current = apply(current, context, { type: 'PICK', pick, at: 0 });
            const rejected = doAction(current, context, { type: 'PICK', pick, at: 0 });
            expect(rejected.state).toBe(current);
            current = apply(current, context, { type: 'CONFIRM', at: 0 });
            break;
          }
          case 'restore': {
            const question = block.questions[0] as RestoreQuestion;
            const order = [...question.events].sort(
              (left, right) => rankOfEvent(left) - rankOfEvent(right),
            );
            const firstPick = question.events.indexOf(order[0]) + 1;
            current = apply(current, context, { type: 'PICK', pick: firstPick, at: 0 });
            const rejected = doAction(current, context, {
              type: 'PICK',
              pick: firstPick,
              at: 0,
            });
            expect(rejected.state).toBe(current);
            for (const eventId of order.slice(1)) {
              current = apply(current, context, {
                type: 'PICK',
                pick: question.events.indexOf(eventId) + 1,
                at: 0,
              });
            }
            current = apply(current, context, { type: 'CONFIRM', at: 0 });
            break;
          }
          case 'repair': {
            const question = block.questions[0] as RepairQuestion;
            const pick = question.events.indexOf(question.target) + 1;
            current = apply(current, context, { type: 'PICK', pick, at: 0 });
            const rejected = doAction(current, context, { type: 'PICK', pick, at: 0 });
            expect(rejected.state).toBe(current);
            current = apply(current, context, { type: 'CONFIRM', at: 0 });
            expect(current.stage).toBe('ready');
            current = apply(current, context, { type: 'OPEN', at: 0 });
            const remainder = question.events.filter((id) => id !== question.target);
            current = apply(current, context, {
              type: 'PICK',
              pick: positionIn(remainder, question.target),
              at: 0,
            });
            current = apply(current, context, { type: 'CONFIRM', at: 0 });
            break;
          }
        }
        expect(current.lastResult?.reason, `${gameDataset.slug} ${mode}`).toBe('correct');
        expect(current.teams.some((team) => team.score > 0)).toBe(true);
      }
    }
  });

  it('counts one error in every mode', () => {
    for (const [, gameDataset] of engineDatasets) {
      for (const mode of ENGINE_MODES) {
        const { state, context } = engineStart(mode, gameDataset, null);
        const block = context.plan.blocks[0];
        let current = apply(state, context, { type: 'OPEN', at: 0 });
        switch (mode) {
          case 'compare': {
            const question = block.questions[0] as CompareQuestion;
            const wrong = rankOfEvent(question.left) < rankOfEvent(question.right) ? 2 : 1;
            current = apply(current, context, { type: 'PICK', pick: wrong, at: 0 });
            break;
          }
          case 'line': {
            const question = block.questions[0] as LineQuestion;
            const correct = positionIn(question.line, question.card);
            current = apply(current, context, {
              type: 'PICK',
              pick: correct === 1 ? 2 : 1,
              at: 0,
            });
            current = apply(current, context, { type: 'CONFIRM', at: 0 });
            break;
          }
          case 'insert': {
            const question = block.questions[0] as InsertQuestion;
            const correct = positionIn(question.line, question.card);
            current = apply(current, context, {
              type: 'PICK',
              pick: correct === 1 ? 2 : 1,
              at: 0,
            });
            current = apply(current, context, { type: 'CONFIRM', at: 0 });
            break;
          }
          case 'restore': {
            const question = block.questions[0] as RestoreQuestion;
            const reversed = [...question.events].sort(
              (left, right) => rankOfEvent(right) - rankOfEvent(left),
            );
            for (const eventId of reversed) {
              current = apply(current, context, {
                type: 'PICK',
                pick: question.events.indexOf(eventId) + 1,
                at: 0,
              });
            }
            current = apply(current, context, { type: 'CONFIRM', at: 0 });
            break;
          }
          case 'repair': {
            const question = block.questions[0] as RepairQuestion;
            const targetIndex = question.events.indexOf(question.target);
            current = apply(current, context, {
              type: 'PICK',
              pick: targetIndex === 0 ? 2 : 1,
              at: 0,
            });
            current = apply(current, context, { type: 'CONFIRM', at: 0 });
            break;
          }
        }
        expect(current.lastResult?.reason, `${gameDataset.slug} ${mode}`).toBe('wrong');
        expect(
          current.teams.reduce((sum, team) => sum + team.errors, 0),
          `${gameDataset.slug} ${mode}`,
        ).toBe(1);
      }
    }
  });

  it('times out exactly at the limit in every mode', () => {
    for (const [, gameDataset] of engineDatasets) {
      for (const mode of ENGINE_MODES) {
        const { state, context } = engineStart(mode, gameDataset, 10, 1);
        let current = apply(state, context, { type: 'OPEN', at: 0 });
        current = apply(current, context, { type: 'TICK', at: 9_999 });
        expect(current.remainingMs, `${gameDataset.slug} ${mode}`).toBe(1);
        current = apply(current, context, { type: 'PICK', pick: 1, at: 10_000 });
        expect(current.lastResult?.reason, `${gameDataset.slug} ${mode}`).toBe('timeout');
        expect(
          current.teams.reduce((sum, team) => sum + team.errors, 0),
          `${gameDataset.slug} ${mode}`,
        ).toBe(1);
      }
    }
  });
});
