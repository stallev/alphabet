import { createMatch, reduce } from './match';
import {
  TRANSITION_MS,
  type Action,
  type Choice,
  type Config,
  type Dataset,
  type LogEntry,
  type MatchContext,
  type PauseReason,
  type Plan,
  type Question,
  type State,
} from './types';

/**
 * Воспроизведение снимка, §1.3 клиента: игровые действия из журнала
 * повторяются без эффектов, затем сверяются счёт, этап, очередь, позиции,
 * остатки и transferApplied. Служебные revision и отметки времени не
 * сравниваются: они создаются заново. Журнал хранит только финальное
 * состояние ввода, поэтому отмена воспроизводится из него.
 */

export type ReplayState = Omit<
  State,
  'matchId' | 'revision' | 'clockStartedAt' | 'transitionStartedAt'
>;

export type ReplayPersisted = ReplayState & { elapsedSinceActionMs: number };

export interface ReplayInput {
  config: Config;
  dataset: Dataset;
  plan: Plan;
  matchId: string;
  saved: ReplayPersisted;
}

export type ReplayFailure =
  | 'ACTION_REJECTED'
  | 'POSITION_MISMATCH'
  | 'STAGE_MISMATCH'
  | 'SCORE_MISMATCH'
  | 'QUEUE_MISMATCH'
  | 'TRANSFER_MISMATCH'
  | 'REMAINING_MISMATCH';

export type ReplayOutcome =
  | { ok: true; state: State }
  | { ok: false; reason: ReplayFailure };

export const REPLAY_TIME_TOLERANCE_MS = 1;

function limitOf(config: Config): number | null {
  return config.seconds === null ? null : config.seconds * 1000;
}

function activeOf(
  stage: State['stage'],
  remainingMs: number | null,
  transitionRemainingMs: number | null,
  limitMs: number | null,
): number {
  if (stage === 'transition') {
    return Math.max(0, TRANSITION_MS - (transitionRemainingMs ?? TRANSITION_MS));
  }
  if (limitMs === null || remainingMs === null) return 0;
  return Math.max(0, limitMs - remainingMs);
}

function questionAt(state: State, plan: Plan): Question | null {
  return plan.blocks[state.blockIndex]?.questions[state.questionIndex] ?? null;
}

function atFor(state: State, limitMs: number | null, targetActive: number, now: number): number {
  if (state.stage === 'transition' && state.transitionStartedAt !== null) {
    const passed = TRANSITION_MS - (state.transitionRemainingMs ?? TRANSITION_MS);
    return Math.max(now, state.transitionStartedAt + Math.max(0, targetActive - passed));
  }
  if (
    state.stage === 'ask' &&
    state.clockStartedAt !== null &&
    state.remainingMs !== null &&
    limitMs !== null
  ) {
    const passed = limitMs - state.remainingMs;
    const at = state.clockStartedAt + Math.max(0, targetActive - passed);
    return Math.max(now, Math.min(at, now + state.remainingMs));
  }
  return now;
}

/** Номера выбора, собирающие сохранённый выбор в порядке ввода. */
function picksForChoice(
  state: State,
  question: Question,
  choice: Choice | null,
): number[] {
  if (!choice) return [];
  switch (choice.mode) {
    case 'compare': {
      if (question.mode !== 'compare') return [];
      const left = state.carryEventId ?? question.left;
      if (choice.eventId === left) return [1];
      if (choice.eventId === question.right) return [2];
      return [];
    }
    case 'line':
    case 'insert':
      return [choice.position];
    case 'restore':
      return question.mode === 'restore'
        ? choice.eventIds.map((id) => question.events.indexOf(id) + 1)
        : [];
    case 'repair':
      if (question.mode !== 'repair') return [];
      if (state.repairStage === 1) {
        return choice.stage === 1 ? [question.events.indexOf(choice.eventId) + 1] : [];
      }
      return choice.stage === 2 ? [choice.position] : [];
  }
}

