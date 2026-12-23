import {
  CHRONOLOGY_GROUP_RULES,
  TIMELINE_EVENT_COUNTS,
  expandGroupIndices,
  orderIndices,
} from '@/games/timeline/data/chronology';
import { ORDERED_EXTERNAL_IDS } from '@/games/timeline/data/ordered-ids';
import { TIMELINE_VERSION, type TimelineSlug } from '@/games/timeline/validators/source';

import { QuestionHistory, indexDataset } from './candidates';
import { buildCompareQuestions } from './compare';
import { buildLineQuestions } from './line';
import { buildOrderQuestion } from './order';
import { createSeededRandom, isValidSeed } from './random';
import { validatePlan } from './validate-plan';
import type { Config, Dataset, Mode, Plan, PlanBlock, Question } from './types';

/**
 * Подготовка партии §1.1–§1.3: предпроверка входа, детерминированная
 * генерация по программе слева направо и независимая проверка плана.
 */

export interface PreparationError {
  ok: false;
  code: 'INVALID_DATA' | 'NO_PLAN';
  mode?: Mode;
}

/** Контракт §1.1: Plan | PreparationError. */
export type PreparationResult = Plan | PreparationError;

export function isPreparationError(
  result: PreparationResult,
): result is PreparationError {
  return 'ok' in result && result.ok === false;
}

function invalid(): PreparationError {
  return { ok: false, code: 'INVALID_DATA' };
}

function isTimelineSlug(slug: string): slug is TimelineSlug {
  return slug === 'jesus' || slug === 'acts';
}

const MODE_SET = new Set<Mode>(['compare', 'line', 'restore', 'repair', 'insert']);

function validConfigShape(config: Config): boolean {
  if (config.blocks.length < 1 || config.blocks.length > 5) return false;
  if (new Set(config.blocks.map((block) => block.mode)).size !== config.blocks.length) {
    return false;
  }
  for (const block of config.blocks) {
    if (!MODE_SET.has(block.mode)) return false;
    if (!Number.isInteger(block.count) || block.count < 1 || block.count > 99) return false;
  }
  if (config.names.length < 2 || config.names.length > 3) return false;
  if (![1, 3, 5, null].includes(config.limit)) return false;
  if (![10, 15, 30, 45, 60, null].includes(config.seconds)) return false;
  return true;
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, at) => value === right[at]);
}

function validateInput(
  config: Config,
  dataset: Dataset,
  seed: number,
): PreparationError | null {
  if (!isValidSeed(seed)) return invalid();
  if (!validConfigShape(config)) return invalid();
  if (config.slug !== dataset.slug || config.version !== dataset.version) {
    return invalid();
  }
  if (dataset.version !== TIMELINE_VERSION) return invalid();
  if (!isTimelineSlug(dataset.slug)) return invalid();

  const slug = dataset.slug;
  const expectedCount = TIMELINE_EVENT_COUNTS[slug];
  if (dataset.events.length !== expectedCount) return invalid();

  const ids = new Set<string>();
  const ranks = new Set<number>();
  for (const event of dataset.events) {
    if (event.title.trim().length === 0 || event.reference.trim().length === 0) {
      return invalid();
    }
    if (event.groups.length !== new Set(event.groups).size) return invalid();
    if (event.groups.some((group) => group.trim().length === 0)) return invalid();
    if (ids.has(event.id) || ranks.has(event.rank)) return invalid();
    ids.add(event.id);
    ranks.add(event.rank);
  }
  for (let rank = 1; rank <= expectedCount; rank += 1) {
    if (!ranks.has(rank)) return invalid();
  }

  // Таблица v1 из обоих JSON R05-CU1: только ID в игровом порядке.
  const ordered = ORDERED_EXTERNAL_IDS[slug];
  const byRank = [...dataset.events].sort((left, right) => left.rank - right.rank);
  // §1.2 данных: восстановить i из rank обратной перестановкой Acts.
  const gameOrder = orderIndices(
    slug,
    Array.from({ length: expectedCount }, (_, index) => index + 1),
  );
  const expandedGroups = CHRONOLOGY_GROUP_RULES[slug].map((rule) => ({
    id: rule.id,
    indices: new Set(expandGroupIndices(rule, slug)),
  }));
  for (const event of byRank) {
    if (ordered[event.rank - 1] !== event.id) return invalid();
    const sourceIndex = gameOrder[event.rank - 1];
    const expectedGroups = expandedGroups
      .filter((group) => group.indices.has(sourceIndex))
      .map((group) => group.id)
      .sort();
    const actualGroups = [...event.groups].sort();
    if (!sameStrings(expectedGroups, actualGroups)) return invalid();
  }

  const groupFree = dataset.events.filter((event) => event.groups.length === 0).length;
  const needsCompare = config.blocks.some((block) => block.mode === 'compare');
  if (groupFree < (needsCompare ? 10 : 6)) return invalid();

  return null;
}

function buildOrderBlock(
  mode: 'restore' | 'repair' | 'insert',
  count: number,
  index: ReturnType<typeof indexDataset>,
  random: ReturnType<typeof createSeededRandom>,
  history: QuestionHistory,
): Question[] | null {
  const questions: Question[] = [];
  for (let position = 0; position < count; position += 1) {
    const question = buildOrderQuestion(mode, { index, random, history });
    if (question === null) return null;
    questions.push(question);
  }
  return questions;
}

export function prepare(config: Config, dataset: Dataset, seed: number): PreparationResult {
  const invalidInput = validateInput(config, dataset, seed);
  if (invalidInput !== null) return invalidInput;

  const index = indexDataset(dataset);
  const random = createSeededRandom(seed);
  const history = new QuestionHistory();
  const blocks: PlanBlock[] = [];

  for (const block of config.blocks) {
    let questions: Question[] | null;
    switch (block.mode) {
      case 'compare':
        questions = buildCompareQuestions({ count: block.count, index, random, history });
        break;
      case 'line':
        questions = buildLineQuestions({ count: block.count, index, random, history });
        break;
      case 'restore':
      case 'repair':
      case 'insert':
        questions = buildOrderBlock(block.mode, block.count, index, random, history);
        break;
    }
    if (questions === null || questions.length !== block.count) {
      return { ok: false, code: 'NO_PLAN', mode: block.mode };
    }
    blocks.push({ mode: block.mode, questions });
  }

  const plan: Plan = { generatorVersion: 1, seed, blocks };
  const validation = validatePlan(config, dataset, plan);
  if (!validation.ok) {
    return { ok: false, code: 'NO_PLAN', mode: validation.mode };
  }
  return plan;
}
