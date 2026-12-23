import type {
  PickInput,
  PickResolution,
  Question,
} from './types';

/**
 * Проверка выбора пользователя до автомата §1.2 движка.
 * Действие несёт только номер; карточки и этап repair берутся из вопроса.
 */

function isValidPick(pick: number, maximum: number): boolean {
  return Number.isInteger(pick) && pick >= 1 && pick <= maximum;
}

export function resolvePick(question: Question, input: PickInput): PickResolution {
  if (input.stage !== 'ask') return { ok: false };

  switch (question.mode) {
    case 'compare': {
      if (!isValidPick(input.pick, 2)) return { ok: false };
      const left = input.carryEventId ?? question.left;
      return {
        ok: true,
        choice: {
          mode: 'compare',
          eventId: input.pick === 1 ? left : question.right,
        },
        needsConfirm: false,
      };
    }
    case 'line': {
      if (!isValidPick(input.pick, question.line.length + 1)) return { ok: false };
      return {
        ok: true,
        choice: { mode: 'line', position: input.pick },
        needsConfirm: true,
      };
    }
    case 'insert': {
      if (!isValidPick(input.pick, question.line.length + 1)) return { ok: false };
      return {
        ok: true,
        choice: { mode: 'insert', position: input.pick },
        needsConfirm: true,
      };
    }
    case 'restore': {
      if (!isValidPick(input.pick, question.events.length)) return { ok: false };
      const picked =
        input.choice?.mode === 'restore' ? input.choice.eventIds : [];
      const eventId = question.events[input.pick - 1];
      if (picked.includes(eventId)) return { ok: false };
      const eventIds = [...picked, eventId];
      return {
        ok: true,
        choice: { mode: 'restore', eventIds },
        needsConfirm: eventIds.length === question.events.length,
      };
    }
    case 'repair': {
      if (input.repairStage === 1) {
        if (!isValidPick(input.pick, question.events.length)) return { ok: false };
        return {
          ok: true,
          choice: {
            mode: 'repair',
            stage: 1,
            eventId: question.events[input.pick - 1],
          },
          needsConfirm: true,
        };
      }
      const remainder = question.events.filter((id) => id !== question.target);
      if (!isValidPick(input.pick, remainder.length + 1)) return { ok: false };
      return {
        ok: true,
        choice: { mode: 'repair', stage: 2, position: input.pick },
        needsConfirm: true,
      };
    }
  }
}
