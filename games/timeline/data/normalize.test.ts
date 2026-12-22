import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  ACTS_EVENT_COUNT,
  JESUS_EVENT_COUNT,
  normalizeActsSource,
  normalizeJesusSource,
  TimelineImportError,
  type TimelineImportErrorCode,
} from '@/games/timeline/data/normalize';

function readSource(relativePath: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), relativePath), 'utf8'));
}

const jesusRaw = () => readSource('docs/source_data/timeline/jesus/events.json') as unknown as Record<string, unknown>[];
const actsRaw = () => readSource('docs/source_data/timeline/acts/chronology.json');
const clone = <T>(value: T): T => structuredClone(value);

function expectCode(run: () => unknown, code: TimelineImportErrorCode): void {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(TimelineImportError);
    expect((error as TimelineImportError).code).toBe(code);
    return;
  }
  throw new Error(`expected ${code}`);
}

describe('normalizeJesusSource', () => {
  it('maps 58 events in i order', () => {
    const dataset = normalizeJesusSource(jesusRaw());
    expect(dataset.slug).toBe('jesus');
    expect(dataset.version).toBe(1);
    expect(dataset.events).toHaveLength(JESUS_EVENT_COUNT);
    expect(dataset.metadata).toEqual({});
    expect(dataset.events.map((event) => event.index)).toEqual(
      Array.from({ length: JESUS_EVENT_COUNT }, (_, position) => position + 1),
    );
    expect(dataset.events.every((event, position) => event.sourceOrder === (position + 1) * 10)).toBe(true);
  });

  it('keeps every source field in event metadata', () => {
    const raw = jesusRaw();
    const dataset = normalizeJesusSource(raw);
    const byId = new Map(raw.map((event) => [event.id as string, event]));
    for (const event of dataset.events) {
      expect(event.metadata).toEqual(byId.get(event.externalId));
    }
  });

  it('keeps translation ru from title and summary', () => {
    const dataset = normalizeJesusSource(jesusRaw());
    const event = dataset.events[0];
    expect(event.title.length).toBeGreaterThan(0);
    expect(event.summary.length).toBeGreaterThan(0);
    expect(event.refs[0].chapter).toBeGreaterThan(0);
  });
});

describe('normalizeActsSource', () => {
  it('maps 112 events and keeps root metadata without events', () => {
    const raw = actsRaw();
    const dataset = normalizeActsSource(raw);
    expect(dataset.slug).toBe('acts');
    expect(dataset.events).toHaveLength(ACTS_EVENT_COUNT);
    expect(dataset.metadata).not.toHaveProperty('events');
    expect(dataset.metadata).toHaveProperty('meta');
    expect(dataset.metadata).toHaveProperty('anchors');
    expect(dataset.metadata).toHaveProperty('places');
    expect(dataset.metadata).toHaveProperty('epistles');
    expect(dataset.metadata).toHaveProperty('sources');
    expect((dataset.metadata.meta as { stats: { events: number } }).stats.events).toBe(ACTS_EVENT_COUNT);
  });

  it('keeps every source field in event metadata', () => {
    const raw = actsRaw();
    const rawEvents = raw.events as Record<string, unknown>[];
    const dataset = normalizeActsSource(raw);
    const byId = new Map(rawEvents.map((event) => [event.id as string, event]));
    for (const event of dataset.events) {
      expect(event.metadata).toEqual(byId.get(event.externalId));
    }
  });
});

describe('v1 rejections stop the import', () => {
  it('rejects an empty refs array', () => {
    const raw = clone(jesusRaw());
    raw[0].refs = [];
    expectCode(() => normalizeJesusSource(raw), 'EMPTY_REFERENCE');
  });

  it('rejects an empty reference field', () => {
    const raw = clone(jesusRaw());
    (raw[0].refs as Record<string, unknown>[])[0].verses = ' ';
    expectCode(() => normalizeJesusSource(raw), 'INVALID_SOURCE');
  });

  it('rejects a duplicate id', () => {
    const raw = clone(jesusRaw());
    raw[1].id = raw[0].id;
    expectCode(() => normalizeJesusSource(raw), 'DUPLICATE_ID');
  });

  it('rejects a duplicate title', () => {
    const raw = clone(actsRaw());
    (raw.events as Record<string, unknown>[])[1].title = (raw.events as Record<string, unknown>[])[0].title;
    expectCode(() => normalizeActsSource(raw), 'DUPLICATE_TITLE');
  });

  it('rejects an id with surrounding spaces', () => {
    const raw = clone(jesusRaw());
    raw[0].id = ` ${raw[0].id}`;
    expectCode(() => normalizeJesusSource(raw), 'INVALID_SOURCE');
  });

  it('rejects a non-integer prototype number', () => {
    const raw = clone(jesusRaw());
    raw[0].order = 15;
    expectCode(() => normalizeJesusSource(raw), 'INVALID_INDEX_SEQUENCE');
  });

  it('rejects a missing i in the sequence', () => {
    const raw = clone(actsRaw());
    (raw.events as Record<string, unknown>[])[1].seq = 1;
    expectCode(() => normalizeActsSource(raw), 'INVALID_INDEX_SEQUENCE');
  });

  it('rejects date.from > date.to', () => {
    const raw = clone(actsRaw());
    ((raw.events as Record<string, unknown>[])[0].date as Record<string, unknown>).from = 31;
    expectCode(() => normalizeActsSource(raw), 'INVALID_SOURCE');
  });

  it('rejects a certainty other than range', () => {
    const raw = clone(jesusRaw());
    (raw[0].date as Record<string, unknown>).certainty = 'period';
    expectCode(() => normalizeJesusSource(raw), 'INVALID_SOURCE');
  });

  it('rejects empty sourceIds', () => {
    const raw = clone(jesusRaw());
    raw[0].sourceIds = [];
    expectCode(() => normalizeJesusSource(raw), 'EMPTY_VALUE');
  });

  it('rejects changed acts root metadata sizes', () => {
    const raw = clone(actsRaw());
    (raw.anchors as unknown[]).pop();
    expectCode(() => normalizeActsSource(raw), 'INVALID_METADATA');
  });

  it('rejects a changed event count', () => {
    const raw = clone(jesusRaw());
    raw.pop();
    expectCode(() => normalizeJesusSource(raw), 'INVALID_SOURCE');
  });
});
