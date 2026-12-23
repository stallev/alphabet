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
  Plan,
  PlanBlock,
  ReduceResult,
  RepairQuestion,
  State,
} from './types';

/**
 * R08-T7: эталонные партии §1.2 карты приёмки с точными значениями
 * и очередью на каждом шаге. Вопросы задаются планом, ответы вводятся
 * только действиями reduce.
 */

const dataset: Dataset = {
  slug: 'jesus',
  version: 1,
  events: Array.from({ length: 10 }, (_, index) => ({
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
    questions: pairs.map(([left, right]): CompareQuestion => ({ mode: 'compare', left, right })),
  };
}

function lineBlock(questions: Array<{ line: string[]; card: string }>): PlanBlock {
  return {
    mode: 'line',
    questions: questions.map(({ line, card }): LineQuestion => ({ mode: 'line', line, card })),
  };
}

function insertBlock(questions: Array<{ line: string[]; card: string }>): PlanBlock {
  return {
    mode: 'insert',
    questions: questions.map(({ line, card }): InsertQuestion => ({ mode: 'insert', line, card })),
  };
}

function repairBlock(questions: Array<{ events: string[]; target: string }>): PlanBlock {
  return {
    mode: 'repair',
    questions: questions.map(({ events, target }): RepairQuestion => ({ mode: 'repair', events, target })),
  };
}

interface Running {
  state: State;
  context: MatchContext;
}

function start(config: Config, plan: Plan): Running {
  return { state: createMatch(config, dataset, plan, 'match-1'), context: { config, dataset, plan } };
}

function act(
  state: State,
  partial: Record<string, unknown> & { type: Action['type'] },
): Action {
  return { ...partial, matchId: state.matchId, revision: state.revision } as Action;
}

function doAction(
  running: Running,
  partial: Record<string, unknown> & { type: Action['type'] },
): ReduceResult {
  return reduce(running.state, act(running.state, partial), running.context);
}

function apply(
  running: Running,
  partial: Record<string, unknown> & { type: Action['type'] },
): void {
  running.state = doAction(running, partial).state;
}

function scores(state: State): number[] {
  return state.teams.map((team) => team.score);
}

function errors(state: State): number[] {
  return state.teams.map((team) => team.errors);
}

describe('§1.2 пример 1 · compare: бонус, серия, ошибка и передача', () => {
  it('даёт 8, 20, ошибку с передачей и итог 20:5 в пользу A', () => {
    const config = makeConfig({
      seconds: 30,
      limit: null,
      blocks: [{ mode: 'compare', count: 4, speed: true }],
    });
    const plan = makePlan([
      compareBlock([
        ['e1', 'e2'],
        ['e2', 'e3'],
        ['e3', 'e4'],
        ['e4', 'e5'],
      ]),
    ]);
    const running = start(config, plan);

    apply(running, { type: 'OPEN', at: 0 });
    expect(running.state.stage).toBe('ask');
    expect(running.state.teamIndex).toBe(0);
    expect(running.state.turn).toBe(1);

    apply(running, { type: 'PICK', pick: 1, at: 8_000 });
    expect(running.state.stage).toBe('decision');
    expect(running.state.series).toBe(1);
    expect(scores(running.state)).toEqual([8, 0]);
    expect(running.state.lastResult).toMatchObject({ base: 5, bonus: 3, reason: 'correct' });

    apply(running, { type: 'CONTINUE', at: 8_000 });
    expect(running.state.questionIndex).toBe(1);
    expect(running.state.teamIndex).toBe(0);
    expect(running.state.turn).toBe(1);

    apply(running, { type: 'OPEN', at: 8_000 });
    apply(running, { type: 'PICK', pick: 1, at: 24_000 });
    expect(running.state.stage).toBe('decision');
    expect(running.state.series).toBe(2);
    expect(scores(running.state)).toEqual([20, 0]);
    expect(running.state.lastResult).toMatchObject({ base: 10, bonus: 2, reason: 'correct' });

    apply(running, { type: 'CONTINUE', at: 24_000 });
    apply(running, { type: 'OPEN', at: 24_000 });
    apply(running, { type: 'PICK', pick: 2, at: 30_000 });
    expect(running.state.stage).toBe('review');
    expect(scores(running.state)).toEqual([20, 0]);
    expect(errors(running.state)).toEqual([1, 0]);
    expect(running.state.teamIndex).toBe(1);
    expect(running.state.turn).toBe(2);
    expect(running.state.transferApplied).toBe(true);
    expect(running.state.lastResult).toMatchObject({ base: 0, bonus: 0, reason: 'wrong' });

    apply(running, { type: 'NEXT', at: 30_000 });
    expect(running.state.questionIndex).toBe(3);
    expect(running.state.teamIndex).toBe(1);
    expect(running.state.turn).toBe(2);

    apply(running, { type: 'OPEN', at: 30_000 });
    apply(running, { type: 'PICK', pick: 1, at: 57_000 });
    expect(running.state.stage).toBe('finished');
    expect(scores(running.state)).toEqual([20, 5]);
    expect(running.state.winners).toEqual([0]);
    expect(running.state.finishedReason).toBe('score');
    expect(running.state.lastResult).toMatchObject({ base: 5, bonus: 0, reason: 'correct' });
    expect(running.state.history).toHaveLength(4);
  });

  it('даёт 5/15/30/50/80 без бонусов и переход без выбора на пятом верном', () => {
    const config = makeConfig({
      seconds: 30,
      blocks: [
        { mode: 'compare', count: 5, speed: false },
        { mode: 'line', count: 1, speed: false },
      ],
    });
    const plan = makePlan([
      compareBlock([
        ['e1', 'e2'],
        ['e2', 'e3'],
        ['e3', 'e4'],
        ['e4', 'e5'],
        ['e5', 'e6'],
      ]),
      lineBlock([{ line: ['e7', 'e8'], card: 'e9' }]),
    ]);
    const running = start(config, plan);
    apply(running, { type: 'OPEN', at: 0 });

    const cumulative = [5, 15, 30, 50, 80];
    const bases = [5, 10, 15, 20, 30];
    cumulative.forEach((total, index) => {
      apply(running, { type: 'PICK', pick: 1, at: 0 });
      expect(scores(running.state)).toEqual([total, 0]);
      expect(running.state.lastResult?.base).toBe(bases[index]);
      if (index < 4) {
        expect(running.state.stage).toBe('decision');
        apply(running, { type: 'CONTINUE', at: 0 });
        apply(running, { type: 'OPEN', at: 0 });
      }
    });
    expect(running.state.stage).toBe('transition');
    expect(running.state.series).toBe(5);
    expect(running.state.lastResult?.reason).toBe('correct');

    apply(running, { type: 'NEXT', at: 0 });
    expect(running.state.blockIndex).toBe(1);
    expect(running.state.questionIndex).toBe(0);
    expect(running.state.series).toBe(0);
    expect(running.state.stage).toBe('ready');
  });
});

describe('§1.2 пример 2 · выбывание, ничья и очередь', () => {
  it('при лимите 1 выбывает A и B побеждает немедленно при счёте 40:0', () => {
    const config = makeConfig({ limit: 1, blocks: [{ mode: 'compare', count: 2, speed: false }] });
    const plan = makePlan([
      compareBlock([
        ['e1', 'e2'],
        ['e2', 'e3'],
      ]),
    ]);
    const running = start(config, plan);
    // Предусловие примера: A лидирует 40:0 перед последней ошибкой.
    running.state = { ...running.state, teams: [{ score: 40, errors: 0 }, { score: 0, errors: 0 }] };

    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'PICK', pick: 2, at: 0 });
    expect(scores(running.state)).toEqual([40, 0]);
    expect(errors(running.state)).toEqual([1, 0]);
    expect(running.state.winners).toEqual([1]);
    expect(running.state.finishedReason).toBe('last-team');
    expect(running.state.stage).toBe('finished');

    const before = running.state;
    apply(running, { type: 'OPEN', at: 0 });
    expect(running.state).toBe(before);
  });

  it('без выбывания при равных очках объявляет всех лидеров', () => {
    const config = makeConfig({ limit: null, blocks: [{ mode: 'compare', count: 2, speed: false }] });
    const plan = makePlan([
      compareBlock([
        ['e1', 'e2'],
        ['e2', 'e3'],
      ]),
    ]);
    const running = start(config, plan);

    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'PICK', pick: 1, at: 0 });
    expect(running.state.stage).toBe('decision');
    apply(running, { type: 'PASS', at: 0 });
    expect(running.state.teamIndex).toBe(1);
    expect(running.state.turn).toBe(2);

    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'PICK', pick: 1, at: 0 });
    expect(scores(running.state)).toEqual([5, 5]);
    expect(running.state.winners).toEqual([0, 1]);
    expect(running.state.finishedReason).toBe('score');
    expect(running.state.stage).toBe('finished');
  });

  it('при трёх командах и выбывшей B очередь идёт A → C → A', () => {
    const config = makeConfig({
      names: ['A', 'B', 'C'],
      limit: 5,
      blocks: [{ mode: 'compare', count: 3, speed: false }],
    });
    const plan = makePlan([
      compareBlock([
        ['e1', 'e2'],
        ['e2', 'e3'],
        ['e3', 'e4'],
      ]),
    ]);
    const running = start(config, plan);
    // B уже выбыла: предел 5 достигнут.
    running.state = {
      ...running.state,
      teams: [{ score: 0, errors: 0 }, { score: 0, errors: 5 }, { score: 0, errors: 0 }],
    };

    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'PICK', pick: 2, at: 0 });
    expect(running.state.teamIndex).toBe(2);
    expect(running.state.turn).toBe(2);

    apply(running, { type: 'NEXT', at: 0 });
    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'PICK', pick: 2, at: 0 });
    expect(running.state.teamIndex).toBe(0);
    expect(running.state.turn).toBe(3);
  });
});

