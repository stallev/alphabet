'use client';

import { useStore } from 'zustand';

import { Clock as ClockView } from '@/games/timeline/components/Clock';
import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import type { TimelineStore } from '@/games/timeline/store';
import { useClock } from '@/games/timeline/useClock';
import { useGameT } from '@/shared/i18n/GameI18nProvider';
import { format } from '@/shared/i18n/format';
import { ScoreBoard, type ScoreBoardTeam } from '@/shared/game-kit/ScoreBoard';
import { Card } from '@/shared/ui/Card';

/**
 * Каркас игрового поля R07-CU1: табло, номера блока и вопроса, часы и пауза.
 * Карточки и ввод ответа добавляет R07-CU2.
 */

export interface BoardProps {
  store: TimelineStore;
}

export function Board({ store }: BoardProps) {
  const t = useGameT<TimelineDictionary>();
  const match = useStore(store, (state) => state.match);
  const config = useStore(store, (state) => state.config);
  const plan = useStore(store, (state) => state.plan);

  // До CU2 карточки вопроса не отрисованы: не отправляем OPEN пустого вопроса.
  useClock(store, { questionReady: false });

  if (!match || !config || !plan) return null;

  const block = plan.blocks[match.blockIndex];
  const mode = block?.mode ?? 'compare';
  const blockQuestions = block?.questions.length ?? 0;
  const totalQuestions = plan.blocks.reduce((sum, item) => sum + item.questions.length, 0);
  const passedQuestions =
    plan.blocks.slice(0, match.blockIndex).reduce((sum, item) => sum + item.questions.length, 0) +
    match.questionIndex;
  const progress =
    totalQuestions === 0 ? 0 : Math.round((passedQuestions / totalQuestions) * 100);

  const teams: ScoreBoardTeam[] = config.names.map((name, index) => ({
    id: String(index),
    name,
    score: match.teams[index]?.score ?? 0,
    errors: match.teams[index]?.errors ?? 0,
    eliminated:
      config.limit !== null && (match.teams[index]?.errors ?? 0) >= config.limit,
    colorIndex: index,
  }));

  const paused = match.paused !== null;
  const hasTimer = config.seconds !== null;
  const remainingMs =
    match.remainingMs ?? (hasTimer ? (config.seconds ?? 0) * 1000 : null);

  const togglePause = () => {
    const current = store.getState();
    if (!current.match) return;
    const at = performance.now();
    if (current.match.paused) current.resume(at);
    else current.pause('manual', at);
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 pb-8">
      <ScoreBoard
        teams={teams}
        activeTeamId={String(match.teamIndex)}
        modeLabel={t.modes[mode]}
        paused={paused}
        onTogglePause={togglePause}
        pauseLabel={t.clock.pause}
        resumeLabel={t.clock.resume}
        errorsLabel={t.board.errors}
        eliminatedLabel={t.board.eliminated}
      />

      <div className="flex flex-col gap-4 px-4">
        <Card className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-fg-muted">
            <span className="rounded-ctl-sm bg-surface-muted px-2 py-0.5 text-xs font-bold text-fg">
              {t.modes[mode]}
            </span>
            <span>
              {format(t.board.block, {
                current: match.blockIndex + 1,
                total: plan.blocks.length,
              })}
            </span>
            <span>
              {format(t.board.question, {
                current: match.questionIndex + 1,
                total: blockQuestions,
              })}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 text-lg font-bold text-fg">
              {format(t.board.turn, {
                turn: match.turn,
                team: config.names[match.teamIndex] ?? '',
              })}
            </p>
            <ClockView
              remainingMs={remainingMs}
              paused={paused}
              onTogglePause={togglePause}
            />
          </div>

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

        <Card className="flex min-h-48 flex-col items-center justify-center gap-2 border-dashed text-center">
          <p className="text-lg font-bold text-fg">{t.board.prepared}</p>
          <p className="max-w-md text-sm text-fg-muted">{t.board.preparedHint}</p>
        </Card>
      </div>
    </div>
  );
}
