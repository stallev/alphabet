'use client';

import { useEffect } from 'react';

import {
  confirmReady,
  currentMode,
  mapInput,
  type InputTarget,
} from '@/games/timeline/logic/input';

import type { TimelineStore } from './store';

/**
 * Клавиатура игрового поля, §1.2 UI: касание и клавиши эквивалентны.
 * Под открытым Dialog и в текстовом поле ввод в игру не попадает,
 * удержание и модификаторы игнорируются, фокусированная кнопка
 * обрабатывает Enter и пробел сама.
 */

function targetOf(target: EventTarget | null): InputTarget {
  if (!(target instanceof HTMLElement)) return 'other';
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable
  ) {
    return 'text';
  }
  if (target.closest('button, a, [role="button"]')) return 'button';
  return 'other';
}

export function useInput(store: TimelineStore): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const state = store.getState();
      const match = state.match;
      const plan = state.plan;
      if (!match || !plan) return;
      const command = mapInput(
        {
          key: event.key,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          altKey: event.altKey,
          repeat: event.repeat,
          target: targetOf(event.target),
        },
        {
          stage: match.stage,
          mode: currentMode(match, plan),
          choiceReady: confirmReady(match, plan),
          dialogOpen: document.querySelector('dialog[open]') !== null,
          paused: match.paused !== null,
        },
      );
      if (!command) return;
      event.preventDefault();
      const at = performance.now();
      switch (command.type) {
        case 'pick':
          state.pick(command.pick, at);
          break;
        case 'confirm':
          state.confirm(at);
          break;
        case 'undo':
          state.undo(at);
          break;
        case 'clear':
          state.clear(at);
          break;
        case 'continue':
          state.continueSeries(at);
          break;
        case 'pass':
          state.pass(at);
          break;
        case 'next':
          state.next(at);
          break;
        case 'pause':
          state.pause('manual', at);
          break;
        case 'resume':
          state.resume(at);
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [store]);
}