describe('§1.2 пример 3 · line: очки, ошибка и граница блока', () => {
  it('даёт 5/10/15/20 подряд, следующий вопрос снова с 5', () => {
    const config = makeConfig({
      blocks: [{ mode: 'line', count: 5, speed: false }],
    });
    const plan = makePlan([
      lineBlock([
        { line: ['e1', 'e2'], card: 'e3' },
        { line: ['e1', 'e2', 'e3'], card: 'e4' },
        { line: ['e1', 'e2', 'e3', 'e4'], card: 'e5' },
        { line: ['e1', 'e2', 'e3', 'e4', 'e5'], card: 'e6' },
        { line: ['e7', 'e8'], card: 'e9' },
      ]),
    ]);
    const running = start(config, plan);
    const bases: number[] = [];
    const lengths: number[] = [];

    for (let index = 0; index < 5; index += 1) {
      apply(running, { type: 'OPEN', at: 0 });
      lengths.push(running.state.line.length);
      apply(running, { type: 'PICK', pick: running.state.line.length + 1, at: 0 });
      apply(running, { type: 'CONFIRM', at: 0 });
      bases.push(running.state.lastResult?.base ?? -1);
      if (index < 4) apply(running, { type: 'NEXT', at: 0 });
    }

    expect(lengths).toEqual([2, 3, 4, 5, 2]);
    expect(bases).toEqual([5, 10, 15, 20, 5]);
    expect(scores(running.state).reduce((sum, value) => sum + value, 0)).toBe(55);
  });

  it('при ошибке на второй вставке линия из четырёх и новая карта без владельца', () => {
    const config = makeConfig({
      blocks: [{ mode: 'line', count: 2, speed: false }],
    });
    const plan = makePlan([
      lineBlock([
        { line: ['e1', 'e2'], card: 'e3' },
        { line: ['e1', 'e2', 'e3'], card: 'e4' },
      ]),
    ]);
    const running = start(config, plan);

    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'PICK', pick: 3, at: 0 });
    apply(running, { type: 'CONFIRM', at: 0 });
    expect(running.state.line).toEqual([
      { eventId: 'e1', ownerTeamIndex: null },
      { eventId: 'e2', ownerTeamIndex: null },
      { eventId: 'e3', ownerTeamIndex: 0 },
    ]);
    apply(running, { type: 'NEXT', at: 0 });

    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'PICK', pick: 1, at: 0 });
    apply(running, { type: 'CONFIRM', at: 0 });
    expect(running.state.line.map((card) => card.eventId)).toEqual(['e1', 'e2', 'e3', 'e4']);
    expect(running.state.line[3].ownerTeamIndex).toBeNull();
    expect(running.state.line[2].ownerTeamIndex).toBe(0);
    expect(scores(running.state)).toEqual([5, 0]);
    expect(errors(running.state)).toEqual([0, 1]);
  });

  it('граница блока сбрасывает линию', () => {
    const config = makeConfig({
      blocks: [
        { mode: 'line', count: 1, speed: false },
        { mode: 'insert', count: 1, speed: false },
      ],
    });
    const plan = makePlan([
      lineBlock([{ line: ['e1', 'e2'], card: 'e3' }]),
      insertBlock([{ line: ['e6', 'e7', 'e8', 'e9'], card: 'e5' }]),
    ]);
    const running = start(config, plan);

    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'PICK', pick: 3, at: 0 });
    apply(running, { type: 'CONFIRM', at: 0 });
    expect(running.state.line).toHaveLength(3);
    apply(running, { type: 'NEXT', at: 0 });
    expect(running.state.line).toEqual([]);
    expect(running.state.blockIndex).toBe(1);

    apply(running, { type: 'OPEN', at: 0 });
    expect(running.state.line.map((card) => card.eventId)).toEqual(['e6', 'e7', 'e8', 'e9']);
    expect(running.state.line.every((card) => card.ownerTeamIndex === null)).toBe(true);
  });
});

