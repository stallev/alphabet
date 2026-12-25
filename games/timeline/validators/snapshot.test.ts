import { describe, expect, it } from 'vitest';

import { createMatch, reduce } from '../logic/match';
import type { Config, Dataset, Plan, State } from '../logic/types';
import {
  MAX_SNAPSHOT_BYTES,
  createSnapshot,
  parseSnapshot,
  serializeSnapshot,
  toSnapshotState,
} from './snapshot';

const dataset: Dataset = {
  slug: 'jesus',
  version: 1,
  events: [
    { id: 'e1', title: 'One', rank: 1, reference: 'r1', groups: [] },
    { id: 'e2', title: 'Two', rank: 2, reference: 'r2', groups: [] },
  ],
};

const config: Config = {
  slug: 'jesus',
  version: 1,
  names: ['A', 'B'],
  limit: null,
  seconds: 30,
  blocks: [{ mode: 'compare', count: 1, speed: true }],
};

const plan: Plan = {
  generatorVersion: 1,
  seed: 0,
  blocks: [
    {
      mode: 'compare',
      questions: [{ mode: 'compare', left: 'e1', right: 'e2' }],
    },
  ],
};

function openState(): State {
  const initial = createMatch(config, dataset, plan, 'match-1');
  return reduce(
    initial,
    { type: 'OPEN', at: 0, matchId: 'match-1', revision: 0 },
    { config, dataset, plan },
  ).state;
}

function collectFunctions(value: unknown, path = 'root'): string[] {
  if (typeof value === 'function') return [path];
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => collectFunctions(item, `${path}[${index}]`));
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) =>
      collectFunctions(item, `${path}.${key}`),
    );
  }
  return [];
}

describe('snapshot', () => {
  it('is plain serializable data without runtime clock marks', () => {
    const snapshot = createSnapshot({
      matchId: 'match-1',
      config,
      effects: { sound: true, visuals: false },
      dataset,
      plan,
      state: openState(),
    });
    expect(collectFunctions(snapshot)).toEqual([]);
    expect(snapshot.state).not.toHaveProperty('clockStartedAt');
    expect(snapshot.state).not.toHaveProperty('transitionStartedAt');
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);

    const parsed = parseSnapshot(serializeSnapshot(snapshot));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.snapshot).toEqual(snapshot);
      expect(parsed.snapshot.state.stage).toBe('ask');
    }
  });

  it('records the active time after the last journal entry', () => {
    const context = { config, dataset, plan };
    const ticked = reduce(
      openState(),
      { type: 'TICK', at: 2_500, matchId: 'match-1', revision: 1 },
      context,
    ).state;
    const snapshot = createSnapshot({
      matchId: 'match-1',
      config,
      effects: { sound: true, visuals: true },
      dataset,
      plan,
      state: ticked,
    });
    expect(snapshot.state.elapsedSinceActionMs).toBe(2_500);
  });

  it('refuses to project a finished match', () => {
    expect(() => toSnapshotState({ ...openState(), stage: 'finished' })).toThrow();
  });

  it('rejects oversized payloads before parsing', () => {
    const result = parseSnapshot('x'.repeat(MAX_SNAPSHOT_BYTES + 1));
    expect(result).toEqual({ ok: false, reason: 'too-large' });
  });

  it('rejects broken JSON and unknown schema versions', () => {
    expect(parseSnapshot('{')).toEqual({ ok: false, reason: 'invalid-json' });
    const wrongVersion = parseSnapshot(JSON.stringify({ schema: 2 }));
    expect(wrongVersion.ok).toBe(false);
    if (!wrongVersion.ok) expect(wrongVersion.reason).toBe('invalid-schema');
  });

  it('rejects invalid stages and mismatched links', () => {
    const snapshot = createSnapshot({
      matchId: 'match-1',
      config,
      effects: { sound: true, visuals: true },
      dataset,
      plan,
      state: openState(),
    });
    const raw = JSON.parse(serializeSnapshot(snapshot)) as {
      state: { stage: string };
      dataset: { slug: string };
    };

    raw.state.stage = 'finished';
    expect(parseSnapshot(JSON.stringify(raw)).ok).toBe(false);

    raw.state.stage = 'paused';
    expect(parseSnapshot(JSON.stringify(raw)).ok).toBe(false);

    raw.state.stage = 'ask';
    raw.dataset.slug = 'acts';
    expect(parseSnapshot(JSON.stringify(raw)).ok).toBe(false);
  });

  it('round-trips a snapshot with five teams', () => {
    const fiveTeamConfig: Config = { ...config, names: ['A', 'B', 'C', 'D', 'E'] };
    const initial = createMatch(fiveTeamConfig, dataset, plan, 'match-5');
    const state = reduce(
      initial,
      { type: 'OPEN', at: 0, matchId: 'match-5', revision: 0 },
      { config: fiveTeamConfig, dataset, plan },
    ).state;

    const snapshot = createSnapshot({
      matchId: 'match-5',
      config: fiveTeamConfig,
      effects: { sound: true, visuals: true },
      dataset,
      plan,
      state,
    });

    const parsed = parseSnapshot(serializeSnapshot(snapshot));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.snapshot.config.names).toHaveLength(5);
      expect(parsed.snapshot.state.teams).toHaveLength(5);
    }
  });
});
