import { describe, expect, it } from 'vitest';

import {
  INITIAL_CLOCK_CONTROLLER,
  reduceClock,
  type ClockControllerState,
} from './useClock';

const frame = (
  state: ClockControllerState,
  at: number,
  overrides: Partial<Extract<Parameters<typeof reduceClock>[1], { type: 'FRAME' }>> = {},
) =>
  reduceClock(state, {
    type: 'FRAME',
    at,
    stage: 'ready',
    questionReady: true,
    paused: false,
    questionKey: '0:0:1',
    ...overrides,
  });

describe('clock controller on fake time', () => {
  it('opens the question on the frame after it was shown', () => {
    const shown = frame(INITIAL_CLOCK_CONTROLLER, 0);
    expect(shown.command).toBeNull();
    expect(shown.state.shownAt).toBe(0);

    const opened = frame(shown.state, 16);
    expect(opened.command).toBe('OPEN');
    expect(opened.state.opened).toBe(true);

    const next = frame(opened.state, 32, { stage: 'ask' });
    expect(next.command).toBe('TICK');
  });

  it('stops on hidden and does not resume by itself', () => {
    const hidden = reduceClock(INITIAL_CLOCK_CONTROLLER, { type: 'HIDDEN', paused: false });
    expect(hidden.command).toBe('PAUSE');
    expect(hidden.state.visible).toBe(false);

    const whileHidden = frame(hidden.state, 500, { stage: 'ask', paused: true });
    expect(whileHidden.command).toBeNull();

    const visible = reduceClock(hidden.state, { type: 'VISIBLE' });
    expect(visible.command).toBeNull();
    expect(frame(visible.state, 600, { stage: 'ask' }).command).toBe('TICK');
  });

  it('does not pause twice when the match is already paused', () => {
    const hidden = reduceClock(INITIAL_CLOCK_CONTROLLER, { type: 'HIDDEN', paused: true });
    expect(hidden.command).toBeNull();
  });

  it('opens only after the question is ready and visible', () => {
    const notReady = frame(INITIAL_CLOCK_CONTROLLER, 0, { questionReady: false });
    expect(notReady.state.shownAt).toBeNull();

    const hidden = reduceClock(notReady.state, { type: 'HIDDEN', paused: false });
    const stillHidden = frame(hidden.state, 16);
    expect(stillHidden.command).toBeNull();

    const visible = reduceClock(hidden.state, { type: 'VISIBLE' });
    const shown = frame(visible.state, 32);
    expect(shown.state.shownAt).toBe(32);
    expect(frame(shown.state, 48).command).toBe('OPEN');
  });

  it('waits for a new question before opening again', () => {
    const opened = frame(frame(INITIAL_CLOCK_CONTROLLER, 0).state, 16).state;
    const nextQuestion = frame(opened, 32, { questionKey: '0:1:1' });
    expect(nextQuestion.state.shownAt).toBe(32);
    expect(nextQuestion.state.opened).toBe(false);
    expect(frame(nextQuestion.state, 48, { questionKey: '0:1:1' }).command).toBe('OPEN');
  });
});
