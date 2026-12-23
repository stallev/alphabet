import type { Dataset, DatasetEvent } from './types';
import type { SeededRandom } from './random';

/**
 * Общая часть генератора: индексы набора, запреты групп, выбор из допустимых
 * и лексикографические штрафы §1.1 спецификации подготовки партии.
 */

const ID_SEPARATOR = '\u0000';
const RECENT_SETS = 5;
const RECENT_SHOWS = 3;

export interface DatasetIndex {
  /** События по возрастанию rank. */
  readonly events: readonly DatasetEvent[];
  readonly byId: ReadonlyMap<string, DatasetEvent>;
  readonly groupsById: ReadonlyMap<string, readonly string[]>;
  readonly membersByGroup: ReadonlyMap<string, readonly string[]>;
}

export function indexDataset(dataset: Dataset): DatasetIndex {
  const events = [...dataset.events].sort((left, right) => left.rank - right.rank);
  const byId = new Map(events.map((event) => [event.id, event]));
  const groupsById = new Map(events.map((event) => [event.id, event.groups]));
  const members = new Map<string, string[]>();
  for (const event of events) {
    for (const group of event.groups) {
      const list = members.get(group) ?? [];
      list.push(event.id);
      members.set(group, list);
    }
  }
  return { events, byId, groupsById, membersByGroup: members };
}

export function rankOf(index: DatasetIndex, eventId: string): number {
  const event = index.byId.get(eventId);
  if (!event) throw new Error(`timeline: unknown event ${eventId}`);
  return event.rank;
}

/** Пересечение групп запрещает совместный показ, транзитивного замыкания нет. */
export function sharesGroup(
  index: DatasetIndex,
  leftId: string,
  rightId: string,
): boolean {
  const left = index.groupsById.get(leftId) ?? [];
  const right = new Set(index.groupsById.get(rightId) ?? []);
  return left.some((group) => right.has(group));
}

export function groupConflicts(
  index: DatasetIndex,
  visible: readonly string[],
): Set<string> {
  const conflicts = new Set<string>();
  for (const id of visible) {
    for (const group of index.groupsById.get(id) ?? []) {
      for (const member of index.membersByGroup.get(group) ?? []) conflicts.add(member);
    }
  }
  return conflicts;
}

/** Допустимые события по rank: вне запрета и без общих групп с видимыми. */
export function allowedIds(
  index: DatasetIndex,
  banned: ReadonlySet<string>,
  visible: readonly string[],
): string[] {
  const conflicts = groupConflicts(index, visible);
  return index.events
    .filter((event) => !banned.has(event.id) && !conflicts.has(event.id))
    .map((event) => event.id);
}

/** Резерв §1.1: события без групп, первыми по rank. */
export function reserveIds(
  index: DatasetIndex,
  banned: ReadonlySet<string>,
  visible: readonly string[],
): string[] {
  const conflicts = groupConflicts(index, visible);
  return index.events
    .filter(
      (event) =>
        event.groups.length === 0 &&
        !banned.has(event.id) &&
        !conflicts.has(event.id),
    )
    .map((event) => event.id);
}

/**
 * Один ID из допустимых. Первые шесть кандидатов берут минимально использованные
 * (ничья решается u), кандидаты 7–12 равномерны по всем допустимым.
 */
export function pickAllowed(
  allowed: readonly string[],
  history: QuestionHistory,
  random: SeededRandom,
  uniform: boolean,
): string | null {
  if (allowed.length === 0) return null;
  if (uniform) {
    return allowed[Math.floor(random.nextUnit() * allowed.length)] ?? null;
  }
  let minimum = Number.POSITIVE_INFINITY;
  for (const id of allowed) minimum = Math.min(minimum, history.usageOf(id));
  const pool = allowed.filter((id) => history.usageOf(id) === minimum);
  return pool[Math.floor(random.nextUnit() * pool.length)] ?? null;
}

export function pairKey(left: string, right: string): string {
  return left < right
    ? `${left}${ID_SEPARATOR}${right}`
    : `${right}${ID_SEPARATOR}${left}`;
}

export function unorderedPairs(ids: readonly string[]): string[] {
  const pairs: string[] = [];
  for (let left = 0; left < ids.length; left += 1) {
    for (let right = left + 1; right < ids.length; right += 1) {
      pairs.push(pairKey(ids[left], ids[right]));
    }
  }
  return pairs;
}

export function setKeyOf(ids: readonly string[]): string {
  return [...ids].sort().join(ID_SEPARATOR);
}

/** Позиция верного ответа для пары: 1, если левая карточка раньше по rank. */
export function rankOrderPosition(
  index: DatasetIndex,
  left: string,
  right: string,
): number {
  return rankOf(index, left) < rankOf(index, right) ? 1 : 2;
}

