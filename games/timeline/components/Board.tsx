'use client';

import { Check, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';

import { AnswerControls } from '@/games/timeline/components/AnswerControls';
import { Clock as ClockView } from '@/games/timeline/components/Clock';
import { Compare } from '@/games/timeline/components/Compare';
import { Line } from '@/games/timeline/components/Line';
import { Repair } from '@/games/timeline/components/Repair';
import { Restore } from '@/games/timeline/components/Restore';
import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import { confirmReady, currentMode } from '@/games/timeline/logic/input';
import { speedBonus } from '@/games/timeline/logic/scoring';
import { nextActiveTeamIndex } from '@/games/timeline/logic/teams';
import type {
  Choice,
  DatasetEvent,
  LineCard,
  Question,
  QuestionResult,
  Stage,
} from '@/games/timeline/logic/types';
import type { TimelineStore } from '@/games/timeline/store';
import { useClock } from '@/games/timeline/useClock';
import { ScoreBoard, type ScoreBoardTeam } from '@/shared/game-kit/ScoreBoard';
import { format } from '@/shared/i18n/format';
import { useGameT } from '@/shared/i18n/GameI18nProvider';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';

/**
 * Игровое поле всех пяти режимов, §1.2 UI: вопрос показан до старта отсчёта,
 * разбор, переход и итог. Карточки и действия делегированы компонентам режимов.
 */

export interface BoardProps {
  store: TimelineStore;
}

function titleOf(byId: ReadonlyMap<string, DatasetEvent>, eventId: string): string {
  return byId.get(eventId)?.title ?? eventId;
}

/** Карточка из среза; при рассинхроне показываем ID текстом, без исключения. */
function eventOf(byId: ReadonlyMap<string, DatasetEvent>, eventId: string): DatasetEvent {
  return byId.get(eventId) ?? { id: eventId, title: eventId, rank: 0, reference: '', groups: [] };
}

function describeChoice(
  choice: Choice,
  question: Question | null,
  byId: ReadonlyMap<string, DatasetEvent>,
  t: TimelineDictionary,
): string {
  switch (choice.mode) {
    case 'compare':
      return format(t.result.event, { title: titleOf(byId, choice.eventId) });
    case 'line':
    case 'insert':
      return format(t.result.position, { n: choice.position });
    case 'repair':
      return choice.stage === 1
        ? format(t.result.event, { title: titleOf(byId, choice.eventId) })
        : format(t.result.position, { n: choice.position });
    case 'restore': {
      if (question?.mode === 'restore') {
        const sequence = choice.eventIds
          .map((id) => question.events.indexOf(id) + 1)
          .join(' → ');
        return format(t.result.order, { sequence });
      }
      return choice.eventIds.map((id) => titleOf(byId, id)).join(' → ');
    }
  }
}

function instructionFor(
  stage: Stage,
  mode: keyof TimelineDictionary['modes'],
  repairStage: 1 | 2,
  t: TimelineDictionary,
): string {
  if (stage === 'decision') return t.instructions.decision;
  switch (mode) {
    case 'compare':
      return t.instructions.compare;
    case 'line':
      return t.instructions.line;
    case 'insert':
      return t.instructions.insert;
    case 'restore':
      return t.instructions.restore;
    case 'repair':
      return repairStage === 1 ? t.instructions.repairFirst : t.instructions.repairSecond;
  }
}

function answerPositionOf(result: QuestionResult | null): number | null {
  if (!result) return null;
  const answer = result.answer;
  if (answer.mode === 'line' || answer.mode === 'insert') return answer.position;
  if (answer.mode === 'repair' && answer.stage === 2) return answer.position;
  return null;
}

function selectedPositionOf(choice: Choice | null): number | null {
  if (!choice) return null;
  if (choice.mode === 'line' || choice.mode === 'insert') return choice.position;
  if (choice.mode === 'repair' && choice.stage === 2) return choice.position;
  return null;
}

interface ResultSummaryProps {
  result: QuestionResult;
  question: Question | null;
  byId: ReadonlyMap<string, DatasetEvent>;
  author: string;
  nextTeam: string | null;
}

function ResultSummary({ result, question, byId, author, nextTeam }: ResultSummaryProps) {
  const t = useGameT<TimelineDictionary>();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, [result]);

  const correct = result.reason === 'correct';
  const title =
    result.reason === 'correct'
      ? t.result.correct
      : result.reason === 'timeout'
        ? t.result.timeout
        : t.result.wrong;
  const total = result.base + result.bonus;

  return (
    <div
      className={cn(
        'flex flex-col gap-2 rounded-ctl border p-3',
        correct ? 'border-success bg-success/10' : 'border-danger bg-danger/10',
      )}
    >
      <h3
        ref={headingRef}
        tabIndex={-1}
        className={cn(
          'flex items-center gap-2 text-lg font-bold focus:outline-none',
          correct ? 'text-success' : 'text-danger',
        )}
      >
        {correct ? <Check className="size-5" aria-hidden /> : <X className="size-5" aria-hidden />}
        {title}
      </h3>
      <p className="text-sm font-semibold text-fg">
        {format(t.result.author, { team: author })}
      </p>
      <p className="text-sm text-fg">
        {format(t.result.answer, {
          answer: describeChoice(result.answer, question, byId, t),
        })}
      </p>
      {!correct ? (
        <p className="text-sm text-fg-muted">
          {format(t.result.choice, {
            choice: result.choice
              ? describeChoice(result.choice, question, byId, t)
              : t.result.none,
          })}
        </p>
      ) : null}
      <p className="text-sm font-semibold text-fg">
        {correct
          ? format(t.result.breakdown, { base: result.base, bonus: result.bonus, total })
          : t.result.error}
      </p>
      {result.firstStage > 0 ? (
        <p className="text-sm text-fg-muted">
          {format(t.result.firstStage, { points: result.firstStage })}
        </p>
      ) : null}
      {nextTeam ? (
        <p className="text-sm font-bold text-fg">{format(t.result.nextTeam, { team: nextTeam })}</p>
      ) : null}
    </div>
  );
}