describe('§1.2 пример 4 · repair: два этапа, бонус и тайм-аут', () => {
  function repairQuestion(): PlanBlock {
    return repairBlock([{ events: ['e1', 'e2', 'e3', 'e4', 'e5'], target: 'e3' }]);
  }

  it('даёт 9 + 8 с → 22', () => {
    const config = makeConfig({
      seconds: 30,
      blocks: [{ mode: 'repair', count: 1, speed: true }],
    });
    const running = start(config, makePlan([repairQuestion()]));

    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'PICK', pick: 3, at: 9_000 });
    apply(running, { type: 'CONFIRM', at: 9_000 });
    expect(scores(running.state)).toEqual([10, 0]);
    expect(running.state.repairStage).toBe(2);
    expect(running.state.repairCostMs).toBe(9_000);

    apply(running, { type: 'OPEN', at: 9_000 });
    apply(running, { type: 'PICK', pick: 3, at: 17_000 });
    apply(running, { type: 'CONFIRM', at: 17_000 });
    expect(running.state.lastResult).toMatchObject({ base: 10, bonus: 2, firstStage: 10 });
    expect(scores(running.state)).toEqual([22, 0]);
  });

  it('при тайм-ауте второго этапа оставляет 10 очков и одну ошибку', () => {
    const config = makeConfig({
      seconds: 30,
      blocks: [{ mode: 'repair', count: 1, speed: true }],
    });
    const running = start(config, makePlan([repairQuestion()]));

    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'PICK', pick: 3, at: 0 });
    apply(running, { type: 'CONFIRM', at: 0 });
    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'TICK', at: 30_000 });
    expect(running.state.lastResult).toMatchObject({
      base: 0,
      firstStage: 10,
      reason: 'timeout',
    });
    expect(scores(running.state)).toEqual([10, 0]);
    expect(errors(running.state)).toEqual([1, 0]);
  });

  function bonusFor(totalMs: number, firstMs: number): number {
    const config = makeConfig({
      seconds: 60,
      blocks: [{ mode: 'repair', count: 1, speed: true }],
    });
    const running = start(config, makePlan([repairQuestion()]));
    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'PICK', pick: 3, at: firstMs });
    apply(running, { type: 'CONFIRM', at: firstMs });
    apply(running, { type: 'OPEN', at: firstMs });
    apply(running, { type: 'PICK', pick: 3, at: totalMs });
    apply(running, { type: 'CONFIRM', at: totalMs });
    return running.state.lastResult?.bonus ?? -1;
  }

  it('сравнивает пороги бонуса по сумме двух этапов до округления', () => {
    expect(bonusFor(10_000, 4_000)).toBe(3);
    expect(bonusFor(10_001, 4_000)).toBe(2);
    expect(bonusFor(18_000, 9_000)).toBe(2);
    expect(bonusFor(18_001, 9_000)).toBe(1);
    expect(bonusFor(26_000, 13_000)).toBe(1);
    expect(bonusFor(26_001, 13_000)).toBe(0);
  });

  it('при лимите 10 с ровно 10000 мс считается истечением', () => {
    const config = makeConfig({
      seconds: 10,
      blocks: [{ mode: 'repair', count: 1, speed: true }],
    });
    const running = start(config, makePlan([repairQuestion()]));
    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'TICK', at: 10_000 });
    expect(running.state.lastResult?.reason).toBe('timeout');
    expect(errors(running.state)).toEqual([1, 0]);
  });

  it('полный выбор на 9999 и подтверждение через минуту дают +3', () => {
    const config = makeConfig({
      seconds: 10,
      blocks: [{ mode: 'repair', count: 1, speed: true }],
    });
    const running = start(config, makePlan([repairQuestion()]));

    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'PICK', pick: 3, at: 9_999 });
    apply(running, { type: 'CONFIRM', at: 69_999 });
    expect(running.state.repairCostMs).toBe(9_999);

    apply(running, { type: 'OPEN', at: 69_999 });
    apply(running, { type: 'PICK', pick: 3, at: 69_999 });
    apply(running, { type: 'CONFIRM', at: 69_999 });
    expect(running.state.lastResult).toMatchObject({ bonus: 3 });
    expect(scores(running.state)).toEqual([23, 0]);
  });

  it('отмена после полного выбора и ещё 1 мс приводят к ошибке', () => {
    const config = makeConfig({
      seconds: 10,
      blocks: [{ mode: 'repair', count: 1, speed: true }],
    });
    const running = start(config, makePlan([repairQuestion()]));

    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'PICK', pick: 3, at: 9_999 });
    expect(running.state.stage).toBe('confirm');
    apply(running, { type: 'UNDO', at: 9_999 });
    expect(running.state.stage).toBe('ask');
    apply(running, { type: 'TICK', at: 10_000 });
    expect(running.state.lastResult?.reason).toBe('timeout');
    expect(errors(running.state)).toEqual([1, 0]);
  });
});

