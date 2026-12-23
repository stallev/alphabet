import { describe, expect, it } from 'vitest';

import type { Action, Config, Dataset, Plan } from './logic/types';
import { createTimelineStore } from './store';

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
  seconds: null,
  blocks: [{ mode: 'compare', count: 2, speed: false }],
};

const plan: Plan = {
  generatorVersion: 1,
  seed: 0,
  blocks: [
    {
      mode: 'compare',
      questions: [
        { mode: 'compare', left: 'e1', right: 'e2' },
        { mode: 'compare', left: 'e2', right: 'e1' },
      ],
    },
  ],
};

describe('createTimelineStore', () => {
  it('keeps two instances independent', () => {
    const first = createTimelineStore();
    const second = createTimelineStore();
    first.getState().startMatch({ config, dataset, plan, matchId: 'first' });
    expect(first.getState().match?.matchId).toBe('first');
    expect(second.getState().match).toBeNull();

    const openFirst: Action = {
      type: 'OPEN',
      at: 0,
      matchId: 'first',
      revision: 0,
    };
    expect(first.getState().dispatch(openFirst).accepted).toBe(true);
    expect(first.getState().match?.stage).toBe('ask');
    expect(second.getState().match).toBeNull();
  });

  it('applies reduce results and keeps preferences separate', () => {
    const first = createTimelineStore();
    const second = createTimelineStore();
    first.getState().startMatch({ config, dataset, plan, matchId: 'first' });
    first.getState().dispatch({ type: 'OPEN', at: 0, matchId: 'first', revision: 0 });
    first.getState().dispatch({ type: 'PICK', pick: 1, at: 0, matchId: 'first', revision: 1 });

    expect(first.getState().match?.teams[0].score).toBe(5);
    expect(first.getState().match?.stage).toBe('decision');

    first.getState().setEffects({ sound: false });
    expect(first.getState().effects.sound).toBe(false);
    expect(second.getState().effects.sound).toBe(true);

    first.getState().reset();
    expect(first.getState().match).toBeNull();
    expect(first.getState().config).toBeNull();
  });

  it('ignores a repeated or stale action without crediting twice', () => {
    const store = createTimelineStore();
    store.getState().startMatch({ config, dataset, plan, matchId: 'first' });

    const open: Action = { type: 'OPEN', at: 0, matchId: 'first', revision: 0 };
    expect(store.getState().dispatch(open).accepted).toBe(true);
    expect(store.getState().dispatch(open).accepted).toBe(false);
    expect(store.getState().match?.stage).toBe('ask');

    const pick: Action = {
      type: 'PICK',
      pick: 1,
      at: 0,
      matchId: 'first',
      revision: store.getState().match?.revision ?? -1,
    };
    expect(store.getState().dispatch(pick).accepted).toBe(true);
    const score = store.getState().match?.teams[0].score;
    expect(score).toBe(5);

    expect(store.getState().dispatch(pick).accepted).toBe(false);
    expect(store.getState().match?.teams[0].score).toBe(score);
    expect(store.getState().match?.history).toHaveLength(1);
  });
});
