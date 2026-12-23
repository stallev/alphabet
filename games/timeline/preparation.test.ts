import { describe, expect, it, vi } from 'vitest';

import {
  IDLE_ATTEMPT_GATE,
  beginAttempt,
  invalidateAttempt,
  isCurrentAttempt,
  preparationTimedOut,
  settleAttempt,
} from './usePreparation';

// Серверное чтение в юнит-тесте не нужно: проверяется только контроллер попыток.
vi.mock('@/games/timeline/server/actions/get-dataset', () => ({
  getDataset: vi.fn(),
}));

describe('preparation attempt gate', () => {
  it('accepts the first click and ignores a second one', () => {
    const first = beginAttempt(IDLE_ATTEMPT_GATE);
    expect(first).not.toBeNull();
    if (first === null) return;
    expect(beginAttempt(first.state)).toBeNull();
  });

  it('ignores a late response after the selected version changes', () => {
    const first = beginAttempt(IDLE_ATTEMPT_GATE);
    expect(first).not.toBeNull();
    if (first === null) return;

    const invalidated = invalidateAttempt(first.state);
    expect(isCurrentAttempt(invalidated, first.attemptId)).toBe(false);
    expect(settleAttempt(invalidated, first.attemptId).settled).toBe(false);
  });

  it('settles only the current attempt and frees the lock once', () => {
    const first = beginAttempt(IDLE_ATTEMPT_GATE);
    expect(first).not.toBeNull();
    if (first === null) return;

    const settled = settleAttempt(first.state, first.attemptId);
    expect(settled.settled).toBe(true);
    expect(settled.state.inFlight).toBeNull();
    expect(settleAttempt(settled.state, first.attemptId).settled).toBe(false);
    expect(beginAttempt(settled.state)).not.toBeNull();
  });

  it('times out at fifteen seconds of fake time', () => {
    const startedAt = 1_000;
    expect(preparationTimedOut(startedAt, startedAt + 14_999)).toBe(false);
    expect(preparationTimedOut(startedAt, startedAt + 15_000)).toBe(true);
  });
});
