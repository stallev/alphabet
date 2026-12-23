'use client';

import { EventCard, type EventCardTone } from '@/games/timeline/components/Card';
import { Line } from '@/games/timeline/components/Line';
import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import type { Choice, DatasetEvent, QuestionResult, Stage } from '@/games/timeline/logic/types';
import { format } from '@/shared/i18n/format';
import { useGameT } from '@/shared/i18n/GameI18nProvider';

/**
 * Двухэтапное исправление хронологии, §1.2 UI: пять нумерованных событий,
 * верный поиск сразу даёт +10, затем цель возвращается в упорядоченный остаток.
 */

export interface RepairProps {
  events: DatasetEvent[];
  target: DatasetEvent;
  remainder: DatasetEvent[];
  repairStage: 1 | 2;
  stage: Stage;
  choice: Choice | null;
  repairCredited: number;
  answerPosition: number | null;
  result: QuestionResult | null;
  onPick: (pick: number) => void;
}

export function Repair({
  events,
  target,
  remainder,
  repairStage,
  stage,
  choice,
  repairCredited,
  answerPosition,
  result,
  onPick,
}: RepairProps) {
  const t = useGameT<TimelineDictionary>();
  const askable = stage === 'ask';
  const reviewed = stage !== 'ask' && stage !== 'ready';

  if (repairStage === 2) {
    const selected =
      choice?.mode === 'repair' && choice.stage === 2 ? choice.position : null;
    return (
      <div className="flex flex-col gap-4">
        {repairCredited > 0 && !reviewed ? (
          <p className="rounded-ctl border border-success bg-success/10 p-3 text-base font-bold text-fg">
            {format(t.repair.credited, { points: repairCredited })}
          </p>
        ) : null}
        <p className="text-sm font-semibold text-fg-muted">{t.repair.remainder}</p>
        <Line
          mode="repair"
          cards={remainder.map((event) => ({ eventId: event.id, ownerTeamIndex: null }))}
          target={target}
          byId={new Map(remainder.map((event) => [event.id, event]))}
          stage={stage}
          selectedPosition={selected}
          answerPosition={answerPosition}
          onPick={onPick}
        />
      </div>
    );
  }

  return (
    <ol className="grid gap-2 sm:grid-cols-2">
      {events.map((event, index) => {
        const chosen =
          choice?.mode === 'repair' && choice.stage === 1 && choice.eventId === event.id;
        const answer =
          reviewed && result?.answer.mode === 'repair' && result.answer.stage === 1
            ? result.answer.eventId
            : null;
        const tone: EventCardTone =
          answer === event.id ? 'correct' : chosen && reviewed ? 'wrong' : chosen ? 'picked' : 'default';
        return (
          <li key={event.id}>
            <EventCard
              title={event.title}
              reference={event.reference}
              tone={tone}
              selected={chosen}
              disabled={!askable}
              onClick={() => onPick(index + 1)}
              ariaLabel={format(t.restore.number, { n: index + 1 })}
              meta={
                <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-surface-muted px-2 py-1 text-sm font-bold tabular-nums text-fg">
                  {index + 1}
                </span>
              }
            />
          </li>
        );
      })}
    </ol>
  );
}
