import { z } from 'zod';

import {
  MODES,
  TRANSITION_MS,
  type Config,
  type Dataset,
  type EffectsPreferences,
  type Plan,
  type State,
} from '../logic/types';
import { configSchema } from './config';

/**
 * Формат снимка партии Timeline, §1.3 клиента.
 * Снимок сериализуемый: только данные, без функций и отметок монотонного времени.
 */

export const SNAPSHOT_SCHEMA_VERSION = 1;
export const SNAPSHOT_STORAGE_KEY = 'circle.timeline.match.v1';
export const MAX_SNAPSHOT_BYTES = 2 * 1024 * 1024;

/** Восстановление запрещено на финале и неизвестных стадиях, §1.3 клиента. */
export const RESTORABLE_STAGES = [
  'ready',
  'ask',
  'confirm',
  'decision',
  'review',
  'transition',
] as const;

export const datasetEventSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  rank: z.number().int().positive(),
  reference: z.string().min(1),
  groups: z.array(z.string()),
});

export const snapshotDatasetSchema = z.strictObject({
  slug: z.string().min(1),
  version: z.number().int().positive(),
  events: z.array(datasetEventSchema),
});

export const compareQuestionSchema = z.strictObject({
  mode: z.literal('compare'),
  left: z.string().min(1),
  right: z.string().min(1),
});

export const lineQuestionSchema = z.strictObject({
  mode: z.literal('line'),
  line: z.array(z.string().min(1)),
  card: z.string().min(1),
});

export const restoreQuestionSchema = z.strictObject({
  mode: z.literal('restore'),
  events: z.array(z.string().min(1)),
});

export const repairQuestionSchema = z.strictObject({
  mode: z.literal('repair'),
  events: z.array(z.string().min(1)),
  target: z.string().min(1),
});

export const insertQuestionSchema = z.strictObject({
  mode: z.literal('insert'),
  line: z.array(z.string().min(1)),
  card: z.string().min(1),
});

export const questionSchema = z.discriminatedUnion('mode', [
  compareQuestionSchema,
  lineQuestionSchema,
  restoreQuestionSchema,
  repairQuestionSchema,
  insertQuestionSchema,
]);

export const planBlockSchema = z.strictObject({
  mode: z.enum(MODES),
  questions: z.array(questionSchema).min(1),
});

export const planSchema = z
  .strictObject({
    generatorVersion: z.literal(1),
    seed: z.number().int().min(0).max(4_294_967_295),
    blocks: z.array(planBlockSchema).min(1).max(5),
  })
  .superRefine((plan, ctx) => {
    plan.blocks.forEach((block, blockIndex) => {
      block.questions.forEach((question, questionIndex) => {
        if (question.mode !== block.mode) {
          ctx.addIssue({
            code: 'custom',
            message: 'PLAN_MODE_MISMATCH',
            path: ['blocks', blockIndex, 'questions', questionIndex],
          });
        }
      });
    });
  });

export const compareChoiceSchema = z.strictObject({
  mode: z.literal('compare'),
  eventId: z.string().min(1),
});

export const lineChoiceSchema = z.strictObject({
  mode: z.literal('line'),
  position: z.number().int().positive(),
});

export const insertChoiceSchema = z.strictObject({
  mode: z.literal('insert'),
  position: z.number().int().positive(),
});

export const restoreChoiceSchema = z.strictObject({
  mode: z.literal('restore'),
  eventIds: z.array(z.string().min(1)),
});

export const repairTargetChoiceSchema = z.strictObject({
  mode: z.literal('repair'),
  stage: z.literal(1),
  eventId: z.string().min(1),
});

export const repairPositionChoiceSchema = z.strictObject({
  mode: z.literal('repair'),
  stage: z.literal(2),
  position: z.number().int().positive(),
});

export const choiceSchema = z.union([
  compareChoiceSchema,
  lineChoiceSchema,
  insertChoiceSchema,
  restoreChoiceSchema,
  repairTargetChoiceSchema,
  repairPositionChoiceSchema,
]);

