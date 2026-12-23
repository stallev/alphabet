/**
 * Детерминированный генератор v1 из спецификации подготовки партии §1.1.
 * Только перемешивание и выбор; Math.random в движке запрещён.
 */

export const RANDOM_MULTIPLIER = 1664525;
export const RANDOM_INCREMENT = 1013904223;
export const UINT32_RANGE = 4294967296;

export interface SeededRandom {
  /** Следующее 32-битное беззнаковое значение LCG. */
  nextUint32(): number;
  /** Следующее число в [0, 1) после шага генератора. */
  nextUnit(): number;
  /** Fisher–Yates от конца; вход не меняется. */
  shuffle<T>(items: readonly T[]): T[];
}

/** seed проверяется до вызова; маска сохраняет поведение uint32. */
export function createSeededRandom(seed: number): SeededRandom {
  let x = seed >>> 0;
  const nextUint32 = (): number => {
    x = (Math.imul(RANDOM_MULTIPLIER, x) + RANDOM_INCREMENT) >>> 0;
    return x;
  };
  const nextUnit = (): number => nextUint32() / UINT32_RANGE;
  return {
    nextUint32,
    nextUnit,
    shuffle<T>(items: readonly T[]): T[] {
      const result = [...items];
      for (let index = result.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(nextUnit() * (index + 1));
        const held = result[index];
        result[index] = result[swap];
        result[swap] = held;
      }
      return result;
    },
  };
}

/** Границы seed из контракта: uint32 от клиента. */
export function isValidSeed(seed: number): boolean {
  return Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff;
}