export function Board({ store }: BoardProps) {
  const t = useGameT<TimelineDictionary>();
  const match = useStore(store, (state) => state.match);
  const config = useStore(store, (state) => state.config);
  const plan = useStore(store, (state) => state.plan);
  const dataset = useStore(store, (state) => state.dataset);

  useClock(store);

  const instructionRef = useRef<HTMLParagraphElement>(null);
  const questionKey = match
    ? `${match.blockIndex}:${match.questionIndex}:${match.repairStage}`
    : '';
  useEffect(() => {
    if (questionKey) instructionRef.current?.focus();
  }, [questionKey]);

  if (!match || !config || !plan || !dataset) return null;

  const block = plan.blocks[match.blockIndex];
  const mode = currentMode(match, plan);
  const question = block?.questions[match.questionIndex] ?? null;
  const blockQuestions = block?.questions.length ?? 0;
  const totalQuestions = plan.blocks.reduce((sum, item) => sum + item.questions.length, 0);
  const progress =
    totalQuestions === 0 ? 0 : Math.round((match.history.length / totalQuestions) * 100);
  const byId = new Map(dataset.events.map((event) => [event.id, event]));
  const paused = match.paused !== null;
  const finished = match.stage === 'finished';
  const transition = match.stage === 'transition';
  const hasTimer = config.seconds !== null;
  const remainingMs = transition
    ? match.transitionRemainingMs
    : (match.remainingMs ?? (hasTimer ? (config.seconds ?? 0) * 1000 : null));
  const limitMs = hasTimer ? (config.seconds ?? 0) * 1000 : null;
  const elapsedMs =
    limitMs !== null && remainingMs !== null ? Math.max(0, limitMs - remainingMs) : 0;
  const speed = config.blocks[match.blockIndex]?.speed ?? false;
  const showBonus =
    speed && limitMs !== null && (match.stage === 'ask' || match.stage === 'confirm');
  const bonusNow = showBonus
    ? speedBonus({ elapsedMs, speed, hasTimer, correct: true })
    : 0;

  const teams: ScoreBoardTeam[] = config.names.map((name, index) => ({
    id: String(index),
    name,
    score: match.teams[index]?.score ?? 0,
    errors: match.teams[index]?.errors ?? 0,
    eliminated: config.limit !== null && (match.teams[index]?.errors ?? 0) >= config.limit,
    colorIndex: index,
  }));

  const togglePause = () => {
    const current = store.getState();
    if (!current.match || current.match.stage === 'finished') return;
    const at = performance.now();
    if (current.match.paused) current.resume(at);
    else current.pause('manual', at);
  };

  const pick = (value: number) => store.getState().pick(value, performance.now());

  const lineCards: LineCard[] =
    match.line.length > 0
      ? match.line
      : question?.mode === 'line' || question?.mode === 'insert'
        ? question.line.map((eventId) => ({ eventId, ownerTeamIndex: null }))
        : [];

  const remainder =
    question?.mode === 'repair'
      ? question.events
          .filter((eventId) => eventId !== question.target)
          .sort((left, right) => (byId.get(left)?.rank ?? 0) - (byId.get(right)?.rank ?? 0))
      : [];

  const compareLeft = byId.get(
    match.carryEventId ?? (question?.mode === 'compare' ? question.left : ''),
  );
  const compareRight = question?.mode === 'compare' ? byId.get(question.right) : undefined;
  const answerPosition = answerPositionOf(match.lastResult);
  const selectedPosition = selectedPositionOf(match.choice);
  const hasChoice =
    match.choice !== null &&
    (match.choice.mode !== 'restore' || match.choice.eventIds.length > 0);

  const maxPick =
    question?.mode === 'compare'
      ? 2
      : question?.mode === 'line' || question?.mode === 'insert'
        ? lineCards.length + 1
        : question?.mode === 'restore'
          ? question.events.length
          : question?.mode === 'repair'
            ? match.repairStage === 1
              ? question.events.length
              : remainder.length + 1
            : 2;

  const nextTeamIndex =
    match.stage === 'review'
      ? match.lastResult?.transferApplied
        ? match.teamIndex
        : nextActiveTeamIndex(match.teams, config.limit, match.teamIndex)
      : null;
  const nextTeam = nextTeamIndex !== null ? (config.names[nextTeamIndex] ?? '') : null;
  const nextBlock = plan.blocks[match.blockIndex + 1];
  const winnerNames = (match.winners ?? []).map((index) => config.names[index] ?? '');
  const winnerText =
    winnerNames.length > 1
      ? format(t.final.tie, { teams: winnerNames.join(', ') })
      : winnerNames.length === 1
        ? format(t.final.winner, { team: winnerNames[0] })
        : '';

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 pb-8">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pt-4 text-sm font-semibold text-fg-muted">
        <span className="rounded-ctl-sm bg-surface-muted px-2 py-0.5 text-xs font-bold text-fg">
          {t.modes[mode]}
        </span>
        <span>{format(t.board.block, { current: match.blockIndex + 1, total: plan.blocks.length })}</span>
        {!transition && !finished ? (
          <span>
            {format(t.board.question, { current: match.questionIndex + 1, total: blockQuestions })}
          </span>
        ) : null}
      </div>

      <ScoreBoard
        teams={teams}
        activeTeamId={finished ? undefined : String(match.teamIndex)}
        modeLabel={t.modes[mode]}
        paused={paused}
        pauseLabel={t.clock.pause}
        resumeLabel={t.clock.resume}
        errorsLabel={t.board.errors}
        eliminatedLabel={t.board.eliminated}
      />

      <div className="flex flex-col gap-4 px-4">
        {!finished ? (
          <Card className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 text-lg font-bold text-fg">
                {format(t.board.turn, {
                  turn: match.turn,
                  team: config.names[match.teamIndex] ?? '',
                })}
              </p>
              <ClockView remainingMs={remainingMs} paused={paused} onTogglePause={togglePause} />
            </div>
            {showBonus ? (
              <p className="text-sm font-semibold text-fg-muted">
                {format(t.board.bonusNow, { points: bonusNow })}
              </p>
            ) : null}
            <div
              role="progressbar"
              aria-label={t.board.progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted"
            >
              <div className="h-full bg-primary" style={{ width: `${progress}%` }} />
            </div>
          </Card>
        ) : null}

        {transition ? (
          <Card className="flex flex-col items-center gap-3 text-center">
            <p className="text-lg font-bold text-fg">
              {format(t.transition.title, {
                mode: nextBlock ? t.modes[nextBlock.mode] : '',
              })}
            </p>
            <p
              aria-label={format(t.transition.countdown, {
                seconds: Math.ceil((match.transitionRemainingMs ?? 0) / 1000),
              })}
              className="text-4xl font-extrabold tabular-nums text-fg"
            >
              {Math.ceil((match.transitionRemainingMs ?? 0) / 1000)}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="ghost" onClick={togglePause}>
                {paused ? t.clock.resume : t.clock.pause}
              </Button>
              <Button onClick={() => store.getState().next(performance.now())}>
                {t.transition.start}
              </Button>
            </div>
          </Card>
        ) : question ? (
          <>
            <Card className="flex flex-col gap-4">
              <p
                ref={instructionRef}
                tabIndex={-1}
                className="text-base font-semibold text-fg focus:outline-none"
              >
                {instructionFor(
                  match.stage,
                  mode,
                  match.repairStage,
                  t,
                )}
              </p>

              {mode === 'compare' && compareLeft && compareRight ? (
                <Compare
                  left={compareLeft}
                  right={compareRight}
                  stage={match.stage}
                  choice={match.choice}
                  result={match.lastResult}
                  series={match.series}
                  paused={paused}
                  onPick={pick}
                  onContinue={() => store.getState().continueSeries(performance.now())}
                  onPass={() => store.getState().pass(performance.now())}
                />
              ) : null}

              {(mode === 'line' || mode === 'insert') && question.mode === 'line' ? (
                <Line
                  mode="line"
                  cards={lineCards}
                  target={eventOf(byId, question.card)}
                  byId={byId}
                  teamNames={config.names}
                  stage={match.stage}
                  selectedPosition={selectedPosition}
                  answerPosition={answerPosition}
                  onPick={pick}
                />
              ) : null}

              {mode === 'insert' && question.mode === 'insert' ? (
                <Line
                  mode="insert"
                  cards={lineCards}
                  target={eventOf(byId, question.card)}
                  byId={byId}
                  stage={match.stage}
                  selectedPosition={selectedPosition}
                  answerPosition={answerPosition}
                  onPick={pick}
                />
              ) : null}

              {mode === 'restore' && question.mode === 'restore' ? (
                <Restore
                  events={question.events.map(
                    (id) => eventOf(byId, id),
                  )}
                  choice={match.choice}
                  stage={match.stage}
                  result={match.lastResult}
                  onPick={pick}
                />
              ) : null}

              {mode === 'repair' && question.mode === 'repair' ? (
                <Repair
                  events={question.events.map(
                    (id) => eventOf(byId, id),
                  )}
                  target={eventOf(byId, question.target)}
                  remainder={remainder.map(
                    (id) => eventOf(byId, id),
                  )}
                  repairStage={match.repairStage}
                  stage={match.stage}
                  choice={match.choice}
                  repairCredited={match.repairCredited}
                  answerPosition={answerPosition}
                  result={match.lastResult}
                  onPick={pick}
                />
              ) : null}
            </Card>

            {match.lastResult && match.stage === 'review' ? (
              <ResultSummary
                result={match.lastResult}
                question={question}
                byId={byId}
                author={config.names[match.lastResult.teamIndex] ?? ''}
                nextTeam={nextTeam}
              />
            ) : null}

            <AnswerControls
              stage={match.stage}
              mode={mode}
              choiceReady={confirmReady(match, plan)}
              hasChoice={hasChoice}
              maxPick={maxPick}
              paused={paused}
              onConfirm={() => store.getState().confirm(performance.now())}
              onUndo={() => store.getState().undo(performance.now())}
              onClear={() => store.getState().clear(performance.now())}
              onNext={() => store.getState().next(performance.now())}
            />
          </>
        ) : null}

        {finished ? (
          <>
            {match.lastResult ? (
              <ResultSummary
                result={match.lastResult}
                question={question}
                byId={byId}
                author={config.names[match.lastResult.teamIndex] ?? ''}
                nextTeam={null}
              />
            ) : null}
            <Card className="flex flex-col gap-3">
              <h2 className="text-2xl font-extrabold text-fg">{t.final.title}</h2>
              {match.finishedReason === 'last-team' ? (
                <p className="text-sm font-semibold text-fg-muted">{t.final.lastTeam}</p>
              ) : null}
              <p className="text-xl font-bold text-fg">{winnerText}</p>
              <h3 className="text-base font-bold text-fg-muted">{t.final.table}</h3>
              <ol className="flex flex-col gap-2">
                {match.teams
                  .map((team, index) => ({ team, index }))
                  .sort((left, right) => right.team.score - left.team.score)
                  .map(({ team, index }) => (
                    <li
                      key={index}
                      className="flex items-center justify-between gap-3 rounded-ctl border border-border bg-surface px-3 py-2"
                    >
                      <span className="min-w-0 truncate font-semibold text-fg">
                        {config.names[index]}
                      </span>
                      <span className="text-lg font-extrabold tabular-nums text-fg">
                        {team.score}
                      </span>
                    </li>
                  ))}
              </ol>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
