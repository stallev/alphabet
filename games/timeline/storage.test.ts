import { describe, expect, it } from 'vitest';

import {
  CHRONOLOGY_GROUP_RULES,
  expandGroupIndices,
  orderIndices,
} from './data/chronology';
import { ORDERED_EXTERNAL_IDS } from './data/ordered-ids';
import { createMatch, reduce } from './logic/match';
import { isPreparationError, prepare } from './logic/prepare';
import type { Config, Dataset, Plan, State } from './logic/types';
import { clearSnapshot, readSnapshot, writeSnapshot, type StorageLike } from './storage';
import {
  SNAPSHOT_STORAGE_KEY,
  createSnapshot,
  serializeSnapshot,
} from './validators/snapshot';

/** Набор в форме каталога v1, как его проверяет prepare. */
function makeDataset(slug: 'jesus' | 'acts'): Dataset {
  const ids = ORDERED_EXTERNAL_IDS[slug];
  const gameOrder = orderIndices(
    slug,
    Array.from({ length: ids.length }, (_, index) => index + 1),
  );
  const events = ids.map((id, position) => {
    const sourceIndex = gameOrder[position];
    const groups = CHRONOLOGY_GROUP_RULES[slug]
      .filter((rule) => expandGroupIndices(rule, slug).includes(sourceIndex))
      .map((rule) => rule.id)
      .sort();
    return {
      id,
      title: `Event ${id}`,
      rank: position + 1,
      reference: `Ref ${position + 1}`,
      groups,
    };
  });
  return { slug, version: 1, events };
}

const dataset: Dataset = makeDataset('jesus');

const config: Config = {
  slug: 'jesus',
  version: 1,
  names: ['A', 'B'],
  limit: null,
  seconds: 30,
  blocks: [{ mode: 'compare', count: 2, speed: true }],
};

const generated = prepare(config, dataset, 3);
if (isPreparationError(generated)) throw new Error('fixture plan failed');
const plan: Plan = generated;

const context = { config, dataset, plan };

function playedState(): State {
  let state = createMatch(config, dataset, plan, 'match-1');
  state = reduce(state, { type: 'OPEN', at: 0, matchId: 'match-1', revision: 0 }, context).state;
  state = reduce(
    state,
    { type: 'TICK', at: 5_000, matchId: 'match-1', revision: state.revision },
    context,
  ).state;
  state = reduce(
    state,
    { type: 'PICK', pick: 1, at: 5_000, matchId: 'match-1', revision: state.revision },
    context,
  ).state;
  return state;
}

function validRaw(): string {
  return serializeSnapshot(
    createSnapshot({
      matchId: 'match-1',
      config,
      effects: { sound: true, visuals: true },
      dataset,
      plan,
      state: playedState(),
    }),
  );
}

interface MemoryStorage extends StorageLike {
  values: Map<string, string>;
  failGet: boolean;
  failSet: boolean;
  failRemove: boolean;
}

function memoryStorage(initial?: string): MemoryStorage {
  const values = new Map<string, string>();
  if (initial !== undefined) values.set(SNAPSHOT_STORAGE_KEY, initial);
  const storage: MemoryStorage = {
    values,
    failGet: false,
    failSet: false,
    failRemove: false,
    getItem(key) {
      if (storage.failGet) throw new Error('denied');
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      if (storage.failSet) throw new Error('quota');
      values.set(key, value);
    },
    removeItem(key) {
      if (storage.failRemove) throw new Error('denied');
      values.delete(key);
    },
  };
  return storage;
}

describe('timeline storage', () => {
  it('writes, reads and clears a matching snapshot', () => {
    const storage = memoryStorage();
    expect(writeSnapshot(validRaw(), storage)).toBe('ok');
    expect(storage.values.has(SNAPSHOT_STORAGE_KEY)).toBe(true);

    const saved = JSON.parse(validRaw()) as {
      state: { stage: string; teams: { score: number; errors: number }[] };
    };
    const read = readSnapshot(storage);
    expect(read.status).toBe('ok');
    if (read.status === 'ok') {
      expect(read.state.stage).toBe(saved.state.stage);
      expect(read.state.teams).toEqual(saved.state.teams);
    }

    expect(clearSnapshot(storage)).toBe(true);
    expect(readSnapshot(storage)).toEqual({ status: 'empty' });
  });

  it('removes a damaged or inconsistent snapshot', () => {
    const broken = memoryStorage('{not json');
    expect(readSnapshot(broken)).toEqual({ status: 'invalid' });
    expect(broken.values.has(SNAPSHOT_STORAGE_KEY)).toBe(false);

    const raw = JSON.parse(validRaw()) as {
      state: { teams: { score: number }[] };
    };
    raw.state.teams[0].score += 5;
    const tampered = memoryStorage(JSON.stringify(raw));
    expect(readSnapshot(tampered)).toEqual({ status: 'invalid' });
    expect(tampered.values.has(SNAPSHOT_STORAGE_KEY)).toBe(false);
  });

  it('reports unavailable storage instead of throwing', () => {
    const denied = memoryStorage();
    denied.failGet = true;
    expect(readSnapshot(denied)).toEqual({ status: 'unavailable' });

    const full = memoryStorage();
    full.failSet = true;
    expect(writeSnapshot(validRaw(), full)).toBe('unavailable');
  });

  it('continues in memory when the key cannot be removed', () => {
    const locked = memoryStorage('{broken');
    locked.failRemove = true;
    expect(readSnapshot(locked)).toEqual({ status: 'invalid' });
    expect(clearSnapshot(locked)).toBe(false);
  });
});
