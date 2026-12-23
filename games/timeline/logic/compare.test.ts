import { describe, expect, it } from 'vitest';

import { QuestionHistory, indexDataset } from './candidates';
import { buildCompareQuestions } from './compare';
import { createMatch, reduce } from './match';
import { createSeededRandom } from './random';
import type { CompareQuestion, Config, Dataset, Plan } from './types';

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

function generate(count = 6, seed = 5): CompareQuestion[] {
  const questions = buildCompareQuestions({
    count,
    index,
    random: createSeededRandom(seed),
    history: new QuestionHistory(),
  });
  expect(questions).not.toBeNull();
  return questions as CompareQuestion[];
}

function rankOf(eventId: string): number {
  return dataset.events.find((event) => event.id === eventId)!.rank;
}

function correctPick(left: string, right: string): number {
  return rankOf(left) < rankOf(right) ? 1 : 2;
}

describe('compare · series branches', () => {
  it('keeps every possible chain up to five pairs unique with both pairs valid', () => {
    const questions = generate(8);
    for (let start = 0; start < questions.length; start += 1) {
      const maximum = Math.min(5, questions.length - start);
      for (let length = 1; length <= maximum; length += 1) {
        const chain = [questions[start].left, questions[start].right];
        for (let step = 1; step < length; step += 1) chain.push(questions[start + step].right);
        expect(new Set(chain).size, `start ${start} length ${length}`).toBe(chain.length);
        for (let step = 0; step < length; step += 1) {
          const question = questions[start + step];
          expect(question.left).not.toBe(question.right);
          if (step > 0) {
            expect(questions[start + step - 1].right).not.toBe(question.right);
          }
        }
      }
    }
  });

  it('is deterministic for one seed and changes with another', () => {
    expect(generate(6, 5)).toEqual(generate(6, 5));
    expect(generate(6, 5)).not.toEqual(generate(6, 6));
  });

  it('returns NO_PLAN when the reserve is exhausted', () => {
    const tiny: Dataset = { ...dataset, events: dataset.events.slice(0, 2) };
    const result = buildCompareQuestions({
      count: 3,
      index: indexDataset(tiny),
      random: createSeededRandom(0),
      history: new QuestionHistory(),
    });
    expect(result).toBeNull();
  });
});

describe('compare · match branches', () => {
  it('carries the second card on CONTINUE and starts fresh after PASS', () => {
    const questions = generate(3, 5);
    const config: Config = {
      slug: 'jesus',
      version: 1,
      names: ['A', 'B'],
      limit: null,
      seconds: null,
      blocks: [{ mode: 'compare', count: 3, speed: false }],
    };
    const plan: Plan = {
      generatorVersion: 1,
      seed: 5,
      blocks: [{ mode: 'compare', questions }],
    };
    const context = { config, dataset, plan };
    let state = createMatch(config, dataset, plan, 'match-compare');
    const act = (partial: Record<string, unknown> & { type: 'OPEN' | 'PICK' | 'CONTINUE' | 'PASS' }) =>
      ({ ...partial, matchId: state.matchId, revision: state.revision }) as never;

    state = reduce(state, act({ type: 'OPEN', at: 0 }), context).state;
    state = reduce(
      state,
      act({ type: 'PICK', pick: correctPick(questions[0].left, questions[0].right), at: 0 }),
      context,
    ).state;
    expect(state.stage).toBe('decision');

    state = reduce(state, act({ type: 'CONTINUE', at: 0 }), context).state;
    expect(state.carryEventId).toBe(questions[0].right);

    state = reduce(state, act({ type: 'OPEN', at: 0 }), context).state;
    state = reduce(
      state,
      act({ type: 'PICK', pick: correctPick(questions[0].right, questions[1].right), at: 0 }),
      context,
    ).state;
    expect(state.stage).toBe('decision');

    state = reduce(state, act({ type: 'PASS', at: 0 }), context).state;
    expect(state.carryEventId).toBeNull();
    expect(state.teamIndex).toBe(1);
  });
});