/** Дополнительный номер, чтобы отмена из финального состояния была допустима. */
function extraPickFor(question: Question, choice: Choice | null): number[] {
  if (question.mode === 'restore') {
    const used = choice?.mode === 'restore' ? choice.eventIds : [];
    if (used.length >= question.events.length) return [];
    const index = question.events.findIndex((id) => !used.includes(id));
    return index === -1 ? [] : [index + 1];
  }
  return choice === null ? [1] : [];
}

function sameQuestion(entry: LogEntry, next: LogEntry): boolean {
  return (
    next.blockIndex === entry.blockIndex &&
    next.questionIndex === entry.questionIndex &&
    next.phase === entry.phase
  );
}

function sameRemaining(left: number | null, right: number | null): boolean {
  if (left === null || right === null) return left === right;
  return Math.abs(left - right) <= REPLAY_TIME_TOLERANCE_MS;
}

export function compareReplay(replayed: State, saved: ReplayState): ReplayFailure | null {
  if (replayed.stage !== saved.stage) return 'STAGE_MISMATCH';
  if (replayed.paused?.reason !== saved.paused?.reason) return 'STAGE_MISMATCH';
  if (
    replayed.blockIndex !== saved.blockIndex ||
    replayed.questionIndex !== saved.questionIndex ||
    replayed.repairStage !== saved.repairStage ||
    JSON.stringify(replayed.choice) !== JSON.stringify(saved.choice) ||
    JSON.stringify(replayed.line) !== JSON.stringify(saved.line) ||
    replayed.carryEventId !== saved.carryEventId ||
    JSON.stringify(replayed.winners) !== JSON.stringify(saved.winners) ||
    replayed.finishedReason !== saved.finishedReason
  ) {
    return 'POSITION_MISMATCH';
  }
  if (replayed.teamIndex !== saved.teamIndex || replayed.turn !== saved.turn) {
    return 'QUEUE_MISMATCH';
  }
  if (replayed.transferApplied !== saved.transferApplied) return 'TRANSFER_MISMATCH';
  if (
    replayed.teams.some(
      (team, index) =>
        team.score !== saved.teams[index]?.score ||
        team.errors !== saved.teams[index]?.errors,
    ) ||
    replayed.repairCredited !== saved.repairCredited ||
    JSON.stringify(replayed.history) !== JSON.stringify(saved.history) ||
    JSON.stringify(replayed.lastResult) !== JSON.stringify(saved.lastResult)
  ) {
    return 'SCORE_MISMATCH';
  }
  if (
    !sameRemaining(replayed.remainingMs, saved.remainingMs) ||
    !sameRemaining(replayed.transitionRemainingMs, saved.transitionRemainingMs)
  ) {
    return 'REMAINING_MISMATCH';
  }
  return null;
}

