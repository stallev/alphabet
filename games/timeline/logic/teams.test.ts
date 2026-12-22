import { describe, expect, it } from 'vitest';

import {
  activeTeamIndices,
  isTeamActive,
  leadingTeamIndices,
  nextActiveTeamIndex,
  resolveWinners,
} from './teams';

describe('teams', () => {
  it('keeps everyone active without a limit', () => {
    const teams = [
      { score: 10, errors: 4 },
      { score: 0, errors: 99 },
    ];
    expect(activeTeamIndices(teams, null)).toEqual([0, 1]);
    expect(isTeamActive(teams[1], null)).toBe(true);
  });

  it('skips eliminated teams around the circle A→C→A', () => {
    const teams = [
      { score: 0, errors: 0 },
      { score: 0, errors: 1 },
      { score: 0, errors: 0 },
    ];
    expect(nextActiveTeamIndex(teams, 1, 0)).toBe(2);
    expect(nextActiveTeamIndex(teams, 1, 2)).toBe(0);
  });

  it('declares the only active team the winner regardless of score', () => {
    const teams = [
      { score: 40, errors: 1 },
      { score: 0, errors: 0 },
    ];
    expect(resolveWinners(teams, 1, false)).toEqual([1]);
    expect(resolveWinners(teams, 1, false)).not.toContain(0);
  });

  it('excludes an eliminated leader from the final ranking', () => {
    const teams = [
      { score: 100, errors: 5 },
      { score: 10, errors: 0 },
      { score: 10, errors: 0 },
    ];
    expect(resolveWinners(teams, 5, true)).toEqual([1, 2]);
  });

  it('returns every leader on a tie after the program', () => {
    const teams = [
      { score: 10, errors: 0 },
      { score: 10, errors: 0 },
      { score: 5, errors: 0 },
    ];
    expect(leadingTeamIndices(teams, 5)).toEqual([0, 1]);
    expect(resolveWinners(teams, 5, true)).toEqual([0, 1]);
    expect(resolveWinners(teams, 5, false)).toBeNull();
  });
});
