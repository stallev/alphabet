import {
  allowedIds,
  pickAllowed,
  rankOrderPosition,
  reserveIds,
  selectMin,
  type Candidate,
  type CandidateShow,
  type DatasetIndex,
  type QuestionHistory,
} from './candidates';
import type { SeededRandom } from './random';
import type { CompareQuestion } from './types';

/**
 * Ветви сравнения §1.2: свежая пара [Aᵢ,Bᵢ] и перенос [Bᵢ₋₁,Bᵢ].
 * Оба показа должны быть допустимы, запреты для B и A разные.
 */

export interface CompareGeneratorInput {
  count: number;
  index: DatasetIndex;
  random: SeededRandom;
  history: QuestionHistory;
}

function compareShows(
  index: DatasetIndex,
  left: string,
  right: string,
  previousRight: string | null,
): CandidateShow[] {
  const shows: CandidateShow[] = [
    {
      ids: [left, right],
      positions: [{ key: 'compare:2', value: rankOrderPosition(index, left, right) }],
    },
  ];
  if (previousRight !== null) {
    shows.push({
      ids: [previousRight, right],
      positions: [
        { key: 'compare:2', value: rankOrderPosition(index, previousRight, right) },
      ],
    });
  }
  return shows;
}

function compareCandidate(
  index: DatasetIndex,
  left: string,
  right: string,
  previousRight: string | null,
  ordinal: number,
): Candidate<CompareQuestion> & { ordinal: number } {
  return {
    value: { mode: 'compare', left, right },
    ids: [left, right],
    shows: compareShows(index, left, right, previousRight),
    // §1.1: у compare порядок новых кандидатов B, A.
    newIds: [right, left],
    ordinal,
  };
}

export function buildCompareQuestions(
  input: CompareGeneratorInput,
): CompareQuestion[] | null {
  const { count, index, random, history } = input;
  const questions: CompareQuestion[] = [];
  const lefts: string[] = [];
  const rights: string[] = [];

  for (let position = 0; position < count; position += 1) {
    const previousRight = rights.length > 0 ? rights[rights.length - 1] : null;
    // §1.2: для Bᵢ исключить все A и B предыдущих четырёх позиций.
    const bannedForRight = new Set([
      ...lefts.slice(-4),
      ...rights.slice(-4),
    ]);
    const visibleForRight = previousRight === null ? [] : [previousRight];
    // §1.2: для Aᵢ исключить ID предыдущего показа обеих ветвей и Bᵢ.
    const previousLeft = lefts.length > 0 ? lefts[lefts.length - 1] : null;

    const candidates: Array<Candidate<CompareQuestion> & { ordinal: number }> = [];
    for (let ordinal = 0; ordinal < 12; ordinal += 1) {
      const uniform = ordinal >= 6;
      const rightAllowed = allowedIds(index, bannedForRight, visibleForRight);
      const right = pickAllowed(rightAllowed, history, random, uniform);
      if (right === null) continue;

      const bannedForLeft = new Set([
        ...(previousLeft === null ? [] : [previousLeft]),
        ...(previousRight === null ? [] : [previousRight]),
        right,
      ]);
      const leftAllowed = allowedIds(index, bannedForLeft, [right]);
      const left = pickAllowed(leftAllowed, history, random, uniform);
      if (left === null) continue;

      candidates.push(compareCandidate(index, left, right, previousRight, ordinal));
    }

    let best = selectMin(candidates, (candidate) => [
      ...history.penalty(candidate),
      candidate.ordinal,
    ]);
    if (best === null) {
      // §1.1: без кандидата первые подходящие по rank из резерва.
      const reserveRight = reserveIds(index, bannedForRight, visibleForRight)[0];
      if (reserveRight === undefined) return null;
      const bannedForLeft = new Set([
        ...(previousLeft === null ? [] : [previousLeft]),
        ...(previousRight === null ? [] : [previousRight]),
        reserveRight,
      ]);
      const reserveLeft = reserveIds(index, bannedForLeft, [reserveRight])[0];
      if (reserveLeft === undefined) return null;
      best = compareCandidate(index, reserveLeft, reserveRight, previousRight, 12);
    }

    questions.push(best.value);
    history.record(best);
    lefts.push(best.value.left);
    rights.push(best.value.right);
  }

  return questions;
}
