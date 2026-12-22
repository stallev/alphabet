import { elapsedOnClock, freezeClock, resumeClock, startClock, tickClock } from './clock';
import {
  compareBasePoints,
  insertBasePoints,
  lineBasePoints,
  repairSpeedBonus,
  repairStageOnePoints,
  repairStageTwoPoints,
  restoreBasePoints,
  speedBonus,
} from './scoring';
import { activeTeamIndices, nextActiveTeamIndex, resolveWinners } from './teams';
import {
  NO_EFFECTS,
  TRANSITION_MS,
  type Action,
  type Choice,
  type Config,
  type Dataset,
  type Effects,
  type ErrorLimit,
  type LineCard,
  type LogEntry,
  type LogKind,
  type MatchContext,
  type Mode,
  type Plan,
  type Question,
  type QuestionResult,
  type ReduceResult,
  type RepairQuestion,
  type ResultReason,
  type State,
  type TeamState,
} from './types';

/**
 * Автомат партии Timeline, §1.2–§1.4 движка.
 * reduce чистый: время приходит в действиях, случайность и I/O отсутствуют.
 */

const PROVISIONAL_KINDS: ReadonlySet<LogKind> = new Set([
  'open',
  'pick',
  'undo',
  'clear',
  'confirm',
]);

function reject(state: State): ReduceResult {
  return { state, effects: NO_EFFECTS };
}

function questionLimitMs(config: Config): number | null {
  return config.seconds === null ? null : config.seconds * 1000;
}

function blockSpeed(context: MatchContext, state: State): boolean {
  return context.config.blocks[state.blockIndex]?.speed ?? false;
}

function rankOf(dataset: Dataset, eventId: string): number {
  const event = dataset.events.find((item) => item.id === eventId);
  if (!event) throw new Error(`timeline: unknown event ${eventId}`);
  return event.rank;
}

function currentQuestion(state: State, context: MatchContext): Question {
  const question = context.plan.blocks[state.blockIndex]?.questions[state.questionIndex];
  if (!question) throw new Error('timeline: question index out of range');
  return question;
}

function blockQuestions(state: State, context: MatchContext): Question[] {
  return context.plan.blocks[state.blockIndex]?.questions ?? [];
}

function isLastQuestionInBlock(state: State, context: MatchContext): boolean {
  return state.questionIndex + 1 >= blockQuestions(state, context).length;
}

function isLastQuestionOfProgram(state: State, context: MatchContext): boolean {
  return (
    state.blockIndex + 1 >= context.plan.blocks.length &&
    isLastQuestionInBlock(state, context)
  );
}

function comparePair(
  state: State,
  context: MatchContext,
): { left: string; right: string } {
  const question = currentQuestion(state, context);
  if (question.mode !== 'compare') {
    throw new Error('timeline: compare pair requested in another mode');
  }
  return { left: state.carryEventId ?? question.left, right: question.right };
}

function insertionPosition(
  context: MatchContext,
  orderedIds: readonly string[],
  cardId: string,
): number {
  const cardRank = rankOf(context.dataset, cardId);
  let smaller = 0;
  for (const id of orderedIds) {
    if (rankOf(context.dataset, id) < cardRank) smaller += 1;
  }
  return smaller + 1;
}

function repairRemainder(
  question: RepairQuestion,
  context: MatchContext,
): string[] {
  return question.events
    .filter((eventId) => eventId !== question.target)
    .sort((left, right) => rankOf(context.dataset, left) - rankOf(context.dataset, right));
}

function insertCard(
  line: readonly LineCard[],
  eventId: string,
  position: number,
  ownerTeamIndex: number | null,
): LineCard[] {
  const index = Math.max(0, Math.min(position - 1, line.length));
  return [
    ...line.slice(0, index),
    { eventId, ownerTeamIndex },
    ...line.slice(index),
  ];
}

