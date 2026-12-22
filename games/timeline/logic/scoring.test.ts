import { describe, expect, it } from 'vitest';

import {
  BONUS_THRESHOLDS,
  COMPARE_SERIES_POINTS,
  COMPARE_SERIES_TOTAL,
  compareBasePoints,
  insertBasePoints,
  lineBasePoints,
  repairSpeedBonus,
  repairStageOnePoints,
  repairStageTwoPoints,
  restoreBasePoints,
  speedBonus,
} from './scoring';

describe('compareBasePoints', () => {
  it('follows the series table 5/10/15/20/30', () => {
    expect(COMPARE_SERIES_POINTS.map((_, index) => compareBasePoints(index))).toEqual([
      5, 10, 15, 20, 30,
    ]);
    expect(COMPARE_SERIES_TOTAL).toBe(80);
  });

  it('clamps out-of-range series indexes', () => {
    expect(compareBasePoints(-1)).toBe(5);
    expect(compareBasePoints(99)).toBe(30);
  });
});

describe('mode bases', () => {
  it('line pays 5 × (line length before the answer − 1)', () => {
    expect(lineBasePoints(1)).toBe(0);
    expect(lineBasePoints(2)).toBe(5);
    expect(lineBasePoints(3)).toBe(10);
    expect(lineBasePoints(4)).toBe(15);
    expect(lineBasePoints(5)).toBe(20);
  });

  it('restore pays only the full correct order', () => {
    expect(restoreBasePoints(true)).toBe(30);
    expect(restoreBasePoints(false)).toBe(0);
  });

  it('insert pays 10 for the right place', () => {
    expect(insertBasePoints(true)).toBe(10);
    expect(insertBasePoints(false)).toBe(0);
  });

  it('repair pays 10 per stage and never a bonus for stage one', () => {
    expect(repairStageOnePoints(true)).toBe(10);
    expect(repairStageOnePoints(false)).toBe(0);
    expect(repairStageTwoPoints(true)).toBe(10);
    expect(repairStageTwoPoints(false)).toBe(0);
  });
});

describe('speedBonus', () => {
  const base = { speed: true, hasTimer: true, correct: true };

  it('uses inclusive thresholds before rounding', () => {
    expect(speedBonus({ ...base, elapsedMs: 0 })).toBe(3);
    expect(speedBonus({ ...base, elapsedMs: 9_999 })).toBe(3);
    expect(speedBonus({ ...base, elapsedMs: 10_000 })).toBe(3);
    expect(speedBonus({ ...base, elapsedMs: 10_001 })).toBe(2);
    expect(speedBonus({ ...base, elapsedMs: 18_000 })).toBe(2);
    expect(speedBonus({ ...base, elapsedMs: 18_001 })).toBe(1);
    expect(speedBonus({ ...base, elapsedMs: 26_000 })).toBe(1);
    expect(speedBonus({ ...base, elapsedMs: 26_001 })).toBe(0);
    expect(BONUS_THRESHOLDS.map((entry) => entry.points)).toEqual([3, 2, 1]);
  });

  it('gives nothing without speed, timer or a correct answer', () => {
    expect(speedBonus({ ...base, elapsedMs: 1_000, speed: false })).toBe(0);
    expect(speedBonus({ ...base, elapsedMs: 1_000, hasTimer: false })).toBe(0);
    expect(speedBonus({ ...base, elapsedMs: 1_000, correct: false })).toBe(0);
  });
});

describe('repairSpeedBonus', () => {
  const base = { speed: true, hasTimer: true, secondStageCorrect: true };

  it('sums both stages: 9 s + 8 s → +2', () => {
    expect(
      repairSpeedBonus({ ...base, firstStageMs: 9_000, secondStageMs: 8_000 }),
    ).toBe(2);
  });

  it('never pays for a failed second stage', () => {
    expect(
      repairSpeedBonus({
        ...base,
        firstStageMs: 1_000,
        secondStageMs: 1_000,
        secondStageCorrect: false,
      }),
    ).toBe(0);
  });
});
