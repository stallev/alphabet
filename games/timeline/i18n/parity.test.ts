import { describe, expect, it } from 'vitest';

import { en } from './en';
import { ru } from './ru';

/**
 * R08-T9: структура словарей Timeline. RU задаёт форму, EN обязан повторить
 * ключи, типы, длину массивов и набор подстановок {name} в каждой строке.
 */

function walk(
  value: unknown,
  path: string,
  visit: (value: unknown, path: string) => void,
): void {
  visit(value, path);
  if (typeof value === 'string') return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, `${path}[${index}]`, visit));
    return;
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      walk(child, path ? `${path}.${key}` : key, visit);
    }
  }
}

function shapeOf(dictionary: unknown): Map<string, string> {
  const shape = new Map<string, string>();
  walk(dictionary, '', (value, path) => {
    if (typeof value === 'string') shape.set(path, 'string');
    else if (Array.isArray(value)) shape.set(path, `array:${value.length}`);
    else shape.set(path, 'object');
  });
  return shape;
}

function placeholders(template: string): string[] {
  return [...template.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
}

describe('timeline i18n parity', () => {
  it('keeps the same structure in RU and EN', () => {
    const ruShape = shapeOf(ru);
    const enShape = shapeOf(en);
    expect([...enShape.keys()].sort()).toEqual([...ruShape.keys()].sort());
    for (const [path, kind] of ruShape) {
      expect(enShape.get(path), path).toBe(kind);
    }
  });

  it('has no empty strings and keeps placeholders per key', () => {
    const strings = new Map<string, string>();
    for (const [locale, dictionary] of [['ru', ru], ['en', en]] as const) {
      walk(dictionary, '', (value, path) => {
        if (typeof value === 'string') strings.set(`${locale}:${path}`, value);
      });
    }
    for (const [key, value] of strings) {
      expect(value.trim(), key).not.toBe('');
    }
    for (const [key, value] of strings) {
      if (!key.startsWith('ru:')) continue;
      const counterpart = strings.get(`en:${key.slice(3)}`);
      expect(counterpart, key).toBeDefined();
      expect(placeholders(counterpart as string), key).toEqual(placeholders(value));
    }
  });

  it('does not leave Cyrillic text in the EN dictionary', () => {
    walk(en, '', (value, path) => {
      if (typeof value !== 'string') return;
      expect(/[А-Яа-яЁё]/.test(value), `${path}: ${value}`).toBe(false);
    });
  });
});
