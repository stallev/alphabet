'use client';

import { EventCard } from '@/games/timeline/components/Card';
import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import type { Choice, DatasetEvent, QuestionResult, Stage } from '@/games/timeline/logic/types';
import { format } from '@/shared/i18n/format';
import { useGameT } from '@/shared/i18n/GameI18nProvider';

/**
 * Восстановление истории, §1.2 UI: исходные номера карточек и цепочка
 * выбора из четырёх мест. Повтор номера не добавляет позицию.
 */

export interface RestoreProps {
  events: DatasetEvent[];
  choice: Choice | null;
  stage: Stage;
  result: QuestionResult | null;
  onPick: (pick: number) => void;
}

function originalNumbers(events: DatasetEvent[], eventIds: string[]): number[] {
  return eventIds.map((id) => events.findIndex((event) => event.id === id) + 1);
}

export function Restore({ events, choice, stage, result, onPick }: RestoreProps) {
  const t = useGameT<TimelineDictionary>();
  const chain = choice?.mode === 'restore' ? choice.eventIds : [];
  const askable = stage === 'ask';
  const reviewed = stage !== 'ask' && stage !== 'ready';
  const answerNumbers =
    result?.answer.mode === 'restore'
      ? originalNumbers(events, result.answer.eventIds)
      : null;

  return (
    <div className="flex flex-col gap-4">
      <ol className="grid gap-2 sm:grid-cols-2">
        {events.map((event, index) => {
          const order = chain.indexOf(event.id);
          const selected = order >= 0;
          return (
            <li key={event.id}>
              <EventCard
                title={event.title}
                reference={event.reference}
                tone={selected ? 'picked' : 'default'}
                selected={selected}
                disabled={!askable || selected}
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

      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold text-fg-muted">{t.restore.chain}</p>
        <div className="flex flex-wrap items-center gap-2">
          {events.map((event, index) => {
            const order = chain.indexOf(event.id);
            return (
              <span
                key={event.id}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-ctl border border-border bg-surface px-3 text-base font-bold tabular-nums text-fg"
              >
                {order >= 0 ? `${order + 1} · № ${index + 1}` : '?'}
              </span>
            );
          })}
        </div>
      </div>

      {reviewed && answerNumbers ? (
        <p className="text-sm font-semibold text-fg">
          {t.restore.answer}: {answerNumbers.join(' → ')}
        </p>
      ) : null}
    </div>
  );
}