export function replayMatch({ config, dataset, plan, matchId, saved }: ReplayInput): ReplayOutcome {
  const context: MatchContext = { config, dataset, plan };
  const limitMs = limitOf(config);
  const savedActive = activeOf(
    saved.stage,
    saved.remainingMs,
    saved.transitionRemainingMs,
    limitMs,
  );
  let state = createMatch(config, dataset, plan, matchId);
  let now = 0;

  type ActionInput =
    | { type: 'OPEN' | 'CONFIRM' | 'UNDO' | 'CLEAR' | 'CONTINUE' | 'PASS' | 'NEXT' | 'TICK'; at: number }
    | { type: 'PICK'; pick: number; at: number }
    | { type: 'PAUSE'; reason: PauseReason; at: number };

  const apply = (action: ActionInput): boolean => {
    const result = reduce(
      state,
      { ...action, matchId: state.matchId, revision: state.revision } as Action,
      context,
    );
    if (!result.effects.accepted) return false;
    state = result.state;
    return true;
  };

  for (let index = 0; index < saved.log.length; index += 1) {
    const entry = saved.log[index];
    if (entry.blockIndex !== state.blockIndex || entry.questionIndex !== state.questionIndex) {
      return { ok: false, reason: 'POSITION_MISMATCH' };
    }

    const next = saved.log[index + 1];
    let target = entry.activeMs;
    if (entry.kind === 'open') {
      target = entry.activeMs;
    } else if (next && sameQuestion(entry, next)) {
      target = next.activeMs;
    } else if (index === saved.log.length - 1) {
      // Идущие часы догоняются в конце через elapsedSinceActionMs;
      // замороженные (confirm, review, decision) — уже этим действием.
      target =
        saved.stage === 'ask' || saved.stage === 'transition'
          ? entry.activeMs
          : Math.max(entry.activeMs, savedActive);
    }

    if (entry.kind === 'open') {
      if (!apply({ type: 'OPEN', at: now })) return { ok: false, reason: 'ACTION_REJECTED' };
      continue;
    }

    // Журнал хранит только финальный ввод: вопрос открывается перед действием.
    if (state.stage === 'ready') {
      if (!apply({ type: 'OPEN', at: now })) return { ok: false, reason: 'ACTION_REJECTED' };
    }

    const question = questionAt(state, plan);
    if (!question) return { ok: false, reason: 'POSITION_MISMATCH' };
    const at = atFor(state, limitMs, target, now);

    switch (entry.kind) {
      case 'pick':
      case 'confirm': {
        const picks = picksForChoice(state, question, entry.choice);
        for (const pick of picks) {
          if (!apply({ type: 'PICK', pick, at })) {
            return { ok: false, reason: 'ACTION_REJECTED' };
          }
        }
        if (entry.kind === 'confirm' && !apply({ type: 'CONFIRM', at })) {
          return { ok: false, reason: 'ACTION_REJECTED' };
        }
        break;
      }
      case 'undo':
      case 'clear': {
        for (const pick of [
          ...picksForChoice(state, question, entry.choice),
          ...extraPickFor(question, entry.choice),
        ]) {
          if (!apply({ type: 'PICK', pick, at })) {
            return { ok: false, reason: 'ACTION_REJECTED' };
          }
        }
        if (!apply({ type: entry.kind === 'undo' ? 'UNDO' : 'CLEAR', at })) {
          return { ok: false, reason: 'ACTION_REJECTED' };
        }
        break;
      }
      case 'continue':
        if (!apply({ type: 'CONTINUE', at })) return { ok: false, reason: 'ACTION_REJECTED' };
        break;
      case 'pass':
        if (!apply({ type: 'PASS', at })) return { ok: false, reason: 'ACTION_REJECTED' };
        break;
      case 'next':
        if (!apply({ type: 'NEXT', at })) return { ok: false, reason: 'ACTION_REJECTED' };
        break;
      case 'stage-one':
        if (!apply({ type: 'CONFIRM', at })) return { ok: false, reason: 'ACTION_REJECTED' };
        break;
      case 'timeout':
      case 'auto-next': {
        const expiry =
          state.stage === 'transition'
            ? (state.transitionStartedAt ?? now) + (state.transitionRemainingMs ?? 0)
            : (state.clockStartedAt ?? now) + (state.remainingMs ?? 0);
        if (!apply({ type: 'TICK', at: expiry })) {
          return { ok: false, reason: 'ACTION_REJECTED' };
        }
        now = expiry;
        continue;
      }
    }
    now = at;
  }

  const elapsed = saved.elapsedSinceActionMs;
  if (saved.paused) {
    const at = now + elapsed;
    if (
      !apply({ type: 'PAUSE', reason: saved.paused.reason, at })
    ) {
      return { ok: false, reason: 'ACTION_REJECTED' };
    }
  } else if (
    (state.stage === 'ask' && state.clockStartedAt !== null) ||
    (state.stage === 'transition' && state.transitionStartedAt !== null)
  ) {
    const at = (state.clockStartedAt ?? state.transitionStartedAt ?? now) + elapsed;
    // Обычный тик не «принимается» как действие, но двигает остаток.
    const result = reduce(
      state,
      { type: 'TICK', at, matchId: state.matchId, revision: state.revision },
      context,
    );
    state = result.state;
  }

  const failure = compareReplay(state, saved);
  return failure ? { ok: false, reason: failure } : { ok: true, state };
}
