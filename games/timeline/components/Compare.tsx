'use client';

import { Check } from 'lucide-react';

import { EventCard, type EventCardTone } from '@/games/timeline/components/Card';
import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import { compareBasePoints } from '@/games/timeline/logic/scoring';
import type { Choice, DatasetEvent, QuestionResult, Stage } from '@/games/timeline/logic/types';
import { format } from '@/shared/i18n/format';
import { useGameT } from '@/shared/i18n/GameI18nProvider';
import { Button } from '@/shared/ui/Button';

/**
 * Пара сравнения и решение о серии, §1.2 UI: карточки слева направо,
 * 1/← и 2/→ решают сразу, в decision видны чек и цена следующего ответа.
 */

export interface CompareProps {
  left: DatasetEvent;
  right: DatasetEvent;
  stage: Stage;
  choice: Choice | null;
  result: QuestionResult | null;
  series: number;
  paused?: boolean;
  onPick: (pick: 1 | 2) => void;
  onContinue: () => void;
  onPass: () => void;
}

function toneFor(
  eventId: string,
  stage: Stage,
  choice: Choice | null,
  result: QuestionResult | null,
): EventCardTone {
  if (stage === 'ask' || stage === 'ready') return 'default';
  const answerId = result?.answer.mode === 'compare' ? result.answer.eventId : null;
  if (answerId === eventId) return 'correct';
  const chosenId = choice?.mode === 'compare' ? choice.eventId : null;
  if (chosenId === eventId && result?.reason !== 'correct') return 'wrong';
  return 'default';
}

export function Compare({
  left,
  right,
  stage,
  choice,
  result,
  series,
  paused = false,
  onPick,
  onContinue,
  onPass,
}: CompareProps) {
  const t = useGameT<TimelineDictionary>();
  const cardTone = (eventId: string) => toneFor(eventId, stage, choice, result);
  const askable = stage === 'ask';
  const earned = result ? result.base + result.bonus : 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {[left, right].map((event, index) => (
          <EventCard
            key={event.id}
            title={event.title}
            reference={event.reference}
            meta={
              <span className="inline-flex size-8 items-center justify-center rounded-full bg-surface-muted text-sm font-bold tabular-nums text-fg">
                {index + 1}
              </span>
            }
            tone={cardTone(event.id)}
            disabled={!askable || paused}
            onClick={askable ? () => onPick(index === 0 ? 1 : 2) : undefined}
            ariaLabel={format(t.compare.card, { n: index + 1 })}
          />
        ))}
      </div>

      {stage === 'decision' ? (
        <div className="flex flex-col gap-3 rounded-ctl border border-success bg-success/10 p-3">
          <p className="flex items-center gap-2 text-base font-bold text-fg">
            <Check className="size-5 text-success" aria-hidden />
            {t.result.correct}
            {earned > 0 ? ` · +${earned}` : ''}
          </p>
          <p className="text-sm font-semibold text-fg-muted">
            {format(t.compare.series, {
              current: Math.min(series + 1, 5),
              points: compareBasePoints(series),
            })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={onPass} disabled={paused}>
              {t.compare.pass} · 1
            </Button>
            <Button onClick={onContinue} disabled={paused}>
              {t.compare.continue} · 2
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
