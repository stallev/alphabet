import { describe, expect, it } from 'vitest';

import { createSnapshot } from '../validators/snapshot';
import { createMatch, reduce } from './match';
import { replayMatch } from './replay';
import type { Action, Config, Dataset, MatchContext, Plan, State } from './types';

const dataset: Dataset = {
  slug: 'jesus',
  version: 1,
  events: [
    { id: 'e1', title: 'One', rank: 1, reference: 'r1', groups: [] },
    { id: 'e2', title: 'Two', rank: 2, reference: 'r2', groups: [] },
    { id: 'e3', title: 'Three', rank: 3, reference: 'r3', groups: [] },
  ],
};

const config: Config = {
  slug: 'jesus',
  version: 1,
  names: ['A', 'B'],
  limit: null,
  seconds: 30,
  blocks: [
    { mode: 'compare', count: 2, speed: true },
    { mode: 'line', count: 1, speed: true },
  ],
};

const plan: Plan = {
  generatorVersion: 1,
  seed: 7,
  blocks: [
    {
      mode: 'compare',
      questions: [
        { mode: 'compare', left: 'e1', right: 'e2' },
        { mode: 'compare', left: 'e2', right: 'e3' },
      ],
    },
    {
      mode: 'line',
      questions: [
        { mode: 'line', line: ['e1', 'e3'], card: 'e2' },
        { mode: 'line', line: ['e1', 'e2', 'e3'], card: 'e3' },
      ],
    },
  ],
};

const context: MatchContext = { config, dataset, plan };

/** Как настоящие часы: перед действием в ask состояние досчитывается до `at`. */
function playWith(state: State, action: Action, ctx: MatchContext): State {
  let base = state;
  if (base.stage === 'ask' && base.clockStartedAt !== null) {
    base = reduce(
      base,
      { type: 'TICK', at: action.at, matchId: base.matchId, revision: base.revision },
      ctx,
    ).state;
  }
  const result = reduce(base, action, ctx);
  if (!result.effects.accepted) throw new Error(`rejected ${action.type}`);
  return result.state;
}

function play(state: State, action: Action): State {
  return playWith(state, action, context);
}

function pauseAt(state: State, at: number, ctx: MatchContext = context): State {
  const result = reduce(
    state,
    { type: 'PAUSE', reason: 'manual', matchId: state.matchId, revision: state.revision, at },
    ctx,
  );
  if (!result.effects.accepted) throw new Error('pause rejected');
  return result.state;
}

function expectReplay(state: State): void {
  const outcome = replay(state);
  expect(outcome.ok).toBe(true);
  if (outcome.ok) {
    expect(outcome.state.stage).toBe(state.stage);
    expect(outcome.state.paused?.reason).toBe(state.paused?.reason);
  }
}

function target(state: State, at = 0) {
  return { matchId: state.matchId, revision: state.revision, at };
}

function snapshotOf(state: State) {
  return createSnapshot({
    matchId: state.matchId,
    config,
    effects: { sound: true, visuals: true },
    dataset,
    plan,
    state,
  });
}

function replay(state: State) {
  return replayMatch({
    config,
    dataset,
    plan,
    matchId: state.matchId,
    saved: snapshotOf(state).state,
  });
}

function playToReview(): State {
  let state = createMatch(config, dataset, plan, 'match-1');
  state = play(state, { type: 'OPEN', ...target(state, 0) });
  state = play(state, { type: 'PICK', pick: 1, ...target(state, 8_000) });
  state = play(state, { type: 'CONTINUE', ...target(state) });
  state = play(state, { type: 'OPEN', ...target(state, 8_000) });
  state = play(state, { type: 'PICK', pick: 2, ...target(state, 16_000) });
  state = play(state, { type: 'NEXT', ...target(state, 16_000) });
  state = play(state, { type: 'OPEN', ...target(state, 16_000) });
  state = play(state, { type: 'PICK', pick: 2, ...target(state, 20_000) });
  state = play(state, { type: 'CONFIRM', ...target(state, 20_000) });
  return state;
}

