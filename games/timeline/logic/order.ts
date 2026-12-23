import {
  allowedIds,
  pickAllowed,
  reserveIds,
  selectMin,
  type Candidate,
  type DatasetIndex,
  type QuestionHistory,
} from './candidates';
import type { SeededRandom } from './random';
import type { InsertQuestion, RepairQuestion, RestoreQuestion } from './types';

/**
 * Восстановление, исправление и вставка §1.2.
 * Набор карточек строится из 12 кандидатов, формат проверяется до выбора.
 */

export type OrderMode = 'restore' | 'repair' | 'insert';
export type OrderQuestion = RestoreQuestion | RepairQuestion | InsertQuestion;

export const ORDER_CARD_COUNT: Record<OrderMode, number> = {
  restore: 4,
  repair: 5,
  insert: 5,
};

export interface OrderGeneratorInput {
  index: DatasetIndex;
  random: SeededRandom;
  history: QuestionHistory;
}

type RankOf = (eventId: string) => number;

function rankFunction(index: DatasetIndex): RankOf {
  return (eventId) => {
    const event = index.byId.get(eventId);
    if (!event) throw new Error(`timeline: unknown event ${eventId}`);
    return event.rank;
  };
}

function isAscending(ids: readonly string[], rank: RankOf): boolean {
  return ids.every((id, index) => index === 0 || rank(ids[index - 1]) < rank(id));
}

function positionInLine(before: readonly string[], card: string, rank: RankOf): number {
  const cardRank = rank(card);
  return before.filter((id) => rank(id) < cardRank).length + 1;
}

/** Перебор всех переносов показа: единственное решение и только для target. */
export function repairSolution(
  shown: readonly string[],
  target: string,
  rank: RankOf,
): { source: number; destination: number } | null {
  const targetMoves: Array<{ source: number; destination: number }> = [];
  let otherMoves = 0;
  for (let source = 1; source <= shown.length; source += 1) {
    for (let destination = 1; destination <= shown.length; destination += 1) {
      const moved = shown[source - 1];
      const shortened = shown.filter((_, index) => index !== source - 1);
      const result = [
        ...shortened.slice(0, destination - 1),
        moved,
        ...shortened.slice(destination - 1),
      ];
      if (!isAscending(result, rank)) continue;
      if (moved === target) targetMoves.push({ source, destination });
      else otherMoves += 1;
    }
  }
  if (targetMoves.length !== 1 || otherMoves !== 0) return null;
  return targetMoves[0];
}

function formOrderQuestion(
  mode: OrderMode,
  ids: readonly string[],
  index: DatasetIndex,
  random: SeededRandom,
): Candidate<OrderQuestion> | null {
  const rank = rankFunction(index);
  const sorted = [...ids].sort((left, right) => rank(left) - rank(right));

  switch (mode) {
    case 'restore': {
      const shuffled = random.shuffle(ids);
      // §1.2: возрастающий показ циклически сдвинуть влево на один.
      const shown = isAscending(shuffled, rank)
        ? [...shuffled.slice(1), shuffled[0]]
        : shuffled;
      return {
        value: { mode: 'restore', events: shown },
        ids: sorted,
        shows: [{ ids: sorted }],
        newIds: shown,
      };
    }
    case 'repair': {
      const pairs: Array<{ source: number; destination: number }> = [];
      for (let source = 1; source <= sorted.length; source += 1) {
        for (let destination = 1; destination <= sorted.length; destination += 1) {
          if (Math.abs(source - destination) >= 2) {
            pairs.push({ source, destination });
          }
        }
      }
      const pair = pairs[Math.floor(random.nextUnit() * pairs.length)];
      const target = sorted[pair.destination - 1];
      const shortened = sorted.filter((_, position) => position !== pair.destination - 1);
      shortened.splice(pair.source - 1, 0, target);
      const shown = shortened;
      const solution = repairSolution(shown, target, rank);
      if (
        solution === null ||
        solution.source !== pair.source ||
        solution.destination !== pair.destination
      ) {
        return null;
      }
      return {
        value: { mode: 'repair', events: shown, target },
        ids: sorted,
        shows: [
          {
            ids: sorted,
            positions: [
              { key: 'repair:5', value: pair.source },
              { key: 'repair:5', value: pair.destination },
            ],
          },
        ],
        newIds: shown,
      };
    }
    case 'insert': {
      const target = ids[Math.floor(random.nextUnit() * ids.length)];
      const line = ids.filter((id) => id !== target).sort((left, right) => rank(left) - rank(right));
      return {
        value: { mode: 'insert', line, card: target },
        ids: sorted,
        shows: [
          {
            ids: sorted,
            positions: [{ key: 'insert:5', value: positionInLine(line, target, rank) }],
          },
        ],
        newIds: [target],
      };
    }
  }
}

function reserveWindows(
  index: DatasetIndex,
  cardCount: number,
): string[][] {
  const reserve = reserveIds(index, new Set(), []);
  const windows: string[][] = [];
  for (let start = 0; start + cardCount <= reserve.length; start += 1) {
    windows.push(reserve.slice(start, start + cardCount));
  }
  return windows;
}

export function buildOrderQuestion(
  mode: OrderMode,
  input: OrderGeneratorInput,
): OrderQuestion | null {
  const { index, random, history } = input;
  const cardCount = ORDER_CARD_COUNT[mode];

  const candidates: Array<Candidate<OrderQuestion> & { ordinal: number }> = [];
  for (let ordinal = 0; ordinal < 12; ordinal += 1) {
    const uniform = ordinal >= 6;
    const chosen: string[] = [];
    let dead = false;
    for (let slot = 0; slot < cardCount; slot += 1) {
      const banned = new Set(chosen);
      const allowed = allowedIds(index, banned, chosen);
      const id = pickAllowed(allowed, history, random, uniform);
      if (id === null) {
        dead = true;
        break;
      }
      chosen.push(id);
    }
    if (dead) continue;
    const formed = formOrderQuestion(mode, chosen, index, random);
    if (formed !== null) candidates.push({ ...formed, ordinal });
  }

  let best = selectMin(candidates, (candidate) => [
    ...history.penalty(candidate),
    candidate.ordinal,
  ]);
  if (best === null) {
    // §1.1: без кандидата первые подходящие по rank из резерва.
    for (const window of reserveWindows(index, cardCount)) {
      const formed = formOrderQuestion(mode, window, index, random);
      if (formed !== null) {
        best = { ...formed, ordinal: 12 };
        break;
      }
    }
  }
  if (best === null) return null;

  history.record(best);
  return best.value;
}