export interface PositionLookup {
  /** Ключ режима и числа позиций, например `compare:2`. */
  key: string;
  /** Позиция ответа, с 1. */
  value: number;
}

export interface CandidateShow {
  /** Порядок карточек, как он раскрывается игроку. */
  ids: readonly string[];
  positions?: readonly PositionLookup[];
}

export interface Candidate<T> {
  value: T;
  /** Полный набор ID вопроса без учёта показа. */
  ids: readonly string[];
  /** Показы вопроса в порядке разбора. */
  shows: readonly CandidateShow[];
  /** Заново вводимые ID в порядке режима. */
  newIds: readonly string[];
}

/**
 * История партии для штрафов §1.1: частоты ID, последние наборы, пары
 * разборов и ответы по позициям. Хранит данные, не функции.
 */
export class QuestionHistory {
  private readonly usage = new Map<string, number>();
  private readonly answerCounts = new Map<string, number>();
  private readonly recentSets: string[][] = [];
  private readonly recentPairs: Array<Set<string>> = [];
  private readonly recentIds: Array<Set<string>> = [];

  usageOf(id: string): number {
    return this.usage.get(id) ?? 0;
  }

  /** Лексикографический штраф: меньше лучше, пять компонент §1.1. */
  penalty(candidate: Pick<Candidate<unknown>, 'ids' | 'shows' | 'newIds'>): number[] {
    const setKey = setKeyOf(candidate.ids);
    const repeatedSets = this.recentSets.filter(
      (set) => set.join(ID_SEPARATOR) === setKey,
    ).length;

    const pairs = new Set<string>();
    for (const show of candidate.shows) {
      for (const pair of unorderedPairs(show.ids)) pairs.add(pair);
    }
    let repeatedPairs = 0;
    for (const past of this.recentPairs) {
      for (const pair of past) if (pairs.has(pair)) repeatedPairs += 1;
    }

    const recentIds = new Set<string>();
    for (const ids of this.recentIds) for (const id of ids) recentIds.add(id);
    const repeatedIds = candidate.newIds.filter((id) => recentIds.has(id)).length;
    const frequency = candidate.newIds.reduce(
      (sum, id) => sum + this.usageOf(id),
      0,
    );

    let answers = 0;
    for (const show of candidate.shows) {
      for (const position of show.positions ?? []) {
        answers += this.answerCounts.get(`${position.key}:${position.value}`) ?? 0;
      }
    }
    return [repeatedSets, repeatedPairs, repeatedIds, frequency, answers];
  }

  /** Обновляет историю только для победившего кандидата. */
  record(candidate: Pick<Candidate<unknown>, 'ids' | 'shows'>): void {
    for (const id of new Set(candidate.ids)) {
      this.usage.set(id, this.usageOf(id) + 1);
    }

    this.recentSets.push([...candidate.ids].sort());
    if (this.recentSets.length > RECENT_SETS) this.recentSets.shift();

    const pairs = new Set<string>();
    for (const show of candidate.shows) {
      for (const pair of unorderedPairs(show.ids)) pairs.add(pair);
    }
    this.recentPairs.push(pairs);
    if (this.recentPairs.length > RECENT_SHOWS) this.recentPairs.shift();

    this.recentIds.push(new Set(candidate.ids));
    if (this.recentIds.length > RECENT_SHOWS) this.recentIds.shift();

    for (const show of candidate.shows) {
      for (const position of show.positions ?? []) {
        const key = `${position.key}:${position.value}`;
        this.answerCounts.set(key, (this.answerCounts.get(key) ?? 0) + 1);
      }
    }
  }

  /** Копия для отдельной временной истории внутри кандидата line. */
  clone(): QuestionHistory {
    const copy = new QuestionHistory();
    for (const [key, value] of this.usage) copy.usage.set(key, value);
    for (const [key, value] of this.answerCounts) copy.answerCounts.set(key, value);
    copy.recentSets.push(...this.recentSets.map((set) => [...set]));
    copy.recentPairs.push(...this.recentPairs.map((set) => new Set(set)));
    copy.recentIds.push(...this.recentIds.map((set) => new Set(set)));
    return copy;
  }
}

export function addPenalties(left: readonly number[], right: readonly number[]): number[] {
  return left.map((value, index) => value + (right[index] ?? 0));
}

function compareKeys(left: readonly number[], right: readonly number[]): number {
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** Минимум по лексикографическому ключу; при равенстве остаётся первый. */
export function selectMin<T>(
  items: readonly T[],
  keyOf: (item: T, index: number) => readonly number[],
): T | null {
  let best: T | null = null;
  let bestKey: readonly number[] | null = null;
  items.forEach((item, index) => {
    const key = keyOf(item, index);
    if (bestKey === null || compareKeys(key, bestKey) < 0) {
      best = item;
      bestKey = key;
    }
  });
  return best;
}
