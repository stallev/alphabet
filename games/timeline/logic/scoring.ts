/**
 * Начисления Timeline, §1.3 движка и таблицы сценариев.
 * Чистые функции: без времени среды, без состояния.
 */

/** Стоимость верного ответа compare по номеру в серии: 1→5 … 5→30. */
export const COMPARE_SERIES_POINTS = [5, 10, 15, 20, 30] as const;

/** Сумма пяти верных compare без бонусов. */
export const COMPARE_SERIES_TOTAL = COMPARE_SERIES_POINTS.reduce(
  (sum, points) => sum + points,
  0,
);

export interface BonusThreshold {
  maxMs: number;
  points: number;
}

/** Пороги включительные: до 10 000 мс +3, до 18 000 +2, до 26 000 +1. */
export const BONUS_THRESHOLDS: readonly BonusThreshold[] = [
  { maxMs: 10_000, points: 3 },
  { maxMs: 18_000, points: 2 },
  { maxMs: 26_000, points: 1 },
];

export function compareBasePoints(seriesIndex: number): number {
  const index = Math.min(Math.max(seriesIndex, 0), COMPARE_SERIES_POINTS.length - 1);
  return COMPARE_SERIES_POINTS[index];
}

/** Верная вставка в линию: 5 × (длина линии до ответа − 1). */
export function lineBasePoints(lineLengthBefore: number): number {
  return 5 * Math.max(0, lineLengthBefore - 1);
}

export function restoreBasePoints(correct: boolean): number {
  return correct ? 30 : 0;
}

export function insertBasePoints(correct: boolean): number {
  return correct ? 10 : 0;
}

/** Первый этап repair: верный выбор цели сразу даёт 10 без бонуса. */
export function repairStageOnePoints(correct: boolean): number {
  return correct ? 10 : 0;
}

export function repairStageTwoPoints(correct: boolean): number {
  return correct ? 10 : 0;
}

export interface SpeedBonusInput {
  elapsedMs: number;
  speed: boolean;
  hasTimer: boolean;
  correct: boolean;
}

/** Бонус только за верное завершение вопроса при включённой скорости и таймере. */
export function speedBonus(input: SpeedBonusInput): number {
  if (!input.correct || !input.speed || !input.hasTimer) return 0;
  const elapsed = Math.max(0, input.elapsedMs);
  for (const threshold of BONUS_THRESHOLDS) {
    if (elapsed <= threshold.maxMs) return threshold.points;
  }
  return 0;
}

export interface RepairBonusInput {
  firstStageMs: number;
  secondStageMs: number;
  speed: boolean;
  hasTimer: boolean;
  secondStageCorrect: boolean;
}

/** repair складывает активное время двух этапов; бонус только при успехе второго. */
export function repairSpeedBonus(input: RepairBonusInput): number {
  return speedBonus({
    elapsedMs: Math.max(0, input.firstStageMs) + Math.max(0, input.secondStageMs),
    speed: input.speed,
    hasTimer: input.hasTimer,
    correct: input.secondStageCorrect,
  });
}
