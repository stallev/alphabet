'use client';

import { useEffect } from 'react';

import type { Stage } from '@/games/timeline/logic/types';

import type { TimelineStore } from './store';

/**
 * Часы игрового экрана, §1.2–§1.4 клиента и движка. OPEN отправляется только
 * на кадре после показа готового вопроса; hidden ставит на паузу без
 * автоматического возобновления. Чистый редьюсер проверяется на фиктивном времени.
 */

export const TICK_INTERVAL_MS = 250;

export interface ClockControllerState {
  visible: boolean;
  shownAt: number | null;
  opened: boolean;
  questionKey: string | null;
}

export const INITIAL_CLOCK_CONTROLLER: ClockControllerState = {
  visible: true,
  shownAt: null,
  opened: false,
  questionKey: null,
};

export type ClockEvent =
  | {
      type: 'FRAME';
      at: number;
      stage: Stage;
      questionReady: boolean;
      paused: boolean;
      questionKey: string;
    }
  | { type: 'HIDDEN'; paused: boolean }
  | { type: 'VISIBLE' };

export type ClockCommand = 'OPEN' | 'TICK' | 'PAUSE' | null;

export function reduceClock(
  state: ClockControllerState,
  event: ClockEvent,
): { state: ClockControllerState; command: ClockCommand } {
  if (event.type === 'HIDDEN') {
    return {
      state: { ...state, visible: false },
      command: event.paused ? null : 'PAUSE',
    };
  }
  if (event.type === 'VISIBLE') {
    // §1.4 клиента: после скрытия вкладки возобновляет только явное действие.
    return { state: { ...state, visible: true }, command: null };
  }

  let next = state;
  if (state.questionKey !== event.questionKey) {
    next = { ...state, questionKey: event.questionKey, shownAt: null, opened: false };
  }
  if (!next.visible || event.paused) return { state: next, command: null };
  if (event.stage === 'ready' && event.questionReady && !next.opened) {
    if (next.shownAt === null) {
      return { state: { ...next, shownAt: event.at }, command: null };
    }
    if (event.at > next.shownAt) {
      return { state: { ...next, shownAt: null, opened: true }, command: 'OPEN' };
    }
    return { state: next, command: null };
  }
  if (event.stage === 'ask') return { state: next, command: 'TICK' };
  // Переход между блоками отсчитывает остаток и открывает следующий блок сам.
  if (event.stage === 'transition') return { state: next, command: 'TICK' };
  return { state: next, command: null };
}

export interface UseClockOptions {
  /** Карточки вопроса отрисованы: OPEN отправляется только после показа. */
  questionReady?: boolean;
  enabled?: boolean;
}

export function useClock(
  store: TimelineStore,
  { questionReady = true, enabled = true }: UseClockOptions = {},
): void {
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    let controller = INITIAL_CLOCK_CONTROLLER;
    let lastTick = 0;
    const now = () => performance.now();

    const run = () => {
      frame = requestAnimationFrame(run);
      const match = store.getState().match;
      if (!match) return;
      const result = reduceClock(controller, {
        type: 'FRAME',
        at: now(),
        stage: match.stage,
        questionReady,
        paused: match.paused !== null,
        questionKey: `${match.blockIndex}:${match.questionIndex}:${match.repairStage}`,
      });
      controller = result.state;
      if (result.command === 'OPEN') {
        store.getState().open(now());
      } else if (result.command === 'TICK') {
        const at = now();
        if (at - lastTick >= TICK_INTERVAL_MS) {
          lastTick = at;
          store.getState().tick(at);
        }
      }
    };

    const onVisibility = () => {
      const match = store.getState().match;
      if (!match) return;
      if (document.visibilityState === 'hidden') {
        const result = reduceClock(controller, {
          type: 'HIDDEN',
          paused: match.paused !== null,
        });
        controller = result.state;
        if (result.command === 'PAUSE') store.getState().pause('hidden', now());
        return;
      }
      controller = reduceClock(controller, { type: 'VISIBLE' }).state;
    };

    document.addEventListener('visibilitychange', onVisibility);
    frame = requestAnimationFrame(run);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [store, questionReady, enabled]);
}
