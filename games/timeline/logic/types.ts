/**
 * Чистые типы движка Timeline: без React, DOM, БД, таймеров среды и Math.random.
 * Контракт §1.1 задаёт состав Config, Plan, State и результата вопроса.
 */

export const MODES = ['compare', 'line', 'restore', 'repair', 'insert'] as const;
export type Mode = (typeof MODES)[number];

export const ERROR_LIMITS = [1, 3, 5] as const;
export type ErrorLimit = (typeof ERROR_LIMITS)[number] | null;

export const SECONDS_LIMITS = [10, 15, 30, 45, 60] as const;
export type SecondsLimit = (typeof SECONDS_LIMITS)[number] | null;

/** Пятисекундный отсчёт перехода между блоками, §1.2. */
export const TRANSITION_MS = 5000;

export interface BlockConfig {
  mode: Mode;
  count: number;
  speed: boolean;
}

export interface Config {
  slug: string;
  version: number;
  names: string[];
  limit: ErrorLimit;
  seconds: SecondsLimit;
  blocks: BlockConfig[];
}

export interface DatasetEvent {
  id: string;
  title: string;
  rank: number;
  reference: string;
  groups: string[];
}

export interface Dataset {
  slug: string;
  version: number;
  events: DatasetEvent[];
}

export interface CompareQuestion {
  mode: 'compare';
  left: string;
  right: string;
}

export interface LineQuestion {
  mode: 'line';
  line: string[];
  card: string;
}

export interface RestoreQuestion {
  mode: 'restore';
  events: string[];
}

export interface RepairQuestion {
  mode: 'repair';
  events: string[];
  target: string;
}

export interface InsertQuestion {
  mode: 'insert';
  line: string[];
  card: string;
}

export type Question =
  | CompareQuestion
  | LineQuestion
  | RestoreQuestion
  | RepairQuestion
  | InsertQuestion;

export interface PlanBlock {
  mode: Mode;
  questions: Question[];
}

export interface Plan {
  generatorVersion: 1;
  seed: number;
  blocks: PlanBlock[];
}

/** Неизменяемые входы одной партии, передаются в reduce отдельно от State. */
export interface MatchContext {
  config: Config;
  dataset: Dataset;
  plan: Plan;
}

export type Stage =
  | 'ready'
  | 'ask'
  | 'confirm'
  | 'decision'
  | 'review'
  | 'transition'
  | 'finished';

export interface TeamState {
  score: number;
  errors: number;
}

/** Карточка текущей линии с владельцем очков, §1.3. */
export interface LineCard {
  eventId: string;
  ownerTeamIndex: number | null;
}

export interface CompareChoice {
  mode: 'compare';
  eventId: string;
}

export interface LineChoice {
  mode: 'line';
  position: number;
}

export interface InsertChoice {
  mode: 'insert';
  position: number;
}

export interface RestoreChoice {
  mode: 'restore';
  eventIds: string[];
}

export interface RepairTargetChoice {
  mode: 'repair';
  stage: 1;
  eventId: string;
}

export interface RepairPositionChoice {
  mode: 'repair';
  stage: 2;
  position: number;
}

export type Choice =
  | CompareChoice
  | LineChoice
  | InsertChoice
  | RestoreChoice
  | RepairTargetChoice
  | RepairPositionChoice;

export type ResultReason = 'correct' | 'wrong' | 'timeout';

export interface QuestionResult {
  blockIndex: number;
  questionIndex: number;
  teamIndex: number;
  mode: Mode;
  choice: Choice | null;
  answer: Choice;
  base: number;
  bonus: number;
  /** Уже начисленные очки первого этапа repair. */
  firstStage: number;
  reason: ResultReason;
  transferApplied: boolean;
}

export type PauseReason = 'manual' | 'hidden' | 'dialog' | 'restore';

export interface PauseState {
  reason: PauseReason;
}

/**
 * Ввод пользователя: только номер выбора. Данные вопроса и линии берутся
 * из контракта партии, а не из действия.
 */
export interface PickInput {
  pick: number;
  stage: Stage;
  repairStage: 1 | 2;
  choice: Choice | null;
  carryEventId: string | null;
}

export type PickResolution =
  | { ok: true; choice: Choice; needsConfirm: boolean }
  | { ok: false };

export type LogKind =
  | 'open'
  | 'pick'
  | 'undo'
  | 'clear'
  | 'confirm'
  | 'continue'
  | 'pass'
  | 'next'
  | 'timeout'
  | 'auto-next'
  | 'stage-one';

/**
 * Компактная история принятых игровых действий для снимка: для незавершённого
 * вопроса хранится только финальное состояние ввода и накопленное активное время.
 */
export interface LogEntry {
  blockIndex: number;
  questionIndex: number;
  phase: 'question' | 'transition';
  kind: LogKind;
  choice: Choice | null;
  activeMs: number;
}

export interface State {
  matchId: string;
  revision: number;
  blockIndex: number;
  questionIndex: number;
  teamIndex: number;
  turn: number;
  teams: TeamState[];
  /** Длина текущей серии верных ответов compare, 0–5. */
  series: number;
  line: LineCard[];
  /** Вторая карточка пары для продолжения серии compare. */
  carryEventId: string | null;
  stage: Stage;
  choice: Choice | null;
  remainingMs: number | null;
  /** Отметка монотонного времени; в снимок не попадает. */
  clockStartedAt: number | null;
  transitionRemainingMs: number | null;
  transitionStartedAt: number | null;
  repairStage: 1 | 2;
  /** Активное время первого этапа repair, мс. */
  repairCostMs: number;
  /** Начисленные очки первого этапа repair. */
  repairCredited: number;
  lastResult: QuestionResult | null;
  history: QuestionResult[];
  log: LogEntry[];
  transferApplied: boolean;
  paused: PauseState | null;
  winners: number[] | null;
  finishedReason: 'score' | 'last-team' | null;
}

export interface EffectsPreferences {
  sound: boolean;
  visuals: boolean;
}

export interface Effects {
  accepted: boolean;
  sound: 'correct' | 'wrong' | 'timeout' | null;
  turnTransferred: boolean;
  transition: boolean;
  finished: boolean;
}

export interface ActionTarget {
  matchId: string;
  revision: number;
  at: number;
}

export type Action =
  | ({ type: 'OPEN' } & ActionTarget)
  | ({ type: 'PICK'; pick: number } & ActionTarget)
  | ({ type: 'CONFIRM' } & ActionTarget)
  | ({ type: 'UNDO' } & ActionTarget)
  | ({ type: 'CLEAR' } & ActionTarget)
  | ({ type: 'TICK' } & ActionTarget)
  | ({ type: 'CONTINUE' } & ActionTarget)
  | ({ type: 'PASS' } & ActionTarget)
  | ({ type: 'NEXT' } & ActionTarget)
  | ({ type: 'PAUSE'; reason: PauseReason } & ActionTarget)
  | ({ type: 'RESUME' } & ActionTarget);

export interface ReduceResult {
  state: State;
  effects: Effects;
}

export const NO_EFFECTS: Effects = {
  accepted: false,
  sound: null,
  turnTransferred: false,
  transition: false,
  finished: false,
};

export interface StartMatchInput {
  config: Config;
  dataset: Dataset;
  plan: Plan;
  matchId: string;
}
