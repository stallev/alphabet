import type { Mode, Plan, Stage, State } from './types';

/**
 * Сопоставление клавиши с игровым действием, §1.2 UI и правила ввода сценариев.
 * Чистая функция: без DOM, времени и состояния. Удержание и модификаторы
 * игнорируются, под открытым диалогом и в текстовом поле игра ввод не получает.
 */

export type InputCommand =
  | { type: 'pick'; pick: number }
  | { type: 'confirm' }
  | { type: 'undo' }
  | { type: 'clear' }
  | { type: 'continue' }
  | { type: 'pass' }
  | { type: 'next' }
  | { type: 'pause' }
  | { type: 'resume' };

/** Куда попадёт нажатие: в текст, в кнопку или в игровое поле. */
export type InputTarget = 'text' | 'button' | 'other';

export interface KeyDescriptor {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  repeat: boolean;
  target: InputTarget;
}

export interface InputContext {
  stage: Stage;
  mode: Mode;
  /** Полный выбор: подтверждение допустимо. */
  choiceReady: boolean;
  dialogOpen: boolean;
  paused: boolean;
}

const DIGIT = /^[1-9]$/;

export function mapInput(
  key: KeyDescriptor,
  context: InputContext,
): InputCommand | null {
  if (context.dialogOpen) return null;
  if (key.target === 'text') return null;
  if (key.ctrlKey || key.metaKey || key.altKey) return null;
  if (key.repeat) return null;

  const { stage } = context;
  if (stage === 'finished') return null;

  if (key.key === ' ') {
    // Enter и пробел на фокусированной кнопке обрабатывает сама кнопка.
    if (key.target === 'button') return null;
    return context.paused ? { type: 'resume' } : { type: 'pause' };
  }
  if (context.paused) return null;

  if (stage === 'decision') {
    if (key.key === '1') return { type: 'pass' };
    if (key.key === '2') return { type: 'continue' };
    return null;
  }

  if (stage === 'review' || stage === 'transition') {
    if (key.key === 'Enter' && key.target === 'button') return null;
    if (key.key === 'Enter' || key.key === 'ArrowRight') return { type: 'next' };
    return null;
  }

  if (stage !== 'ask' && stage !== 'confirm') return null;

  if (key.key === 'Backspace') return { type: 'undo' };
  if (key.key === 'Escape') return { type: 'clear' };
  if (key.key === 'Enter') {
    if (key.target === 'button') return null;
    if (context.mode === 'compare') return null;
    return context.choiceReady ? { type: 'confirm' } : null;
  }
  if (DIGIT.test(key.key)) return { type: 'pick', pick: Number(key.key) };
  if (context.mode === 'compare' && stage === 'ask') {
    if (key.key === 'ArrowLeft') return { type: 'pick', pick: 1 };
    if (key.key === 'ArrowRight') return { type: 'pick', pick: 2 };
  }
  return null;
}

export function currentMode(state: State, plan: Plan): Mode {
  return plan.blocks[state.blockIndex]?.mode ?? 'compare';
}

/** Полный ли выбор для подтверждения в текущем режиме и этапе. */
export function confirmReady(state: State, plan: Plan): boolean {
  const question = plan.blocks[state.blockIndex]?.questions[state.questionIndex];
  const choice = state.choice;
  if (!question || !choice) return false;
  switch (question.mode) {
    case 'compare':
      return false;
    case 'restore':
      return choice.mode === 'restore' && choice.eventIds.length === question.events.length;
    case 'line':
      return choice.mode === 'line';
    case 'insert':
      return choice.mode === 'insert';
    case 'repair':
      return choice.mode === 'repair' && choice.stage === state.repairStage;
  }
}
