import { describe, expect, it } from 'vitest';

import {
  IDLE_CLOCK,
  displaySeconds,
  elapsedOnClock,
  freezeClock,
  isClockExpired,
  resumeClock,
  startClock,
  tickClock,
} from './clock';

describe('clock', () => {
  it('is idle without a limit', () => {
    expect(startClock(null, 1_000)).toBe(IDLE_CLOCK);
    expect(isClockExpired(IDLE_CLOCK)).toBe(false);
  });

  it('counts by the difference of marks, not ticks', () => {
    const clock = tickClock(startClock(30_000, 1_000), 6_000);
    expect(clock.remainingMs).toBe(25_000);
    expect(clock.startedAt).toBe(6_000);
  });

  it('freezes on a full choice and ignores later marks', () => {
    const frozen = freezeClock(startClock(30_000, 0), 5_000);
    expect(frozen.remainingMs).toBe(25_000);
    expect(frozen.startedAt).toBeNull();
    expect(tickClock(frozen, 60_000)).toBe(frozen);
  });

  it('resumes from the remainder after a cancel', () => {
    const frozen = freezeClock(startClock(30_000, 0), 5_000);
    const resumed = resumeClock(frozen, 60_000);
    expect(tickClock(resumed, 61_000).remainingMs).toBe(24_000);
  });

  it('treats equality with the limit as expiry', () => {
    const before = tickClock(startClock(10_000, 0), 9_999);
    expect(isClockExpired(before)).toBe(false);
    const atLimit = tickClock(before, 10_000);
    expect(atLimit.remainingMs).toBe(0);
    expect(isClockExpired(atLimit)).toBe(true);
  });

  it('stops the inter-block countdown while paused', () => {
    let transition = tickClock(startClock(5_000, 0), 2_000);
    expect(transition.remainingMs).toBe(3_000);
    const paused = freezeClock(transition, 2_000);
    expect(tickClock(paused, 22_000).remainingMs).toBe(3_000);
    transition = tickClock(resumeClock(paused, 22_000), 23_000);
    expect(transition.remainingMs).toBe(2_000);
  });

  it('accumulates two repair stages', () => {
    const first = elapsedOnClock(10_000, tickClock(startClock(10_000, 0), 9_000));
    const second = elapsedOnClock(10_000, tickClock(startClock(10_000, 20_000), 28_000));
    expect(first).toBe(9_000);
    expect(second).toBe(8_000);
    expect(first + second).toBe(17_000);
  });

  it('rounds displayed seconds up', () => {
    expect(displaySeconds(null)).toBeNull();
    expect(displaySeconds(0)).toBe(0);
    expect(displaySeconds(1)).toBe(1);
    expect(displaySeconds(999)).toBe(1);
    expect(displaySeconds(1_000)).toBe(1);
    expect(displaySeconds(1_001)).toBe(2);
  });
});
