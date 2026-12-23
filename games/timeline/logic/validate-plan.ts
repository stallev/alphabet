import { indexDataset, sharesGroup, type DatasetIndex } from './candidates';
import { isValidSeed } from './random';
import type {
  CompareQuestion,
  Config,
  Dataset,
  InsertQuestion,
  LineQuestion,
  Mode,
  Plan,
  RepairQuestion,
  RestoreQuestion,
} from './types';

/**
 * Независимый проход по готовому плану §1.3: форматы, ссылки на DTO,
 * порядок, единственность решения и непрерывность линии.
 */

export interface PlanValidationError {
  ok: false;
  mode: Mode;
  reason: string;
}

export type PlanValidation = { ok: true } | PlanValidationError;

function fail(mode: Mode, reason: string): PlanValidationError {
  return { ok: false, mode, reason };
}

/** Отрезки line: по четыре вопроса и остаток без пустого хвоста. */
function lineSegments(count: number): number[] {
  const sizes: number[] = [];
  let remaining = count;
  while (remaining > 0) {
    const size = Math.min(4, remaining);
    sizes.push(size);
    remaining -= size;
  }
  return sizes;
}

function rankOf(index: DatasetIndex, eventId: string): number {
  const event = index.byId.get(eventId);
  if (!event) throw new Error(`timeline: unknown event ${eventId}`);
  return event.rank;
}

function isAscending(ids: readonly string[], index: DatasetIndex): boolean {
  return ids.every(
    (id, position) =>
      position === 0 || rankOf(index, ids[position - 1]) < rankOf(index, id),
  );
}

function allKnown(ids: readonly string[], index: DatasetIndex): boolean {
  return ids.every((id) => index.byId.has(id));
}

function allDistinct(ids: readonly string[]): boolean {
  return new Set(ids).size === ids.length;
}

function pairwiseCompatible(ids: readonly string[], index: DatasetIndex): boolean {
  for (let left = 0; left < ids.length; left += 1) {
    for (let right = left + 1; right < ids.length; right += 1) {
      if (sharesGroup(index, ids[left], ids[right])) return false;
    }
  }
  return true;
}

function validateCompare(
  questions: readonly CompareQuestion[],
  index: DatasetIndex,
): PlanValidation {
  const mode: Mode = 'compare';
  for (let position = 0; position < questions.length; position += 1) {
    const question = questions[position];
    if (question.left === question.right) return fail(mode, 'COMPARE_SAME_CARD');
    if (!allKnown([question.left, question.right], index)) {
      return fail(mode, 'UNKNOWN_EVENT');
    }
    if (sharesGroup(index, question.left, question.right)) {
      return fail(mode, 'COMPARE_GROUP');
    }
    if (position > 0) {
      const previous = questions[position - 1];
      // §1.2: обе ветви и запреты для A и B.
      if (sharesGroup(index, previous.right, question.right)) {
        return fail(mode, 'CARRY_GROUP');
      }
      if (
        question.left === previous.left ||
        question.left === previous.right ||
        question.right === previous.left ||
        question.right === previous.right
      ) {
        return fail(mode, 'COMPARE_REPEAT');
      }
      const recentLefts = questions.slice(Math.max(0, position - 4), position).map((item) => item.left);
      const recentRights = questions.slice(Math.max(0, position - 4), position).map((item) => item.right);
      for (const banned of [...recentLefts, ...recentRights]) {
        if (banned === question.right) return fail(mode, 'BAN_LEFT');
      }
    }
  }

  // Каждая возможная серия 1…5 от каждой позиции: уникальная цепочка и обе пары.
  for (let start = 0; start < questions.length; start += 1) {
    const maximum = Math.min(5, questions.length - start);
    for (let length = 1; length <= maximum; length += 1) {
      const chain: string[] = [questions[start].left, questions[start].right];
      for (let step = 1; step < length; step += 1) {
        chain.push(questions[start + step].right);
      }
      if (!allDistinct(chain)) return fail(mode, 'SERIES_CHAIN');
      for (let step = 0; step < length; step += 1) {
        const question = questions[start + step];
        if (sharesGroup(index, question.left, question.right)) {
          return fail(mode, 'COMPARE_GROUP');
        }
        if (
          step > 0 &&
          sharesGroup(index, questions[start + step - 1].right, question.right)
        ) {
          return fail(mode, 'CARRY_GROUP');
        }
      }
    }
  }
  return { ok: true };
}

function validateLine(
  questions: readonly LineQuestion[],
  index: DatasetIndex,
): PlanValidation {
  const mode: Mode = 'line';
  let cursor = 0;
  for (const size of lineSegments(questions.length)) {
    let previousLine: string[] = [];
    let previousCard: string | null = null;
    for (let step = 0; step < size; step += 1) {
      const question = questions[cursor];
      cursor += 1;
      if (question.line.length !== step + 2) return fail(mode, 'LINE_LENGTH');
      if (!allKnown([...question.line, question.card], index)) {
        return fail(mode, 'UNKNOWN_EVENT');
      }
      if (!allDistinct([...question.line, question.card])) {
        return fail(mode, 'LINE_DUPLICATE');
      }
      if (!isAscending(question.line, index)) return fail(mode, 'LINE_ORDER');
      if (question.line.includes(question.card)) return fail(mode, 'LINE_TARGET');
      if (!pairwiseCompatible([...question.line, question.card], index)) {
        return fail(mode, 'LINE_GROUP');
      }
      if (step === 0) {
        if (question.line.length !== 2) return fail(mode, 'LINE_START');
      } else {
        const expected = [...previousLine, previousCard as string].sort(
          (left, right) => rankOf(index, left) - rankOf(index, right),
        );
        if (
          expected.length !== question.line.length ||
          expected.some((id, position) => id !== question.line[position])
        ) {
          return fail(mode, 'LINE_CONTINUITY');
        }
      }
      previousLine = [...question.line];
      previousCard = question.card;
    }
  }
  if (cursor !== questions.length) return fail(mode, 'LINE_COUNT');
  return { ok: true };
}

