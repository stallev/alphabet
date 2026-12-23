'use client';

import { Fragment } from 'react';

import { EventCard, type EventCardTone } from '@/games/timeline/components/Card';
import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import { lineBasePoints } from '@/games/timeline/logic/scoring';
import type { DatasetEvent, LineCard, Stage } from '@/games/timeline/logic/types';
import { format } from '@/shared/i18n/format';
import { useGameT } from '@/shared/i18n/GameI18nProvider';
import { cn } from '@/shared/lib/cn';

/**
 * Линия событий и позиции вставки, §1.2 UI: карточки сеткой, позиции
 * отдельным рядом от 1 до длины + 1 включая края, на телефоне карточки
 * идут вертикально. Автор вставки виден только в line.
 * Тот же ряд позиций использует второй этап repair.
 */

export interface LineProps {
  mode: 'line' | 'insert' | 'repair';
  cards: LineCard[];
  target: DatasetEvent;
  byId: ReadonlyMap<string, DatasetEvent>;
  teamNames?: string[];
  stage: Stage;
  selectedPosition: number | null;
  answerPosition: number | null;
  onPick: (position: number) => void;
}

function titleOf(byId: ReadonlyMap<string, DatasetEvent>, eventId: string): string {
  return byId.get(eventId)?.title ?? eventId;
}

export function Line({
  mode,
  cards,
  target,
  byId,
  teamNames = [],
  stage,
  selectedPosition,
  answerPosition,
  onPick,
}: LineProps) {
  const t = useGameT<TimelineDictionary>();
  const askable = stage === 'ask';
  const reviewed = stage !== 'ask' && stage !== 'ready';

  const placeLabel = (position: number): string => {
    const first = cards[0] ? titleOf(byId, cards[0].eventId) : '';
    const last = cards[cards.length - 1]
      ? titleOf(byId, cards[cards.length - 1].eventId)
      : '';
    if (position === 1) return format(t.line.before, { title: first });
    if (position === cards.length + 1) return format(t.line.after, { title: last });
    return format(t.line.between, {
      left: titleOf(byId, cards[position - 2].eventId),
      right: titleOf(byId, cards[position - 1].eventId),
    });
  };

  const targetLabel = mode === 'repair' ? t.repair.target : t.line.target;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold text-fg-muted">{targetLabel}</p>
        <EventCard title={target.title} reference={target.reference} tone="target" />
      </div>

      {mode === 'line' ? (
        <p className="text-sm font-semibold text-fg-muted">
          {format(t.line.segment, { count: cards.length })} ·{' '}
          {format(t.line.points, { points: lineBasePoints(cards.length) })}
        </p>
      ) : null}

      <ol className="grid gap-2 sm:grid-cols-2">
        {cards.map((card, index) => {
          const event = byId.get(card.eventId);
          const owner =
            mode === 'line' && card.ownerTeamIndex !== null
              ? format(t.line.author, { team: teamNames[card.ownerTeamIndex] ?? '' })
              : null;
          const tone: EventCardTone =
            reviewed && mode === 'line' && card.eventId === target.id && card.ownerTeamIndex !== null
              ? 'correct'
              : 'default';
          return (
            <li key={`${card.eventId}:${index}`} className="flex min-w-0 flex-col gap-1">
              <EventCard title={event?.title ?? card.eventId} reference={event?.reference} tone={tone} />
              {owner ? <p className="text-sm text-fg-muted">{owner}</p> : null}
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-y-1">
        {Array.from({ length: cards.length + 1 }, (_, index) => {
          const position = index + 1;
          return (
            <Fragment key={position}>
              <button
                type="button"
                aria-label={format(t.line.slot, { n: position })}
                aria-pressed={selectedPosition === position}
                disabled={!askable}
                onClick={() => onPick(position)}
                className={cn(
                  'flex size-11 shrink-0 items-center justify-center rounded-full border text-sm font-bold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
                  selectedPosition === position
                    ? 'border-primary bg-primary text-primary-fg'
                    : reviewed && answerPosition === position
                      ? 'border-success bg-success/10 text-fg'
                      : 'border-border bg-surface text-fg-muted hover:bg-surface-muted',
                  !askable && selectedPosition !== position && answerPosition !== position && 'opacity-60',
                )}
              >
                {position}
              </button>
              {position <= cards.length ? (
                <span className="mx-1 hidden h-px min-w-0 flex-1 border-t border-dashed border-border sm:block" aria-hidden />
              ) : null}
            </Fragment>
          );
        })}
      </div>

      {selectedPosition !== null ? (
        <p className="text-sm font-semibold text-fg">{placeLabel(selectedPosition)}</p>
      ) : null}
      {reviewed && answerPosition !== null ? (
        <p className="text-sm font-semibold text-fg-muted">
          {format(t.line.answer, { n: answerPosition })}
        </p>
      ) : null}
    </div>
  );
}