function sameOrder(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function creditTeam(teams: readonly TeamState[], teamIndex: number, points: number): TeamState[] {
  return teams.map((team, index) =>
    index === teamIndex ? { ...team, score: team.score + points } : { ...team },
  );
}

function transferTurn(
  input: { teams: TeamState[]; teamIndex: number; turn: number },
  limit: ErrorLimit,
): Pick<State, 'teamIndex' | 'turn' | 'series' | 'carryEventId'> | null {
  const nextTeam = nextActiveTeamIndex(input.teams, limit, input.teamIndex);
  if (nextTeam === null) return null;
  return {
    teamIndex: nextTeam,
    turn: input.turn + 1,
    series: 0,
    carryEventId: null,
  };
}

function isValidPick(pick: number, max: number): boolean {
  return Number.isInteger(pick) && pick >= 1 && pick <= max;
}

function activeMsOf(state: State, context: MatchContext): number {
  if (state.stage === 'transition') {
    return Math.max(0, TRANSITION_MS - (state.transitionRemainingMs ?? TRANSITION_MS));
  }
  const limit = questionLimitMs(context.config);
  if (limit === null || state.remainingMs === null) return 0;
  return Math.max(0, limit - state.remainingMs);
}

interface LogInput {
  kind: LogKind;
  choice?: Choice | null;
}

function appendLog(state: State, context: MatchContext, input: LogInput): LogEntry[] {
  const phase: LogEntry['phase'] = state.stage === 'transition' ? 'transition' : 'question';
  const entry: LogEntry = {
    blockIndex: state.blockIndex,
    questionIndex: state.questionIndex,
    phase,
    kind: input.kind,
    choice: input.choice !== undefined ? input.choice : state.choice,
    activeMs: activeMsOf(state, context),
  };
  const last = state.log[state.log.length - 1];
  if (
    last &&
    PROVISIONAL_KINDS.has(last.kind) &&
    PROVISIONAL_KINDS.has(entry.kind) &&
    last.blockIndex === entry.blockIndex &&
    last.questionIndex === entry.questionIndex &&
    last.phase === entry.phase
  ) {
    return [...state.log.slice(0, -1), entry];
  }
  return [...state.log, entry];
}

function accept(
  base: State,
  next: State,
  context: MatchContext,
  input: LogInput | null,
  effects: Partial<Effects> = {},
): ReduceResult {
  return {
    state: {
      ...next,
      log: input ? appendLog(base, context, input) : base.log,
      revision: base.revision + 1,
    },
    effects: { ...NO_EFFECTS, accepted: true, ...effects },
  };
}

export function createMatch(
  config: Config,
  dataset: Dataset,
  plan: Plan,
  matchId: string,
): State {
  void dataset;
  return {
    matchId,
    revision: 0,
    blockIndex: 0,
    questionIndex: 0,
    teamIndex: 0,
    turn: 1,
    teams: config.names.map(() => ({ score: 0, errors: 0 })),
    series: 0,
    line: [],
    carryEventId: null,
    stage: 'ready',
    choice: null,
    remainingMs: null,
    clockStartedAt: null,
    transitionRemainingMs: null,
    transitionStartedAt: null,
    repairStage: 1,
    repairCostMs: 0,
    repairCredited: 0,
    lastResult: null,
    history: [],
    log: [],
    transferApplied: false,
    paused: null,
    winners: null,
    finishedReason: null,
  };
}

export function reduce(state: State, action: Action, context: MatchContext): ReduceResult {
  if (action.matchId !== state.matchId || action.revision !== state.revision) {
    return reject(state);
  }
  if (state.stage === 'finished') return reject(state);
  if (state.paused && action.type !== 'RESUME') return reject(state);

  switch (action.type) {
    case 'OPEN':
      return handleOpen(state, action, context);
    case 'PICK':
      return handlePick(state, action, context);
    case 'CONFIRM':
      return handleConfirm(state, action, context);
    case 'UNDO':
      return handleUndo(state, action, context);
    case 'CLEAR':
      return handleClear(state, action, context);
    case 'TICK':
      return handleTick(state, action, context);
    case 'CONTINUE':
      return handleContinue(state, action, context);
    case 'PASS':
      return handlePass(state, action, context);
    case 'NEXT':
      return handleNext(state, action, context);
    case 'PAUSE':
      return handlePause(state, action, context);
    case 'RESUME':
      return handleResume(state, action, context);
  }
}

function tickQuestion(state: State, at: number): State {
  const clock = tickClock(
    { remainingMs: state.remainingMs, startedAt: state.clockStartedAt },
    at,
  );
  return { ...state, remainingMs: clock.remainingMs, clockStartedAt: clock.startedAt };
}

function questionExpired(state: State): boolean {
  return state.remainingMs !== null && state.remainingMs <= 0;
}

function handleOpen(
  state: State,
  action: Extract<Action, { type: 'OPEN' }>,
  context: MatchContext,
): ReduceResult {
  if (state.stage !== 'ready') return reject(state);
  const question = currentQuestion(state, context);
  const clock = startClock(questionLimitMs(context.config), action.at);
  let choice: Choice | null = null;
  if (question.mode === 'restore') choice = { mode: 'restore', eventIds: [] };
  let line = state.line;
  if (question.mode === 'line') {
    if (line.length === 0 || line.length >= 6) {
      line = question.line.map((eventId) => ({ eventId, ownerTeamIndex: null }));
    }
  } else if (question.mode === 'insert') {
    line = question.line.map((eventId) => ({ eventId, ownerTeamIndex: null }));
  }
  const next: State = {
    ...state,
    stage: 'ask',
    choice,
    line,
    remainingMs: clock.remainingMs,
    clockStartedAt: clock.startedAt,
    lastResult: null,
  };
  return accept(state, next, context, { kind: 'open', choice: next.choice });
}

function handlePick(
  state: State,
  action: Extract<Action, { type: 'PICK' }>,
  context: MatchContext,
): ReduceResult {
  if (state.stage !== 'ask') return reject(state);
  const ticked = tickQuestion(state, action.at);
  if (questionExpired(ticked)) return resolveTimeout(ticked, context, action.at);
  const question = currentQuestion(ticked, context);

  switch (question.mode) {
    case 'compare': {
      if (!isValidPick(action.pick, 2)) return reject(state);
      return resolveCompare(ticked, context, action.pick, action.at);
    }
    case 'restore': {
      if (!isValidPick(action.pick, question.events.length)) return reject(state);
      const picked =
        ticked.choice?.mode === 'restore' ? ticked.choice.eventIds : [];
      const eventId = question.events[action.pick - 1];
      if (picked.includes(eventId)) return reject(state);
      const eventIds = [...picked, eventId];
      const choice: Choice = { mode: 'restore', eventIds };
      if (eventIds.length < question.events.length) {
        return accept(state, { ...ticked, choice }, context, { kind: 'pick', choice });
      }
      const clock = freezeClock(
        { remainingMs: ticked.remainingMs, startedAt: ticked.clockStartedAt },
        action.at,
      );
      return accept(
        state,
        {
          ...ticked,
          choice,
          stage: 'confirm',
          remainingMs: clock.remainingMs,
          clockStartedAt: clock.startedAt,
        },
        context,
        { kind: 'pick', choice },
      );
    }
    case 'line': {
      if (!isValidPick(action.pick, ticked.line.length + 1)) return reject(state);
      const clock = freezeClock(
        { remainingMs: ticked.remainingMs, startedAt: ticked.clockStartedAt },
        action.at,
      );
      const choice: Choice = { mode: 'line', position: action.pick };
      return accept(
        state,
        {
          ...ticked,
          choice,
          stage: 'confirm',
          remainingMs: clock.remainingMs,
          clockStartedAt: clock.startedAt,
        },
        context,
        { kind: 'pick', choice },
      );
    }
    case 'insert': {
      if (!isValidPick(action.pick, question.line.length + 1)) return reject(state);
      const clock = freezeClock(
        { remainingMs: ticked.remainingMs, startedAt: ticked.clockStartedAt },
        action.at,
      );
      const choice: Choice = { mode: 'insert', position: action.pick };
      return accept(
        state,
        {
          ...ticked,
          choice,
          stage: 'confirm',
          remainingMs: clock.remainingMs,
          clockStartedAt: clock.startedAt,
        },
        context,
        { kind: 'pick', choice },
      );
    }
    case 'repair': {
      if (state.repairStage === 1) {
        if (!isValidPick(action.pick, question.events.length)) return reject(state);
        const clock = freezeClock(
          { remainingMs: ticked.remainingMs, startedAt: ticked.clockStartedAt },
          action.at,
        );
        const choice: Choice = {
          mode: 'repair',
          stage: 1,
          eventId: question.events[action.pick - 1],
        };
        return accept(
          state,
          {
            ...ticked,
            choice,
            stage: 'confirm',
            remainingMs: clock.remainingMs,
            clockStartedAt: clock.startedAt,
          },
          context,
          { kind: 'pick', choice },
        );
      }
      const remainder = repairRemainder(question, context);
      if (!isValidPick(action.pick, remainder.length + 1)) return reject(state);
      const clock = freezeClock(
        { remainingMs: ticked.remainingMs, startedAt: ticked.clockStartedAt },
        action.at,
      );
      const choice: Choice = { mode: 'repair', stage: 2, position: action.pick };
      return accept(
        state,
        {
          ...ticked,
          choice,
          stage: 'confirm',
          remainingMs: clock.remainingMs,
          clockStartedAt: clock.startedAt,
        },
        context,
        { kind: 'pick', choice },
      );
    }
  }
}

function resolveCompare(
  state: State,
  context: MatchContext,
  pick: number,
  at: number,
): ReduceResult {
  const pair = comparePair(state, context);
  const chosen = pick === 1 ? pair.left : pair.right;
  const other = pick === 1 ? pair.right : pair.left;
  const chosenRank = rankOf(context.dataset, chosen);
  const otherRank = rankOf(context.dataset, other);
  const correct = chosenRank < otherRank;
  const answerEvent =
    rankOf(context.dataset, pair.left) <= rankOf(context.dataset, pair.right)
      ? pair.left
      : pair.right;
  const limit = questionLimitMs(context.config);
  const elapsed = elapsedOnClock(limit, {
    remainingMs: state.remainingMs,
    startedAt: state.clockStartedAt,
  });
  const base = correct ? compareBasePoints(state.series) : 0;
  const bonus = correct
    ? speedBonus({
        elapsedMs: elapsed,
        speed: blockSpeed(context, state),
        hasTimer: limit !== null,
        correct,
      })
    : 0;
  const seriesAfter = correct ? state.series + 1 : 0;
  const choice: Choice = { mode: 'compare', eventId: chosen };
  const answer: Choice = { mode: 'compare', eventId: answerEvent };

  if (correct && seriesAfter < 5 && !isLastQuestionInBlock(state, context)) {
    const teams = creditTeam(state.teams, state.teamIndex, base + bonus);
    const result: QuestionResult = {
      blockIndex: state.blockIndex,
      questionIndex: state.questionIndex,
      teamIndex: state.teamIndex,
      mode: 'compare',
      choice,
      answer,
      base,
      bonus,
      firstStage: 0,
      reason: 'correct',
      transferApplied: false,
    };
    const next: State = {
      ...state,
      teams,
      series: seriesAfter,
      stage: 'decision',
      lastResult: result,
      history: [...state.history, result],
      clockStartedAt: null,
    };
    return accept(state, next, context, { kind: 'pick', choice }, { sound: 'correct' });
  }

  return settleAttempt(
    state,
    context,
    {
      mode: 'compare',
      choice,
      answer,
      base,
      bonus,
      firstStage: 0,
      reason: correct ? 'correct' : 'wrong',
      series: seriesAfter,
    },
    at,
  );
}

interface AttemptOutcome {
  mode: Mode;
  choice: Choice | null;
  answer: Choice;
  base: number;
  bonus: number;
  firstStage: number;
  reason: ResultReason;
  series?: number;
  line?: LineCard[];
}

function settleAttempt(
  state: State,
  context: MatchContext,
  outcome: AttemptOutcome,
  at: number,
): ReduceResult {
  const author = state.teamIndex;
  const teams = state.teams.map((team, index) => {
    if (index !== author) return { ...team };
    if (outcome.reason === 'correct') {
      return { ...team, score: team.score + outcome.base + outcome.bonus };
    }
    return { ...team, errors: team.errors + 1 };
  });
  const limit = context.config.limit;
  const lastQuestion = isLastQuestionOfProgram(state, context);
  const winners = resolveWinners(teams, limit, lastQuestion);
  const active = activeTeamIndices(teams, limit);

  let teamIndex = state.teamIndex;
  let turn = state.turn;
  let series = outcome.series ?? state.series;
  let carryEventId = state.carryEventId;
  let transferApplied = false;

  if (winners === null && outcome.mode === 'compare' && outcome.reason !== 'correct') {
    const transfer = transferTurn({ teams, teamIndex, turn }, limit);
    if (transfer) {
      teamIndex = transfer.teamIndex;
      turn = transfer.turn;
      series = transfer.series;
      carryEventId = transfer.carryEventId;
      transferApplied = true;
    }
  }

  const result: QuestionResult = {
    blockIndex: state.blockIndex,
    questionIndex: state.questionIndex,
    teamIndex: author,
    mode: outcome.mode,
    choice: outcome.choice,
    answer: outcome.answer,
    base: outcome.base,
    bonus: outcome.bonus,
    firstStage: outcome.firstStage,
    reason: outcome.reason,
    transferApplied,
  };
  const lastInBlock = isLastQuestionInBlock(state, context);
  const stage: State['stage'] =
    winners !== null ? 'finished' : lastInBlock ? 'transition' : 'review';
  const next: State = {
    ...state,
    teams,
    teamIndex,
    turn,
    series,
    carryEventId,
    stage,
    lastResult: result,
    history: [...state.history, result],
    line: outcome.line ?? state.line,
    choice: outcome.choice,
    clockStartedAt: null,
    transferApplied,
    winners,
    finishedReason:
      winners === null ? null : active.length === 1 ? 'last-team' : 'score',
    transitionRemainingMs: stage === 'transition' ? TRANSITION_MS : null,
    transitionStartedAt: stage === 'transition' ? at : null,
  };
  return accept(
    state,
    next,
    context,
    {
      kind:
        outcome.reason === 'timeout'
          ? 'timeout'
          : outcome.mode === 'compare'
            ? 'pick'
            : 'confirm',
      choice: outcome.choice,
    },
    {
      sound:
        outcome.reason === 'timeout'
          ? 'timeout'
          : outcome.reason === 'correct'
            ? 'correct'
            : 'wrong',
      transition: stage === 'transition',
      finished: stage === 'finished',
      turnTransferred: transferApplied,
    },
  );
}

function handleConfirm(
  state: State,
  action: Extract<Action, { type: 'CONFIRM' }>,
  context: MatchContext,
): ReduceResult {
  if (state.stage !== 'confirm') return reject(state);
  const question = currentQuestion(state, context);
  const limit = questionLimitMs(context.config);
  const elapsed = elapsedOnClock(limit, {
    remainingMs: state.remainingMs,
    startedAt: state.clockStartedAt,
  });
  const hasTimer = limit !== null;
  const speed = blockSpeed(context, state);

  switch (question.mode) {
    case 'restore': {
      if (
        state.choice?.mode !== 'restore' ||
        state.choice.eventIds.length !== question.events.length
      ) {
        return reject(state);
      }
      const answerOrder = [...question.events].sort(
        (left, right) =>
          rankOf(context.dataset, left) - rankOf(context.dataset, right),
      );
      const correct = sameOrder(state.choice.eventIds, answerOrder);
      return settleAttempt(
        state,
        context,
        {
          mode: 'restore',
          choice: state.choice,
          answer: { mode: 'restore', eventIds: answerOrder },
          base: restoreBasePoints(correct),
          bonus: speedBonus({ elapsedMs: elapsed, speed, hasTimer, correct }),
          firstStage: 0,
          reason: correct ? 'correct' : 'wrong',
        },
        action.at,
      );
    }
    case 'line': {
      if (state.choice?.mode !== 'line') return reject(state);
      const correctPosition = insertionPosition(
        context,
        state.line.map((card) => card.eventId),
        question.card,
      );
      const correct = state.choice.position === correctPosition;
      const line = insertCard(
        state.line,
        question.card,
        correctPosition,
        correct ? state.teamIndex : null,
      );
      return settleAttempt(
        state,
        context,
        {
          mode: 'line',
          choice: state.choice,
          answer: { mode: 'line', position: correctPosition },
          base: correct ? lineBasePoints(state.line.length) : 0,
          bonus: speedBonus({ elapsedMs: elapsed, speed, hasTimer, correct }),
          firstStage: 0,
          reason: correct ? 'correct' : 'wrong',
          line,
        },
        action.at,
      );
    }
    case 'insert': {
      if (state.choice?.mode !== 'insert') return reject(state);
      const correctPosition = insertionPosition(
        context,
        question.line,
        question.card,
      );
      const correct = state.choice.position === correctPosition;
      return settleAttempt(
        state,
        context,
        {
          mode: 'insert',
          choice: state.choice,
          answer: { mode: 'insert', position: correctPosition },
          base: insertBasePoints(correct),
          bonus: speedBonus({ elapsedMs: elapsed, speed, hasTimer, correct }),
          firstStage: 0,
          reason: correct ? 'correct' : 'wrong',
        },
        action.at,
      );
    }
    case 'repair': {
      if (state.repairStage === 1) {
        if (state.choice?.mode !== 'repair' || state.choice.stage !== 1) {
          return reject(state);
        }
        const correct = state.choice.eventId === question.target;
        if (!correct) {
          return settleAttempt(
            state,
            context,
            {
              mode: 'repair',
              choice: state.choice,
              answer: { mode: 'repair', stage: 1, eventId: question.target },
              base: 0,
              bonus: 0,
              firstStage: 0,
              reason: 'wrong',
            },
            action.at,
          );
        }
        const teams = creditTeam(
          state.teams,
          state.teamIndex,
          repairStageOnePoints(true),
        );
        const next: State = {
          ...state,
          teams,
          stage: 'ready',
          repairStage: 2,
          repairCredited: repairStageOnePoints(true),
          repairCostMs: elapsed,
          choice: null,
          remainingMs: null,
          clockStartedAt: null,
          lastResult: null,
        };
        return accept(state, next, context, { kind: 'stage-one' }, {
          sound: 'correct',
        });
      }
      const remainder = repairRemainder(question, context);
      if (state.choice?.mode !== 'repair' || state.choice.stage !== 2) {
        return reject(state);
      }
      const correctPosition = insertionPosition(
        context,
        remainder,
        question.target,
      );
      const correct = state.choice.position === correctPosition;
      const bonus = repairSpeedBonus({
        firstStageMs: state.repairCostMs,
        secondStageMs: elapsed,
        speed,
        hasTimer,
        secondStageCorrect: correct,
      });
      return settleAttempt(
        state,
        context,
        {
          mode: 'repair',
          choice: state.choice,
          answer: { mode: 'repair', stage: 2, position: correctPosition },
          base: repairStageTwoPoints(correct),
          bonus,
          firstStage: state.repairCredited,
          reason: correct ? 'correct' : 'wrong',
        },
        action.at,
      );
    }
    case 'compare':
      return reject(state);
  }
}

function resolveTimeout(state: State, context: MatchContext, at: number): ReduceResult {
  const question = currentQuestion(state, context);
  const choice = state.choice;
  switch (question.mode) {
    case 'compare': {
      const pair = comparePair(state, context);
      const answerEvent =
        rankOf(context.dataset, pair.left) <= rankOf(context.dataset, pair.right)
          ? pair.left
          : pair.right;
      return settleAttempt(
        state,
        context,
        {
          mode: 'compare',
          choice,
          answer: { mode: 'compare', eventId: answerEvent },
          base: 0,
          bonus: 0,
          firstStage: 0,
          reason: 'timeout',
          series: 0,
        },
        at,
      );
    }
    case 'line': {
      const position = insertionPosition(
        context,
        state.line.map((card) => card.eventId),
        question.card,
      );
      const line = insertCard(state.line, question.card, position, null);
      return settleAttempt(
        state,
        context,
        {
          mode: 'line',
          choice,
          answer: { mode: 'line', position },
          base: 0,
          bonus: 0,
          firstStage: 0,
          reason: 'timeout',
          line,
        },
        at,
      );
    }
    case 'insert': {
      const position = insertionPosition(context, question.line, question.card);
      return settleAttempt(
        state,
        context,
        {
          mode: 'insert',
          choice,
          answer: { mode: 'insert', position },
          base: 0,
          bonus: 0,
          firstStage: 0,
          reason: 'timeout',
        },
        at,
      );
    }
    case 'restore': {
      const answerOrder = [...question.events].sort(
        (left, right) =>
          rankOf(context.dataset, left) - rankOf(context.dataset, right),
      );
      return settleAttempt(
        state,
        context,
        {
          mode: 'restore',
          choice,
          answer: { mode: 'restore', eventIds: answerOrder },
          base: 0,
          bonus: 0,
          firstStage: 0,
          reason: 'timeout',
        },
        at,
      );
    }
    case 'repair': {
      if (state.repairStage === 1) {
        return settleAttempt(
          state,
          context,
          {
            mode: 'repair',
            choice,
            answer: { mode: 'repair', stage: 1, eventId: question.target },
            base: 0,
            bonus: 0,
            firstStage: 0,
            reason: 'timeout',
          },
          at,
        );
      }
      const remainder = repairRemainder(question, context);
      const position = insertionPosition(context, remainder, question.target);
      return settleAttempt(
        state,
        context,
        {
          mode: 'repair',
          choice,
          answer: { mode: 'repair', stage: 2, position },
          base: 0,
          bonus: 0,
          firstStage: state.repairCredited,
          reason: 'timeout',
        },
        at,
      );
    }
  }
}

function removeLastChoice(choice: Choice | null): Choice | null | undefined {
  if (!choice) return undefined;
  if (choice.mode === 'restore') {
    if (choice.eventIds.length === 0) return undefined;
    return { mode: 'restore', eventIds: choice.eventIds.slice(0, -1) };
  }
  return null;
}

function clearChoice(choice: Choice | null): Choice | null | undefined {
  if (!choice) return undefined;
  if (choice.mode === 'restore') {
    if (choice.eventIds.length === 0) return undefined;
    return { mode: 'restore', eventIds: [] };
  }
  return null;
}

function handleUndo(
  state: State,
  action: Extract<Action, { type: 'UNDO' }>,
  context: MatchContext,
): ReduceResult {
  return handleCancel(state, action.at, context, removeLastChoice, 'undo');
}

function handleClear(
  state: State,
  action: Extract<Action, { type: 'CLEAR' }>,
  context: MatchContext,
): ReduceResult {
  return handleCancel(state, action.at, context, clearChoice, 'clear');
}

function handleCancel(
  state: State,
  at: number,
  context: MatchContext,
  transform: (choice: Choice | null) => Choice | null | undefined,
  kind: 'undo' | 'clear',
): ReduceResult {
  if (state.stage !== 'ask' && state.stage !== 'confirm') return reject(state);
  const question = currentQuestion(state, context);
  if (question.mode === 'compare') return reject(state);
  let base = state;
  if (state.stage === 'ask') {
    base = tickQuestion(state, at);
    if (questionExpired(base)) return resolveTimeout(base, context, at);
  }
  const choice = transform(base.choice);
  if (choice === undefined) return reject(state);
  if (base.stage === 'confirm') {
    const clock = resumeClock(
      { remainingMs: base.remainingMs, startedAt: null },
      at,
    );
    const next: State = {
      ...base,
      stage: 'ask',
      choice,
      remainingMs: clock.remainingMs,
      clockStartedAt: clock.startedAt,
    };
    return accept(state, next, context, { kind, choice });
  }
  return accept(state, { ...base, choice }, context, { kind, choice });
}

function handleTick(
  state: State,
  action: Extract<Action, { type: 'TICK' }>,
  context: MatchContext,
): ReduceResult {
  if (state.paused) return reject(state);
  if (state.stage === 'ask') {
    const ticked = tickQuestion(state, action.at);
    if (!questionExpired(ticked)) return { state: ticked, effects: NO_EFFECTS };
    return resolveTimeout(ticked, context, action.at);
  }
  if (state.stage === 'transition') {
    const clock = tickClock(
      {
        remainingMs: state.transitionRemainingMs,
        startedAt: state.transitionStartedAt,
      },
      action.at,
    );
    const ticked: State = {
      ...state,
      transitionRemainingMs: clock.remainingMs,
      transitionStartedAt: clock.startedAt,
    };
    if (clock.remainingMs !== null && clock.remainingMs > 0) {
      return { state: ticked, effects: NO_EFFECTS };
    }
    return completeTransition(ticked, context, true);
  }
  return reject(state);
}

function handleContinue(
  state: State,
  action: Extract<Action, { type: 'CONTINUE' }>,
  context: MatchContext,
): ReduceResult {
  if (state.stage !== 'decision') return reject(state);
  const question = currentQuestion(state, context);
  const carryEventId = question.mode === 'compare' ? question.right : null;
  const next: State = {
    ...state,
    questionIndex: state.questionIndex + 1,
    stage: 'ready',
    choice: null,
    remainingMs: null,
    clockStartedAt: null,
    repairStage: 1,
    repairCostMs: 0,
    repairCredited: 0,
    carryEventId,
    transferApplied: false,
  };
  return accept(state, next, context, { kind: 'continue' });
}

function handlePass(
  state: State,
  action: Extract<Action, { type: 'PASS' }>,
  context: MatchContext,
): ReduceResult {
  if (state.stage !== 'decision') return reject(state);
  const transfer = transferTurn(
    { teams: state.teams, teamIndex: state.teamIndex, turn: state.turn },
    context.config.limit,
  );
  const next: State = {
    ...state,
    questionIndex: state.questionIndex + 1,
    stage: 'ready',
    choice: null,
    remainingMs: null,
    clockStartedAt: null,
    repairStage: 1,
    repairCostMs: 0,
    repairCredited: 0,
    transferApplied: false,
    ...(transfer ?? {}),
  };
  return accept(state, next, context, { kind: 'pass' }, {
    turnTransferred: transfer !== null,
  });
}

function handleNext(
  state: State,
  action: Extract<Action, { type: 'NEXT' }>,
  context: MatchContext,
): ReduceResult {
  if (state.stage === 'transition') {
    const clock = tickClock(
      {
        remainingMs: state.transitionRemainingMs,
        startedAt: state.transitionStartedAt,
      },
      action.at,
    );
    const ticked: State = {
      ...state,
      transitionRemainingMs: clock.remainingMs,
      transitionStartedAt: clock.startedAt,
    };
    return completeTransition(ticked, context, false);
  }
  if (state.stage !== 'review') return reject(state);

  let teamIndex = state.teamIndex;
  let turn = state.turn;
  let series = state.series;
  let carryEventId = state.carryEventId;
  let transferred = false;
  if (!state.transferApplied) {
    const transfer = transferTurn(
      { teams: state.teams, teamIndex, turn },
      context.config.limit,
    );
    if (transfer) {
      teamIndex = transfer.teamIndex;
      turn = transfer.turn;
      series = transfer.series;
      carryEventId = transfer.carryEventId;
      transferred = true;
    }
  }
  const next: State = {
    ...state,
    teamIndex,
    turn,
    series,
    carryEventId,
    questionIndex: state.questionIndex + 1,
    stage: 'ready',
    choice: null,
    remainingMs: null,
    clockStartedAt: null,
    repairStage: 1,
    repairCostMs: 0,
    repairCredited: 0,
    transferApplied: false,
  };
  return accept(state, next, context, { kind: 'next' }, {
    turnTransferred: transferred,
  });
}

function completeTransition(
  state: State,
  context: MatchContext,
  auto: boolean,
): ReduceResult {
  let teamIndex = state.teamIndex;
  let turn = state.turn;
  let series = state.series;
  let carryEventId = state.carryEventId;
  let transferred = false;
  if (!state.transferApplied) {
    const transfer = transferTurn(
      { teams: state.teams, teamIndex, turn },
      context.config.limit,
    );
    if (transfer) {
      teamIndex = transfer.teamIndex;
      turn = transfer.turn;
      series = transfer.series;
      carryEventId = transfer.carryEventId;
      transferred = true;
    }
  }
  const next: State = {
    ...state,
    blockIndex: state.blockIndex + 1,
    questionIndex: 0,
    teamIndex,
    turn,
    series,
    carryEventId,
    stage: 'ready',
    choice: null,
    line: [],
    remainingMs: null,
    clockStartedAt: null,
    transitionRemainingMs: null,
    transitionStartedAt: null,
    repairStage: 1,
    repairCostMs: 0,
    repairCredited: 0,
    transferApplied: false,
  };
  return accept(state, next, context, { kind: auto ? 'auto-next' : 'next' }, {
    turnTransferred: transferred,
  });
}

function handlePause(
  state: State,
  action: Extract<Action, { type: 'PAUSE' }>,
  context: MatchContext,
): ReduceResult {
  if (state.paused) return reject(state);
  const questionClock = freezeClock(
    { remainingMs: state.remainingMs, startedAt: state.clockStartedAt },
    action.at,
  );
  const transitionClock = freezeClock(
    {
      remainingMs: state.transitionRemainingMs,
      startedAt: state.transitionStartedAt,
    },
    action.at,
  );
  const next: State = {
    ...state,
    paused: { reason: action.reason },
    remainingMs: questionClock.remainingMs,
    clockStartedAt: questionClock.startedAt,
    transitionRemainingMs: transitionClock.remainingMs,
    transitionStartedAt: transitionClock.startedAt,
  };
  return accept(state, next, context, null);
}

function handleResume(
  state: State,
  action: Extract<Action, { type: 'RESUME' }>,
  context: MatchContext,
): ReduceResult {
  if (!state.paused) return reject(state);
  const questionClock =
    state.stage === 'ask'
      ? resumeClock({ remainingMs: state.remainingMs, startedAt: null }, action.at)
      : { remainingMs: state.remainingMs, startedAt: null };
  const transitionClock =
    state.stage === 'transition'
      ? resumeClock(
          { remainingMs: state.transitionRemainingMs, startedAt: null },
          action.at,
        )
      : { remainingMs: state.transitionRemainingMs, startedAt: null };
  const next: State = {
    ...state,
    paused: null,
    remainingMs: questionClock.remainingMs,
    clockStartedAt: questionClock.startedAt,
    transitionRemainingMs: transitionClock.remainingMs,
    transitionStartedAt: transitionClock.startedAt,
  };
  return accept(state, next, context, null);
}