function validateRestore(
  questions: readonly RestoreQuestion[],
  index: DatasetIndex,
): PlanValidation {
  const mode: Mode = 'restore';
  for (const question of questions) {
    if (question.events.length !== 4) return fail(mode, 'RESTORE_SIZE');
    if (!allKnown(question.events, index)) return fail(mode, 'UNKNOWN_EVENT');
    if (!allDistinct(question.events)) return fail(mode, 'RESTORE_DUPLICATE');
    if (!pairwiseCompatible(question.events, index)) return fail(mode, 'RESTORE_GROUP');
    if (isAscending(question.events, index)) return fail(mode, 'RESTORE_ORDER');
  }
  return { ok: true };
}

function validateRepair(
  questions: readonly RepairQuestion[],
  index: DatasetIndex,
): PlanValidation {
  const mode: Mode = 'repair';
  for (const question of questions) {
    if (question.events.length !== 5) return fail(mode, 'REPAIR_SIZE');
    if (!allKnown([...question.events, question.target], index)) {
      return fail(mode, 'UNKNOWN_EVENT');
    }
    if (!question.events.includes(question.target)) return fail(mode, 'REPAIR_TARGET');
    if (!allDistinct(question.events)) return fail(mode, 'REPAIR_DUPLICATE');
    if (!pairwiseCompatible(question.events, index)) return fail(mode, 'REPAIR_GROUP');

    const source = question.events.indexOf(question.target) + 1;
    const remainder = question.events.filter((id) => id !== question.target);
    const destination =
      remainder.filter((id) => rankOf(index, id) < rankOf(index, question.target)).length + 1;

    let solution: { from: number; to: number } | null = null;
    for (let from = 1; from <= 5; from += 1) {
      for (let to = 1; to <= 5; to += 1) {
        const moved = question.events[from - 1];
        const shortened = question.events.filter((_, position) => position !== from - 1);
        const result = [
          ...shortened.slice(0, to - 1),
          moved,
          ...shortened.slice(to - 1),
        ];
        if (!isAscending(result, index)) continue;
        if (solution !== null) return fail(mode, 'REPAIR_NOT_UNIQUE');
        solution = { from, to };
      }
    }
    if (
      solution === null ||
      solution.from !== source ||
      solution.to !== destination
    ) {
      return fail(mode, 'REPAIR_NOT_UNIQUE');
    }
  }
  return { ok: true };
}

function validateInsert(
  questions: readonly InsertQuestion[],
  index: DatasetIndex,
): PlanValidation {
  const mode: Mode = 'insert';
  for (const question of questions) {
    if (question.line.length !== 4) return fail(mode, 'INSERT_SIZE');
    if (!allKnown([...question.line, question.card], index)) {
      return fail(mode, 'UNKNOWN_EVENT');
    }
    if (!allDistinct([...question.line, question.card])) {
      return fail(mode, 'INSERT_DUPLICATE');
    }
    if (!isAscending(question.line, index)) return fail(mode, 'INSERT_ORDER');
    if (question.line.includes(question.card)) return fail(mode, 'INSERT_TARGET');
    if (!pairwiseCompatible([...question.line, question.card], index)) {
      return fail(mode, 'INSERT_GROUP');
    }
  }
  return { ok: true };
}

export function validatePlan(
  config: Config,
  dataset: Dataset,
  plan: Plan,
): PlanValidation {
  const fallbackMode: Mode = config.blocks[0]?.mode ?? 'compare';
  if (plan.generatorVersion !== 1) return fail(fallbackMode, 'GENERATOR_VERSION');
  if (!isValidSeed(plan.seed)) return fail(fallbackMode, 'SEED');
  if (plan.blocks.length !== config.blocks.length) return fail(fallbackMode, 'BLOCK_COUNT');

  const index = indexDataset(dataset);
  for (let position = 0; position < plan.blocks.length; position += 1) {
    const block = plan.blocks[position];
    const configured = config.blocks[position];
    if (block.mode !== configured.mode) return fail(configured.mode, 'BLOCK_MODE');
    if (block.questions.length !== configured.count) {
      return fail(configured.mode, 'QUESTION_COUNT');
    }
    for (const question of block.questions) {
      if (question.mode !== block.mode) return fail(configured.mode, 'QUESTION_MODE');
    }
  }

  for (let position = 0; position < plan.blocks.length; position += 1) {
    const block = plan.blocks[position];
    switch (block.mode) {
      case 'compare': {
        const result = validateCompare(block.questions as CompareQuestion[], index);
        if (!result.ok) return result;
        break;
      }
      case 'line': {
        const result = validateLine(block.questions as LineQuestion[], index);
        if (!result.ok) return result;
        break;
      }
      case 'restore': {
        const result = validateRestore(block.questions as RestoreQuestion[], index);
        if (!result.ok) return result;
        break;
      }
      case 'repair': {
        const result = validateRepair(block.questions as RepairQuestion[], index);
        if (!result.ok) return result;
        break;
      }
      case 'insert': {
        const result = validateInsert(block.questions as InsertQuestion[], index);
        if (!result.ok) return result;
        break;
      }
    }
  }
  return { ok: true };
}