describe('replayMatch', () => {
  it('reproduces a match played to review without effects', () => {
    const state = playToReview();
    expect(state.stage).toBe('review');
    const outcome = replay(state);
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.state.teams).toEqual(state.teams);
      expect(outcome.state.history).toEqual(state.history);
      expect(outcome.state.stage).toBe('review');
    }
  });

  it('reproduces a paused ask state after a frozen confirm', () => {
    let state = playToReview();
    expect(state.stage).toBe('review');
    state = play(state, { type: 'NEXT', ...target(state) });
    state = play(state, { type: 'OPEN', ...target(state, 20_000) });
    state = reduce(
      state,
      { type: 'TICK', at: 22_000, matchId: state.matchId, revision: state.revision },
      context,
    ).state;
    const paused = reduce(
      state,
      { type: 'PAUSE', reason: 'manual', ...target(state, 23_500) },
      context,
    ).state;
    expect(paused.paused?.reason).toBe('manual');
    expect(paused.remainingMs).toBe(26_500);

    const outcome = replay(paused);
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.state.remainingMs).toBe(paused.remainingMs);
      expect(outcome.state.paused?.reason).toBe('manual');
    }
  });

  it('reproduces a pause in decision', () => {
    let state = createMatch(config, dataset, plan, 'match-1');
    state = play(state, { type: 'OPEN', ...target(state, 0) });
    state = play(state, { type: 'PICK', pick: 1, ...target(state, 8_000) });
    expect(state.stage).toBe('decision');
    expectReplay(pauseAt(state, 9_000));
  });

  it('reproduces a pause in confirm', () => {
    let state = playToReview();
    state = play(state, { type: 'NEXT', ...target(state) });
    state = play(state, { type: 'OPEN', ...target(state, 20_000) });
    state = play(state, { type: 'PICK', pick: 2, ...target(state, 24_000) });
    expect(state.stage).toBe('confirm');
    expectReplay(pauseAt(state, 24_500));
  });

  it('reproduces a pause in repair stage 2', () => {
    const repairDataset: Dataset = {
      slug: 'jesus',
      version: 1,
      events: [1, 2, 3, 4, 5].map((rank) => ({
        id: `e${rank}`,
        title: `Event ${rank}`,
        rank,
        reference: `r${rank}`,
        groups: [],
      })),
    };
    const repairConfig: Config = {
      slug: 'jesus',
      version: 1,
      names: ['A', 'B'],
      limit: null,
      seconds: 30,
      blocks: [{ mode: 'repair', count: 2, speed: true }],
    };
    const repairPlan: Plan = {
      generatorVersion: 1,
      seed: 9,
      blocks: [
        {
          mode: 'repair',
          questions: [
            { mode: 'repair', events: ['e1', 'e2', 'e3', 'e4', 'e5'], target: 'e3' },
            { mode: 'repair', events: ['e1', 'e2', 'e3', 'e4', 'e5'], target: 'e2' },
          ],
        },
      ],
    };
    const repairContext: MatchContext = {
      config: repairConfig,
      dataset: repairDataset,
      plan: repairPlan,
    };
    let state = createMatch(repairConfig, repairDataset, repairPlan, 'repair-1');
    state = playWith(state, { type: 'OPEN', ...target(state, 0) }, repairContext);
    state = playWith(state, { type: 'PICK', pick: 3, ...target(state, 1_000) }, repairContext);
    state = playWith(state, { type: 'CONFIRM', ...target(state, 1_000) }, repairContext);
    expect(state.repairStage).toBe(2);
    state = playWith(state, { type: 'OPEN', ...target(state, 1_000) }, repairContext);
    state = playWith(state, { type: 'PICK', pick: 2, ...target(state, 2_000) }, repairContext);
    expect(state.stage).toBe('confirm');
    const paused = pauseAt(state, 2_000, repairContext);
    const outcome = replayMatch({
      config: repairConfig,
      dataset: repairDataset,
      plan: repairPlan,
      matchId: 'repair-1',
      saved: createSnapshot({
        matchId: 'repair-1',
        config: repairConfig,
        effects: { sound: true, visuals: true },
        dataset: repairDataset,
        plan: repairPlan,
        state: paused,
      }).state,
    });
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.state.repairStage).toBe(2);
  });

  it('reproduces a pause in transition', () => {
    let state = createMatch(config, dataset, plan, 'match-1');
    state = play(state, { type: 'OPEN', ...target(state, 0) });
    state = play(state, { type: 'PICK', pick: 1, ...target(state, 8_000) });
    state = play(state, { type: 'CONTINUE', ...target(state) });
    state = play(state, { type: 'OPEN', ...target(state, 8_000) });
    state = play(state, { type: 'PICK', pick: 2, ...target(state, 16_000) });
    expect(state.stage).toBe('transition');
    expectReplay(pauseAt(state, 17_000));
  });

  it('applies the elapsed time since the last action', () => {
    let state = createMatch(config, dataset, plan, 'match-1');
    state = play(state, { type: 'OPEN', ...target(state, 0) });
    state = reduce(
      state,
      { type: 'TICK', at: 2_500, matchId: state.matchId, revision: state.revision },
      context,
    ).state;
    expect(state.remainingMs).toBe(27_500);
    const outcome = replay(state);
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.state.remainingMs).toBe(27_500);
  });

  it('reconstructs an undo entry from the compacted journal', () => {
    let state = playToReview();
    state = play(state, { type: 'NEXT', ...target(state) });
    state = play(state, { type: 'OPEN', ...target(state, 20_000) });
    state = play(state, { type: 'PICK', pick: 2, ...target(state, 24_000) });
    state = play(state, { type: 'UNDO', ...target(state, 24_000) });
    expect(state.stage).toBe('ask');
    expect(state.choice).toBeNull();
    expect(state.log[state.log.length - 1].kind).toBe('undo');

    const outcome = replay(state);
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.state.choice).toBeNull();
      expect(outcome.state.remainingMs).toBe(state.remainingMs);
    }
  });

  it('rejects a changed score', () => {
    const state = playToReview();
    const saved = snapshotOf(state).state;
    const outcome = replayMatch({
      config,
      dataset,
      plan,
      matchId: state.matchId,
      saved: {
        ...saved,
        teams: saved.teams.map((team, index) =>
          index === 0 ? { ...team, score: team.score + 1 } : team,
        ),
      },
    });
    expect(outcome).toEqual({ ok: false, reason: 'SCORE_MISMATCH' });
  });

  it('rejects a changed remaining time and a changed choice', () => {
    const state = playToReview();
    const saved = snapshotOf(state).state;
    expect(
      replayMatch({
        config,
        dataset,
        plan,
        matchId: state.matchId,
        saved: { ...saved, remainingMs: (saved.remainingMs ?? 0) + 500 },
      }),
    ).toEqual({ ok: false, reason: 'REMAINING_MISMATCH' });

    expect(
      replayMatch({
        config,
        dataset,
        plan,
        matchId: state.matchId,
        saved: { ...saved, choice: null },
      }),
    ).toEqual({ ok: false, reason: 'POSITION_MISMATCH' });
  });

  it('rejects a log that no longer applies to the plan', () => {
    const state = playToReview();
    const saved = snapshotOf(state).state;
    const outcome = replayMatch({
      config,
      dataset,
      plan,
      matchId: state.matchId,
      saved: {
        ...saved,
        log: saved.log.map((entry, index) =>
          index === 1 ? { ...entry, questionIndex: 1 } : entry,
        ),
      },
    });
    expect(outcome.ok).toBe(false);
  });
});
