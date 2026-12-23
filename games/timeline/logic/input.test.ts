import { describe, expect, it } from 'vitest';

import {
  confirmReady,
  mapInput,
  type InputContext,
  type KeyDescriptor,
} from './input';
import type { Plan, State } from './types';

const key = (overrides: Partial<KeyDescriptor> = {}): KeyDescriptor => ({
  key: '1',
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  repeat: false,
  target: 'other',
  ...overrides,
});

const context = (overrides: Partial<InputContext> = {}): InputContext => ({
  stage: 'ask',
  mode: 'compare',
  choiceReady: false,
  dialogOpen: false,
  paused: false,
  ...overrides,
});

describe('mapInput', () => {
  it('ignores modifiers, held keys, text fields and open dialogs', () => {
    expect(mapInput(key({ ctrlKey: true }), context())).toBeNull();
    expect(mapInput(key({ metaKey: true }), context())).toBeNull();
    expect(mapInput(key({ altKey: true }), context())).toBeNull();
    expect(mapInput(key({ repeat: true }), context())).toBeNull();
    expect(mapInput(key({ target: 'text' }), context())).toBeNull();
    expect(mapInput(key(), context({ dialogOpen: true }))).toBeNull();
  });

  it('resolves compare with digits and arrows in both directions', () => {
    expect(mapInput(key({ key: '1' }), context())).toEqual({ type: 'pick', pick: 1 });
    expect(mapInput(key({ key: 'ArrowLeft' }), context())).toEqual({ type: 'pick', pick: 1 });
    expect(mapInput(key({ key: '2' }), context())).toEqual({ type: 'pick', pick: 2 });
    expect(mapInput(key({ key: 'ArrowRight' }), context())).toEqual({ type: 'pick', pick: 2 });
  });

  it('opens the series decision with 1 pass and 2 continue', () => {
    expect(mapInput(key({ key: '1' }), context({ stage: 'decision' }))).toEqual({ type: 'pass' });
    expect(mapInput(key({ key: '2' }), context({ stage: 'decision' }))).toEqual({
      type: 'continue',
    });
    expect(mapInput(key({ key: 'Enter' }), context({ stage: 'decision' }))).toBeNull();
  });

  it('confirms only a complete choice and never on compare', () => {
    expect(mapInput(key({ key: 'Enter' }), context({ mode: 'restore' }))).toBeNull();
    expect(
      mapInput(key({ key: 'Enter' }), context({ mode: 'restore', choiceReady: true })),
    ).toEqual({ type: 'confirm' });
    expect(
      mapInput(key({ key: 'Enter' }), context({ mode: 'compare', choiceReady: true })),
    ).toBeNull();
  });

  it('does not double the native activation of a focused button', () => {
    expect(mapInput(key({ key: 'Enter', target: 'button' }), context({ mode: 'restore' }))).toBeNull();
    expect(mapInput(key({ key: ' ', target: 'button' }), context())).toBeNull();
  });

  it('undoes and clears in question stages', () => {
    expect(mapInput(key({ key: 'Backspace' }), context({ mode: 'line' }))).toEqual({
      type: 'undo',
    });
    expect(mapInput(key({ key: 'Escape' }), context({ mode: 'line' }))).toEqual({
      type: 'clear',
    });
    expect(mapInput(key({ key: 'Backspace' }), context({ stage: 'ready' }))).toBeNull();
  });

  it('toggles pause on space and blocks input while paused', () => {
    expect(mapInput(key({ key: ' ' }), context())).toEqual({ type: 'pause' });
    expect(mapInput(key({ key: ' ' }), context({ paused: true }))).toEqual({ type: 'resume' });
    expect(mapInput(key({ key: '1' }), context({ paused: true }))).toBeNull();
  });

  it('advances review and transition with Enter or the right arrow', () => {
    expect(mapInput(key({ key: 'Enter' }), context({ stage: 'review' }))).toEqual({
      type: 'next',
    });
    expect(mapInput(key({ key: 'ArrowRight' }), context({ stage: 'transition' }))).toEqual({
      type: 'next',
    });
    expect(mapInput(key({ key: 'Enter' }), context({ stage: 'finished' }))).toBeNull();
  });
});

describe('confirmReady', () => {
  const base = (overrides: Partial<State>): State =>
    ({
      blockIndex: 0,
      questionIndex: 0,
      repairStage: 1,
      choice: null,
      ...overrides,
    }) as State;

  const plan = (mode: 'restore' | 'line' | 'repair' | 'compare'): Plan =>
    ({
      generatorVersion: 1,
      seed: 0,
      blocks: [
        {
          mode,
          questions: [
            mode === 'restore'
              ? { mode, events: ['a', 'b', 'c', 'd'] }
              : mode === 'line'
                ? { mode, line: ['a', 'b'], card: 'c' }
                : mode === 'repair'
                  ? { mode, events: ['a', 'b', 'c', 'd', 'e'], target: 'a' }
                  : { mode, left: 'a', right: 'b' },
          ],
        },
      ],
    }) as Plan;

  it('requires the full restore chain', () => {
    const restorePlan = plan('restore');
    expect(
      confirmReady(
        base({ choice: { mode: 'restore', eventIds: ['a', 'b', 'c'] } }),
        restorePlan,
      ),
    ).toBe(false);
    expect(
      confirmReady(
        base({ choice: { mode: 'restore', eventIds: ['a', 'b', 'c', 'd'] } }),
        restorePlan,
      ),
    ).toBe(true);
  });

  it('accepts one position for line and the matching repair stage', () => {
    expect(
      confirmReady(base({ choice: { mode: 'line', position: 2 } }), plan('line')),
    ).toBe(true);
    expect(
      confirmReady(
        base({ choice: { mode: 'repair', stage: 1, eventId: 'a' }, repairStage: 1 }),
        plan('repair'),
      ),
    ).toBe(true);
    expect(
      confirmReady(
        base({ choice: { mode: 'repair', stage: 1, eventId: 'a' }, repairStage: 2 }),
        plan('repair'),
      ),
    ).toBe(false);
  });

  it('never confirms compare', () => {
    expect(
      confirmReady(base({ choice: { mode: 'compare', eventId: 'a' } }), plan('compare')),
    ).toBe(false);
  });
});
