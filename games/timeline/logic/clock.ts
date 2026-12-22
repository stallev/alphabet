/**
 * Активное время Timeline, §1.4 движка: считать по разности монотонных отметок,
 * а не по числу тиков. Полный выбор замораживает часы, отмена возвращает остаток,
 * пауза и переход между блоками не расходуют игровое время.
 */

export interface ClockState {
  remainingMs: number | null;
  /** null означает остановленные часы или отсутствие таймера. */
  startedAt: number | null;
}

export const IDLE_CLOCK: ClockState = Object.freeze({
  remainingMs: null,
  startedAt: null,
});

export function startClock(limitMs: number | null, at: number): ClockState {
  if (limitMs === null) return IDLE_CLOCK;
  return { remainingMs: Math.max(0, limitMs), startedAt: at };
}

/** Сдвигает остаток на прошедшую разность отметок; на нуле останавливается. */
export function tickClock(clock: ClockState, at: number): ClockState {
  if (clock.remainingMs === null || clock.startedAt === null) return clock;
  const elapsed = Math.max(0, at - clock.startedAt);
  const remaining = Math.max(0, clock.remainingMs - elapsed);
  return { remainingMs: remaining, startedAt: remaining > 0 ? at : null };
}

export function freezeClock(clock: ClockState, at: number): ClockState {
  const ticked = tickClock(clock, at);
  return ticked.startedAt === null ? ticked : { ...ticked, startedAt: null };
}

export function resumeClock(clock: ClockState, at: number): ClockState {
  if (clock.remainingMs === null || clock.remainingMs <= 0) return clock;
  return { ...clock, startedAt: at };
}

/** Равенство лимиту уже считается истечением, §1.4. */
export function isClockExpired(clock: ClockState): boolean {
  return clock.remainingMs !== null && clock.remainingMs <= 0;
}

/** Фактически прошедшее активное время до округления. */
export function elapsedOnClock(limitMs: number | null, clock: ClockState): number {
  if (limitMs === null || clock.remainingMs === null) return 0;
  return Math.max(0, limitMs - clock.remainingMs);
}

/** На экране секунды округляются вверх. */
export function displaySeconds(remainingMs: number | null): number | null {
  return remainingMs === null ? null : Math.ceil(remainingMs / 1000);
}