export const questionResultSchema = z.strictObject({
  blockIndex: z.number().int().nonnegative(),
  questionIndex: z.number().int().nonnegative(),
  teamIndex: z.number().int().nonnegative(),
  mode: z.enum(MODES),
  choice: choiceSchema.nullable(),
  answer: choiceSchema,
  base: z.number().int().nonnegative(),
  bonus: z.number().int().nonnegative(),
  firstStage: z.number().int().nonnegative(),
  reason: z.enum(['correct', 'wrong', 'timeout']),
  transferApplied: z.boolean(),
});

export const LOG_KINDS = [
  'open',
  'pick',
  'undo',
  'clear',
  'confirm',
  'continue',
  'pass',
  'next',
  'timeout',
  'auto-next',
  'stage-one',
] as const;

export const logEntrySchema = z.strictObject({
  blockIndex: z.number().int().nonnegative(),
  questionIndex: z.number().int().nonnegative(),
  phase: z.enum(['question', 'transition']),
  kind: z.enum(LOG_KINDS),
  choice: choiceSchema.nullable(),
  activeMs: z.number().nonnegative(),
});

export const snapshotStateSchema = z.strictObject({
  blockIndex: z.number().int().nonnegative(),
  questionIndex: z.number().int().nonnegative(),
  teamIndex: z.number().int().nonnegative(),
  turn: z.number().int().min(1),
  teams: z
    .array(
      z.strictObject({
        score: z.number().int().nonnegative(),
        errors: z.number().int().nonnegative(),
      }),
    )
    .min(2)
    .max(5),
  series: z.number().int().min(0).max(5),
  line: z.array(
    z.strictObject({
      eventId: z.string().min(1),
      ownerTeamIndex: z.number().int().nonnegative().nullable(),
    }),
  ),
  carryEventId: z.string().min(1).nullable(),
  stage: z.enum(RESTORABLE_STAGES),
  choice: choiceSchema.nullable(),
  remainingMs: z.number().nonnegative().nullable(),
  transitionRemainingMs: z.number().nonnegative().nullable(),
  repairStage: z.union([z.literal(1), z.literal(2)]),
  repairCostMs: z.number().nonnegative(),
  repairCredited: z.number().int().nonnegative(),
  lastResult: questionResultSchema.nullable(),
  history: z.array(questionResultSchema),
  log: z.array(logEntrySchema),
  transferApplied: z.boolean(),
  paused: z
    .strictObject({ reason: z.enum(['manual', 'hidden', 'dialog', 'restore']) })
    .nullable(),
  winners: z.array(z.number().int().nonnegative()).nullable(),
  finishedReason: z.enum(['score', 'last-team']).nullable(),
  /** Активное время после последней записи журнала, применяется в конце replay. */
  elapsedSinceActionMs: z.number().nonnegative(),
});

export const effectsPreferencesSchema = z.strictObject({
  sound: z.boolean(),
  visuals: z.boolean(),
});

export const snapshotSchema = z
  .strictObject({
    schema: z.literal(SNAPSHOT_SCHEMA_VERSION),
    matchId: z.string().min(1),
    config: configSchema,
    effects: effectsPreferencesSchema,
    dataset: snapshotDatasetSchema,
    plan: planSchema,
    state: snapshotStateSchema,
  })
  .superRefine((snapshot, ctx) => {
    if (snapshot.dataset.slug !== snapshot.config.slug) {
      ctx.addIssue({ code: 'custom', message: 'DATASET_SLUG_MISMATCH', path: ['dataset', 'slug'] });
    }
    if (snapshot.dataset.version !== snapshot.config.version) {
      ctx.addIssue({
        code: 'custom',
        message: 'DATASET_VERSION_MISMATCH',
        path: ['dataset', 'version'],
      });
    }
    if (snapshot.plan.blocks.length !== snapshot.config.blocks.length) {
      ctx.addIssue({ code: 'custom', message: 'PLAN_BLOCK_COUNT', path: ['plan', 'blocks'] });
    }
    snapshot.plan.blocks.forEach((block, index) => {
      const configured = snapshot.config.blocks[index];
      if (configured && configured.mode !== block.mode) {
        ctx.addIssue({
          code: 'custom',
          message: 'PLAN_MODE_MISMATCH',
          path: ['plan', 'blocks', index, 'mode'],
        });
      }
      if (configured && block.questions.length !== configured.count) {
        ctx.addIssue({
          code: 'custom',
          message: 'PLAN_QUESTION_COUNT',
          path: ['plan', 'blocks', index, 'questions'],
        });
      }
    });
    if (snapshot.state.teams.length !== snapshot.config.names.length) {
      ctx.addIssue({ code: 'custom', message: 'TEAM_COUNT_MISMATCH', path: ['state', 'teams'] });
    }
  });

