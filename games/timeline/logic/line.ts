import {
  addPenalties,
  allowedIds,
  pickAllowed,
  reserveIds,
  selectMin,
  type Candidate,
  type DatasetIndex,
  type QuestionHistory,
} from './candidates';
import type { SeededRandom } from './random';
import type { LineQuestion } from './types';

/**
 * Линия §1.2: отрезки по четыре вопроса, для k вставок k+2 карточек.
 * Первые две карточки линии упорядочены по rank, цель каждой вставки растёт.
 */

export interface LineGeneratorInput {
  count: number;
  index: DatasetIndex;
  random: SeededRandom;
  history: QuestionHistory;
}

interface LineStep {
  question: LineQuestion;
  candidate: Candidate<LineQuestion>;
}

interface LineSegmentCandidate {
  steps: LineStep[];
  penalty: number[];
  ordinal: number;
}

/** count → отрезки по 4 и остаток без пустого хвоста. */
export function segmentSizes(count: number): number[] {
  const sizes: number[] = [];
  let remaining = count;
  while (remaining > 0) {
    const size = Math.min(4, remaining);
    sizes.push(size);
    remaining -= size;
  }
  return sizes;
}

/** Позиция карточки в уже упорядоченной линии, с 1. */
export function linePosition(
  before: readonly string[],
  card: string,
  rankOf: (eventId: string) => number,
): number {
  const cardRank = rankOf(card);
  let smaller = 0;
  for (const id of before) if (rankOf(id) < cardRank) smaller += 1;
  return smaller + 1;
}

function buildSegmentCandidate(
  size: number,
  cards: readonly string[],
  index: DatasetIndex,
  history: QuestionHistory,
  ordinal: number,
): LineSegmentCandidate {
  const rank = (eventId: string) => {
    const event = index.byId.get(eventId);
    if (!event) throw new Error(`timeline: unknown event ${eventId}`);
    return event.rank;
  };
  const initial = [...cards.slice(0, 2)].sort((left, right) => rank(left) - rank(right));
  const targets = cards.slice(2);
  const prefix = [...initial];
  const simulated = history.clone();
  const steps: LineStep[] = [];
  let penalty = [0, 0, 0, 0, 0];

  for (let step = 0; step < size; step += 1) {
    const target = targets[step];
    const before = [...prefix].sort((left, right) => rank(left) - rank(right));
    const position = linePosition(before, target, rank);
    const showIds = [...before, target].sort((left, right) => rank(left) - rank(right));
    const candidate: Candidate<LineQuestion> = {
      value: { mode: 'line', line: before, card: target },
      ids: showIds,
      shows: [
        {
          ids: showIds,
          positions: [{ key: `line:${before.length + 1}`, value: position }],
        },
      ],
      newIds: [target],
    };
    penalty = addPenalties(penalty, simulated.penalty(candidate));
    simulated.record(candidate);
    prefix.push(target);
    steps.push({ question: candidate.value, candidate });
  }

  return { steps, penalty, ordinal };
}

export function buildLineQuestions(
  input: LineGeneratorInput,
): LineQuestion[] | null {
  const { count, index, random, history } = input;
  const questions: LineQuestion[] = [];

  for (const size of segmentSizes(count)) {
    const cardCount = size + 2;
    const candidates: LineSegmentCandidate[] = [];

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
      const shuffled = random.shuffle(chosen);
      candidates.push(
        buildSegmentCandidate(size, shuffled, index, history, ordinal),
      );
    }

    let best = selectMin(candidates, (candidate) => [
      ...candidate.penalty,
      candidate.ordinal,
    ]);
    if (best === null) {
      const reserve = reserveIds(index, new Set(), []).slice(0, cardCount);
      if (reserve.length < cardCount) return null;
      best = buildSegmentCandidate(
        size,
        random.shuffle(reserve),
        index,
        history,
        12,
      );
    }

    for (const step of best.steps) {
      history.record(step.candidate);
      questions.push(step.question);
    }
  }

  return questions;
}
