import { describe, expect, it } from 'vitest';

import { createSeededRandom, isValidSeed } from './random';

describe('random · LCG v1', () => {
  it('gives the specified first value for seed 0 and repeats the stream', () => {
    expect(createSeededRandom(0).nextUint32()).toBe(1013904223);

    const left = createSeededRandom(42);
    const right = createSeededRandom(42);
    const leftValues = Array.from({ length: 20 }, () => left.nextUint32());
    const rightValues = Array.from({ length: 20 }, () => right.nextUint32());
    expect(leftValues).toEqual(rightValues);
    expect(leftValues.every((value) => Number.isInteger(value) && value >= 0 && value <= 0xffffffff)).toBe(true);
  });

  it('returns units in [0, 1) and shuffles deterministically without touching the input', () => {
    const random = createSeededRandom(7);
    for (let draw = 0; draw < 100; draw += 1) {
      const unit = random.nextUnit();
      expect(unit).toBeGreaterThanOrEqual(0);
      expect(unit).toBeLessThan(1);
    }

    const source = ['a', 'b', 'c', 'd', 'e', 'f'];
    const shuffled = createSeededRandom(9).shuffle(source);
    expect([...shuffled].sort()).toEqual([...source].sort());
    expect(createSeededRandom(9).shuffle(source)).toEqual(shuffled);
    expect(source).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('accepts only uint32 seeds', () => {
    expect(isValidSeed(0)).toBe(true);
    expect(isValidSeed(0xffffffff)).toBe(true);
    expect(isValidSeed(-1)).toBe(false);
    expect(isValidSeed(1.5)).toBe(false);
    expect(isValidSeed(0x100000000)).toBe(false);
  });
});