describe('§1.2 пример 5 · переход, пауза и финал', () => {
  it('после 2 с и паузы 20 с остаётся 3 с, ручной NEXT не открывает второй вопрос', () => {
    const config = makeConfig({
      blocks: [
        { mode: 'compare', count: 1, speed: false },
        { mode: 'line', count: 1, speed: false },
      ],
    });
    const plan = makePlan([
      compareBlock([['e1', 'e2']]),
      lineBlock([{ line: ['e1', 'e2'], card: 'e3' }]),
    ]);
    const running = start(config, plan);

    apply(running, { type: 'OPEN', at: 0 });
    apply(running, { type: 'PICK', pick: 1, at: 0 });
    expect(running.state.stage).toBe('transition');
    expect(running.state.transitionRemainingMs).toBe(5_000);

    apply(running, { type: 'TICK', at: 2_000 });
    expect(running.state.transitionRemainingMs).toBe(3_000);
    apply(running, { type: 'PAUSE', reason: 'manual', at: 2_000 });
    apply(running, { type: 'RESUME', at: 22_000 });
    apply(running, { type: 'TICK', at: 23_000 });
    expect(running.state.transitionRemainingMs).toBe(2_000);

    apply(running, { type: 'NEXT', at: 23_000 });
    expect(running.state.blockIndex).toBe(1);
    expect(running.state.questionIndex).toBe(0);
    expect(running.state.stage).toBe('ready');

    const afterManualNext = running.state;
    apply(running, { type: 'TICK', at: 25_000 });
    expect(running.state).toBe(afterManualNext);
    expect(running.state.questionIndex).toBe(0);

    apply(running, { type: 'OPEN', at: 25_000 });
    apply(running, { type: 'PICK', pick: 3, at: 25_000 });
    apply(running, { type: 'CONFIRM', at: 25_000 });
    expect(running.state.stage).toBe('finished');
    const finalScore = scores(running.state);
    apply(running, { type: 'NEXT', at: 26_000 });
    expect(running.state.stage).toBe('finished');
    expect(scores(running.state)).toEqual(finalScore);
  });
});
