import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  parseActsSource,
  parseJesusSource,
  actsSourceSchema,
  jesusSourceSchema,
} from '@/games/timeline/validators/source';

function readSource(relativePath: string): unknown {
  return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), relativePath), 'utf8'));
}

const jesusRaw = () => readSource('docs/source_data/timeline/jesus/events.json');
const actsRaw = () => readSource('docs/source_data/timeline/acts/chronology.json');

function firstJesusEvent(raw: unknown): Record<string, unknown> {
  return (raw as Record<string, unknown>[])[0];
}

function firstActsEvent(raw: unknown): Record<string, unknown> {
  return (raw as { events: Record<string, unknown>[] }).events[0];
}

describe('source schemas', () => {
  it('parses both repository sources', () => {
    expect(parseJesusSource(jesusRaw())).toHaveLength(58);
    expect(parseActsSource(actsRaw()).events).toHaveLength(112);
  });

  it('rejects an unknown root format', () => {
    expect(jesusSourceSchema.safeParse({ events: [] }).success).toBe(false);
    expect(actsSourceSchema.safeParse([]).success).toBe(false);
  });

  it('rejects a missing required event field', () => {
    const raw = jesusRaw();
    delete firstJesusEvent(raw).summary;
    expect(jesusSourceSchema.safeParse(raw).success).toBe(false);
  });

  it('rejects a non-integer chapter and an empty book', () => {
    const raw = jesusRaw();
    const event = firstJesusEvent(raw) as { refs: Record<string, unknown>[] };
    event.refs[0].chapter = 1.5;
    expect(jesusSourceSchema.safeParse(raw).success).toBe(false);
    event.refs[0].chapter = 1;
    event.refs[0].book = '  ';
    expect(jesusSourceSchema.safeParse(raw).success).toBe(false);
  });

  it('rejects date.from > date.to and a non-range certainty', () => {
    const raw = actsRaw();
    const event = firstActsEvent(raw) as { date: Record<string, unknown> };
    event.date.from = 31;
    event.date.to = 30;
    expect(actsSourceSchema.safeParse(raw).success).toBe(false);
    event.date.from = 30;
    event.date.certainty = 'exact';
    expect(actsSourceSchema.safeParse(raw).success).toBe(false);
  });

  it('rejects a non-integer seq', () => {
    const raw = actsRaw();
    firstActsEvent(raw).seq = 1.5;
    expect(actsSourceSchema.safeParse(raw).success).toBe(false);
  });
});
