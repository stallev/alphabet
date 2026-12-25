import { describe, expect, it } from 'vitest';

import {
  TEAM_NAME_MAX,
  normalizeTeamName,
  teamNameKey,
  validateConfig,
} from './config';

const base = {
  slug: 'jesus',
  version: 1,
  names: ['Свет', 'Победа'],
  limit: 5,
  seconds: 30,
  blocks: [{ mode: 'compare', count: 1, speed: true }],
};

describe('normalizeTeamName', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeTeamName('  Свет   день ')).toBe('Свет день');
  });

  it('compares without case and extra spaces', () => {
    expect(teamNameKey(' «Свет» ')).toBe(teamNameKey('«свет»'));
  });
});

describe('validateConfig', () => {
  it('accepts the count boundaries 1 and 99', () => {
    expect(
      validateConfig({ ...base, blocks: [{ mode: 'compare', count: 1, speed: true }] }).ok,
    ).toBe(true);
    expect(
      validateConfig({ ...base, blocks: [{ mode: 'compare', count: 99, speed: false }] })
        .ok,
    ).toBe(true);
  });

  it('rejects counts 0 and 100', () => {
    expect(
      validateConfig({ ...base, blocks: [{ mode: 'compare', count: 0, speed: true }] })
        .ok,
    ).toBe(false);
    expect(
      validateConfig({ ...base, blocks: [{ mode: 'compare', count: 100, speed: true }] })
        .ok,
    ).toBe(false);
  });

  it('rejects duplicate modes', () => {
    const result = validateConfig({
      ...base,
      blocks: [
        { mode: 'compare', count: 1, speed: true },
        { mode: 'compare', count: 2, speed: false },
      ],
    });
    expect(result.ok).toBe(false);
  });

  it('rejects duplicate active names ignoring case and spaces', () => {
    expect(validateConfig({ ...base, names: ['Свет', ' свет '] }).ok).toBe(false);
    expect(validateConfig({ ...base, names: ['Свет', 'сВЕТ'] }).ok).toBe(false);
    expect(validateConfig({ ...base, names: ['Свет', 'Победа', 'свет'] }).ok).toBe(false);
  });

  it('accepts two and three unique names', () => {
    expect(validateConfig({ ...base, names: ['Свет', 'Победа', 'Надежда'] }).ok).toBe(
      true,
    );
  });

  it('accepts four and five unique names', () => {
    expect(validateConfig({ ...base, names: ['A', 'B', 'C', 'D'] }).ok).toBe(true);
    expect(validateConfig({ ...base, names: ['A', 'B', 'C', 'D', 'E'] }).ok).toBe(true);
  });

  it('rejects one or six names', () => {
    expect(validateConfig({ ...base, names: ['A'] }).ok).toBe(false);
    expect(validateConfig({ ...base, names: ['A', 'B', 'C', 'D', 'E', 'F'] }).ok).toBe(false);
  });

  it('rejects empty, control and too long names', () => {
    expect(validateConfig({ ...base, names: ['   ', 'Победа'] }).ok).toBe(false);
    expect(validateConfig({ ...base, names: ['Све\u0000т', 'Победа'] }).ok).toBe(false);
    expect(
      validateConfig({
        ...base,
        names: ['С'.repeat(TEAM_NAME_MAX + 1), 'Победа'],
      }).ok,
    ).toBe(false);
  });

  it('keeps speed flags when the timer is off', () => {
    const result = validateConfig({
      ...base,
      seconds: null,
      blocks: [{ mode: 'line', count: 5, speed: true }],
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.config.blocks[0].speed).toBe(true);
  });

  it('accepts null limits and normalizes names', () => {
    const result = validateConfig({
      ...base,
      names: ['  Свет   день ', 'Победа'],
      limit: null,
      seconds: null,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.config.names).toEqual(['Свет день', 'Победа']);
      expect(result.config.limit).toBeNull();
      expect(result.config.seconds).toBeNull();
    }
  });
});