export type Snapshot = z.infer<typeof snapshotSchema>;
export type SnapshotState = z.infer<typeof snapshotStateSchema>;

export type SnapshotParseResult =
  | { ok: true; snapshot: Snapshot }
  | {
      ok: false;
      reason: 'too-large' | 'invalid-json' | 'invalid-schema';
      issues?: string[];
    };

function activeMsOf(
  state: State,
  limitMs: number | null,
): number {
  if (state.stage === 'transition') {
    return Math.max(0, TRANSITION_MS - (state.transitionRemainingMs ?? TRANSITION_MS));
  }
  if (limitMs === null || state.remainingMs === null) return 0;
  return Math.max(0, limitMs - state.remainingMs);
}

/**
 * Активное время после последней записи журнала. Для записи из другого
 * вопроса журнала отсчёт начинается заново, §1.3 клиента.
 */
export function elapsedSinceAction(
  state: State,
  limitMs: number | null,
): number {
  const last = state.log[state.log.length - 1];
  const active = activeMsOf(state, limitMs);
  if (!last) return active;
  const sameSegment =
    last.blockIndex === state.blockIndex &&
    last.questionIndex === state.questionIndex &&
    (state.stage === 'transition' ? last.phase === 'transition' : last.phase === 'question');
  return sameSegment ? Math.max(0, active - last.activeMs) : active;
}

/** Проекция живого состояния: отметки монотонного времени в снимок не входят. */
export function toSnapshotState(state: State, limitMs: number | null = null): SnapshotState {
  if (state.stage === 'finished') {
    throw new Error('timeline: finished match is not restorable');
  }
  return {
    blockIndex: state.blockIndex,
    questionIndex: state.questionIndex,
    teamIndex: state.teamIndex,
    turn: state.turn,
    teams: state.teams.map((team) => ({ score: team.score, errors: team.errors })),
    series: state.series,
    line: state.line.map((card) => ({
      eventId: card.eventId,
      ownerTeamIndex: card.ownerTeamIndex,
    })),
    carryEventId: state.carryEventId,
    stage: state.stage,
    choice: state.choice,
    remainingMs: state.remainingMs,
    transitionRemainingMs: state.transitionRemainingMs,
    repairStage: state.repairStage,
    repairCostMs: state.repairCostMs,
    repairCredited: state.repairCredited,
    lastResult: state.lastResult,
    history: state.history,
    log: state.log,
    transferApplied: state.transferApplied,
    paused: state.paused,
    winners: state.winners,
    finishedReason: state.finishedReason,
    elapsedSinceActionMs: elapsedSinceAction(state, limitMs),
  };
}

export interface CreateSnapshotInput {
  matchId: string;
  config: Config;
  effects: EffectsPreferences;
  dataset: Dataset;
  plan: Plan;
  state: State;
}

export function createSnapshot(input: CreateSnapshotInput): Snapshot {
  return {
    schema: SNAPSHOT_SCHEMA_VERSION,
    matchId: input.matchId,
    config: input.config,
    effects: input.effects,
    dataset: input.dataset,
    plan: input.plan,
    state: toSnapshotState(
      input.state,
      input.config.seconds === null ? null : input.config.seconds * 1000,
    ),
  };
}

export function serializeSnapshot(snapshot: Snapshot): string {
  return JSON.stringify(snapshot);
}

/** Размер и строгая схема проверяются до восстановления, §1.3 клиента. */
export function parseSnapshot(raw: string): SnapshotParseResult {
  const bytes = new TextEncoder().encode(raw).length;
  if (bytes > MAX_SNAPSHOT_BYTES) return { ok: false, reason: 'too-large' };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'invalid-json' };
  }
  const parsed = snapshotSchema.safeParse(value);
  if (!parsed.success) {
    return {
      ok: false,
      reason: 'invalid-schema',
      issues: parsed.error.issues.map((issue) => issue.message),
    };
  }
  return { ok: true, snapshot: parsed.data };
}
