import type { ErrorLimit, TeamState } from './types';

/**
 * Очередь и победа Timeline, §1.3 движка: команда активна, пока лимита нет
 * или ошибок меньше лимита; выбывшие пропускаются; последняя активная
 * побеждает немедленно и независимо от очков.
 */

export function isTeamActive(team: TeamState, limit: ErrorLimit): boolean {
  return limit === null || team.errors < limit;
}

export function activeTeamIndices(
  teams: readonly TeamState[],
  limit: ErrorLimit,
): number[] {
  const active: number[] = [];
  teams.forEach((team, index) => {
    if (isTeamActive(team, limit)) active.push(index);
  });
  return active;
}

/** Следующая активная команда по кругу или null, если активных больше нет. */
export function nextActiveTeamIndex(
  teams: readonly TeamState[],
  limit: ErrorLimit,
  from: number,
): number | null {
  if (teams.length === 0) return null;
  for (let step = 1; step <= teams.length; step += 1) {
    const index = (from + step) % teams.length;
    if (isTeamActive(teams[index], limit)) return index;
  }
  return null;
}

/** Лидеры среди активных; равный максимум возвращает всех. */
export function leadingTeamIndices(
  teams: readonly TeamState[],
  limit: ErrorLimit,
): number[] {
  const active = activeTeamIndices(teams, limit);
  if (active.length === 0) return [];
  const best = Math.max(...active.map((index) => teams[index].score));
  return active.filter((index) => teams[index].score === best);
}

/**
 * Победители: одна активная команда побеждает сразу; иначе только после
 * последнего вопроса программы побеждают активные лидеры (ничья — несколько).
 */
export function resolveWinners(
  teams: readonly TeamState[],
  limit: ErrorLimit,
  programFinished: boolean,
): number[] | null {
  const active = activeTeamIndices(teams, limit);
  if (active.length === 1) return active;
  if (!programFinished) return null;
  return leadingTeamIndices(teams, limit);
}
