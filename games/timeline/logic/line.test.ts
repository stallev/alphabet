import { describe, expect, it } from 'vitest';

import { QuestionHistory, indexDataset } from './candidates';
import { buildLineQuestions, linePosition, segmentSizes } from './line';
import { createMatch, reduce } from './match';
import { createSeededRandom } from './random';
import type { Config, Dataset, LineQuestion, Plan } from './types';

const dataset: Dataset = {
  slug: 'jesus',
  version: 1,
  events: Array.from({ length: 12 }, (_, index) => ({
    id: `e${index + 1}`,
    title: `Event ${index + 1}`,
    rank: index + 1,
    reference: `r${index + 1}`,
    groups: [],
  })),
};
const index = indexDataset(dataset);
const rankOf = (eventId: string): number => Number(eventId.slice(1));

function generate(count: number, seed = 42): LineQuestion[] {
  const questions = buildLineQuestions({
    count,
    index,
    random: createSeededRandom(seed),
    history: new QuestionHistory(),
  });
  expect(questions).not.toBeNull();
  return questions as LineQuestion[];
}

describe('line · segments', () => {
  it('splits ten questions into 4+4+2 without an empty tail', () => {
    expect(segmentSizes(10)).toEqual([4, 4, 2]);
    expect(segmentSizes(1)).toEqual([1]);
    expect(segmentSizes(5)).toEqual([4, 1]);
    expect(segmentSizes(99)).toHaveLength(25);
  });

  it('grows the sorted line by one card inside each segment', () => {
    const questions = generate(10);
    expect(questions).toHaveLength(10);
    let cursor = 0;
    for (const size of segmentSizes(10)) {
      for (let step = 0; step < size; step += 1) {
        const question = questions[cursor];
        cursor += 1;
        expect(question.line).toHaveLength(step + 2);
        expect(question.line).toEqual(
          [...question.line].sort((left, right) => rankOf(left) - rankOf(right)),
        );
        expect(question.line).not.toContain(question.card);
        if (step === 0) {
          expect(question.line).toHaveLength(2);
        } else {
          const previous = questions[cursor - 2];
          expect(question.line).toEqual(
            [...previous.line, previous.card].sort(
              (left, right) => rankOf(left) - rankOf(right),
            ),
          );
        }
      }
    }
  });

  it('offers the first and the last insertion positions', () => {
    const before = ['e2', 'e5', 'e7'];
    expect(linePosition(before, 'e1', rankOf)).toBe(1);
    expect(linePosition(before, 'e9', rankOf)).toBe(before.length + 1);
    expect(linePosition(before, 'e6', rankOf)).toBe(3);
  });

  it('is deterministic', () => {
    expect(generate(6, 7)).toEqual(generate(6, 7));
  });

  it('returns NO_PLAN when the reserve cannot fill a segment', () => {
    const tiny: Dataset = { ...dataset, events: dataset.events.slice(0, 5) };
    const result = buildLineQuestions({
      count: 4,
      index: indexDataset(tiny),
      random: createSeededRandom(0),
      history: new QuestionHistory(),
    });
    expect(result).toBeNull();
  });
});

describe('line · match error', () => {
  it('inserts a wrong answer in rank order without an owner', () => {
    const question = generate(1, 3)[0];
    const config: Config = {
      slug: 'jesus',
      version: 1,
      names: ['A', 'B'],
      limit: null,
      seconds: null,
      blocks: [{ mode: 'line', count: 1, speed: false }],
    };
    const plan: Plan = {
      generatorVersion: 1,
      seed: 3,
      blocks: [{ mode: 'line', questions: [question] }],
    };
    const context = { config, dataset, plan };
    let state = createMatch(config, dataset, plan, 'match-line');
    const act = (partial: Record<string, unknown> & { type: 'OPEN' | 'PICK' | 'CONFIRM' }) =>
      ({ ...partial, matchId: state.matchId, revision: state.revision }) as never;

    state = reduce(state, act({ type: 'OPEN', at: 0 }), context).state;
    const correct = linePosition(question.line, question.card, rankOf);
    const wrong = correct === 1 ? 2 : 1;
    state = reduce(state, act({ type: 'PICK', pick: wrong, at: 0 }), context).state;
    state = reduce(state, act({ type: 'CONFIRM', at: 0 }), context).state;

    expect(state.lastResult?.reason).toBe('wrong');
    expect(state.line.map((card) => card.eventId)).toEqual(
      [...question.line, question.card].sort((left, right) => rankOf(left) - rankOf(right)),
    );
    expect(
      state.line.find((card) => card.eventId === question.card)?.ownerTeamIndex,
    ).toBeNull();
  });
});
