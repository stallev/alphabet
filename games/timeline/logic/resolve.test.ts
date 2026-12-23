import { describe, expect, it } from 'vitest';

import { resolvePick } from './resolve';
import type { PickInput, Question } from './types';

const base: PickInput = {
  pick: 1,
  stage: 'ask',
  repairStage: 1,
  choice: null,
  carryEventId: null,
};

describe('resolve · pick to choice', () => {
  it('maps compare picks to the displayed pair, including carry', () => {
    const question: Question = { mode: 'compare', left: 'a', right: 'b' };
    expect(resolvePick(question, { ...base, pick: 1 })).toEqual({
      ok: true,
      choice: { mode: 'compare', eventId: 'a' },
      needsConfirm: false,
    });
    expect(resolvePick(question, { ...base, pick: 2 })).toEqual({
      ok: true,
      choice: { mode: 'compare', eventId: 'b' },
      needsConfirm: false,
    });
    expect(resolvePick(question, { ...base, pick: 1, carryEventId: 'c' })).toEqual({
      ok: true,
      choice: { mode: 'compare', eventId: 'c' },
      needsConfirm: false,
    });
    expect(resolvePick(question, { ...base, pick: 0 }).ok).toBe(false);
    expect(resolvePick(question, { ...base, pick: 3 }).ok).toBe(false);
    expect(resolvePick(question, { ...base, stage: 'confirm' }).ok).toBe(false);
  });

  it('maps line and insert positions within the visible line', () => {
    expect(
      resolvePick({ mode: 'line', line: ['a', 'b'], card: 'c' }, { ...base, pick: 3 }),
    ).toEqual({
      ok: true,
      choice: { mode: 'line', position: 3 },
      needsConfirm: true,
    });
    expect(
      resolvePick({ mode: 'line', line: ['a', 'b'], card: 'c' }, { ...base, pick: 4 }).ok,
    ).toBe(false);
    expect(
      resolvePick({ mode: 'insert', line: ['a', 'b', 'c', 'd'], card: 'e' }, { ...base, pick: 5 }),
    ).toEqual({
      ok: true,
      choice: { mode: 'insert', position: 5 },
      needsConfirm: true,
    });
  });

  it('collects restore picks once and asks for confirmation only on the fourth', () => {
    const question: Question = { mode: 'restore', events: ['c', 'a', 'd', 'b'] };
    const first = resolvePick(question, { ...base, pick: 1 });
    expect(first).toEqual({
      ok: true,
      choice: { mode: 'restore', eventIds: ['c'] },
      needsConfirm: false,
    });
    if (!first.ok) return;
    const second = resolvePick(question, {
      ...base,
      pick: 2,
      choice: first.choice,
    });
    expect(second.ok && second.choice.mode === 'restore' && second.choice.eventIds).toEqual([
      'c',
      'a',
    ]);
    expect(
      resolvePick(question, { ...base, pick: 1, choice: first.choice }).ok,
    ).toBe(false);
    const third = resolvePick(question, {
      ...base,
      pick: 3,
      choice: { mode: 'restore', eventIds: ['c', 'a'] },
    });
    expect(third.ok && third.needsConfirm).toBe(false);
    expect(
      resolvePick(question, {
        ...base,
        pick: 4,
        choice: { mode: 'restore', eventIds: ['c', 'a', 'd'] },
      }),
    ).toEqual({
      ok: true,
      choice: { mode: 'restore', eventIds: ['c', 'a', 'd', 'b'] },
      needsConfirm: true,
    });
  });

  it('maps both repair stages', () => {
    const question: Question = {
      mode: 'repair',
      events: ['a', 'b', 'c', 'd', 'e'],
      target: 'c',
    };
    expect(resolvePick(question, { ...base, pick: 3 })).toEqual({
      ok: true,
      choice: { mode: 'repair', stage: 1, eventId: 'c' },
      needsConfirm: true,
    });
    expect(resolvePick(question, { ...base, pick: 6 }).ok).toBe(false);
    expect(
      resolvePick(question, { ...base, pick: 5, repairStage: 2 }),
    ).toEqual({
      ok: true,
      choice: { mode: 'repair', stage: 2, position: 5 },
      needsConfirm: true,
    });
    expect(resolvePick(question, { ...base, pick: 6, repairStage: 2 }).ok).toBe(false);
  });
});
