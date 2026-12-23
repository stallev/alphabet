import { describe, expect, it } from 'vitest';

import {
  QuestionHistory,
  addPenalties,
  allowedIds,
  groupConflicts,
  indexDataset,
  pairKey,
  pickAllowed,
  rankOrderPosition,
  reserveIds,
  selectMin,
  sharesGroup,
  type Candidate,
} from './candidates';
import { createSeededRandom } from './random';
import type { Dataset } from './types';

const dataset: Dataset = {
  slug: 'jesus',
  version: 1,
  events: [
    { id: 'e1', title: 'One', rank: 1, reference: 'r1', groups: [] },
    { id: 'e2', title: 'Two', rank: 2, reference: 'r2', groups: ['G1'] },
    { id: 'e3', title: 'Three', rank: 3, reference: 'r3', groups: ['G1'] },
    { id: 'e4', title: 'Four', rank: 4, reference: 'r4', groups: ['G2'] },
    { id: 'e5', title: 'Five', rank: 5, reference: 'r5', groups: [] },
  ],
};
const index = indexDataset(dataset);

function candidate(
  ids: string[],
  shows: string[][] = [ids],
  newIds: string[] = ids,
): Candidate<unknown> {
  return {
    value: null,
    ids,
    shows: shows.map((show) => ({ ids: show })),
    newIds,
  };
}

describe('candidates · groups and allowed lists', () => {
  it('sorts by rank and mirrors group intersections without transitive closure', () => {
    expect(index.events.map((event) => event.id)).toEqual(['e1', 'e2', 'e3', 'e4', 'e5']);
    expect(sharesGroup(index, 'e2', 'e3')).toBe(true);
    expect(sharesGroup(index, 'e2', 'e4')).toBe(false);
    expect(sharesGroup(index, 'e1', 'e2')).toBe(false);
    expect([...groupConflicts(index, ['e2'])].sort()).toEqual(['e2', 'e3']);
  });

  it('keeps the banned ids and the group neighbours out of the allowed list', () => {
    expect(allowedIds(index, new Set(['e1']), ['e2'])).toEqual(['e4', 'e5']);
    expect(allowedIds(index, new Set(), [])).toEqual(['e1', 'e2', 'e3', 'e4', 'e5']);
  });

  it('orders the reserve by rank and honours the bans', () => {
    expect(reserveIds(index, new Set(), [])).toEqual(['e1', 'e5']);
    expect(reserveIds(index, new Set(['e1']), [])).toEqual(['e5']);
    expect(reserveIds(index, new Set(), ['e2'])).toEqual(['e1', 'e5']);
    expect(reserveIds(index, new Set(['e1', 'e5']), [])).toEqual([]);
  });

  it('prefers the least used id and falls back to a uniform draw', () => {
    const history = new QuestionHistory();
    history.record(candidate(['e1']));
    const allowed = ['e1', 'e2', 'e5'];
    expect(pickAllowed(allowed, history, createSeededRandom(1), false)).not.toBe('e1');
    expect(pickAllowed(allowed, history, createSeededRandom(1), true)).toBe(
      pickAllowed(allowed, history, createSeededRandom(1), true),
    );
    expect(pickAllowed([], history, createSeededRandom(1), false)).toBeNull();
  });
});

describe('candidates · penalty and history', () => {
  it('counts repeated sets, pairs, overlapping new ids, frequency and answer positions', () => {
    const history = new QuestionHistory();
    history.record({
      ids: ['e1', 'e2'],
      shows: [
        {
          ids: ['e1', 'e2'],
          positions: [{ key: 'compare:2', value: 1 }],
        },
      ],
    });

    const repeated = history.penalty(candidate(['e2', 'e1'], [['e2', 'e1']], ['e2', 'e1']));
    expect(repeated).toEqual([1, 1, 2, 2, 0]);

    const withPosition: Candidate<unknown> = {
      value: null,
      ids: ['e3'],
      shows: [{ ids: ['e3'], positions: [{ key: 'compare:2', value: 1 }] }],
      newIds: ['e3'],
    };
    expect(history.penalty(withPosition)[4]).toBe(1);

    const fresh = history.penalty(candidate(['e3', 'e4'], [['e3', 'e4']], ['e3', 'e4']));
    expect(fresh).toEqual([0, 0, 0, 0, 0]);
  });

  it('keeps at most five sets and three shows, and clones are independent', () => {
    const history = new QuestionHistory();
    for (let step = 0; step < 6; step += 1) {
      history.record(candidate([`q${step}`, `q${step}-b`]));
    }
    expect(history.penalty(candidate(['q0', 'q0-b']))[0]).toBe(0);
    expect(history.penalty(candidate(['q5', 'q5-b']))[0]).toBe(1);

    const clone = history.clone();
    clone.record(candidate(['q5', 'q5-b']));
    expect(history.penalty(candidate(['q5', 'q5-b']))).not.toEqual(
      clone.penalty(candidate(['q5', 'q5-b'])),
    );
  });

  it('selects the lexicographic minimum and sums penalties', () => {
    expect(selectMin([2, 1, 2], (value) => [value])).toBe(1);
    expect(selectMin([1, 1], (value, position) => [value, position])).toBe(1);
    expect(addPenalties([1, 2, 3], [4, 0, 1])).toEqual([5, 2, 4]);
    expect(pairKey('b', 'a')).toBe(pairKey('a', 'b'));
    expect(rankOrderPosition(index, 'e3', 'e1')).toBe(2);
  });
});
