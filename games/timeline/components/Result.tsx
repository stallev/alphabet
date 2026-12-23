'use client';

import { Check, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import type {
  Choice,
  DatasetEvent,
  Question,
  QuestionResult,
} from '@/games/timeline/logic/types';
import { format } from '@/shared/i18n/format';
import { useGameT } from '@/shared/i18n/GameI18nProvider';
import { cn } from '@/shared/lib/cn';

/**
 * Разбор вопроса, §1.3 UI: фактический выбор, верный ответ со ссылками,
 * автор, база, бонус и имя следующей команды. Блок только показывает
 * результат и не дублирует действия перехода.
 */

export interface ResultProps {
  result: QuestionResult;
  question: Question | null;
  events: ReadonlyMap<string, DatasetEvent>;
  author: string;
  nextTeam: string | null;
}

function titleOf(events: ReadonlyMap<string, DatasetEvent>, eventId: string): string {
  return events.get(eventId)?.title ?? eventId;
}

function referenceOf(
  events: ReadonlyMap<string, DatasetEvent>,
  eventId: string,
): string | null {
  return events.get(eventId)?.reference ?? null;
}

function describeChoice(
  choice: Choice,
  question: Question | null,
  events: ReadonlyMap<string, DatasetEvent>,
  t: TimelineDictionary,
): string {
  switch (choice.mode) {
    case 'compare':
      return format(t.result.event, { title: titleOf(events, choice.eventId) });
    case 'line':
    case 'insert':
      return format(t.result.position, { n: choice.position });
    case 'repair':
      return choice.stage === 1
        ? format(t.result.event, { title: titleOf(events, choice.eventId) })
        : format(t.result.position, { n: choice.position });
    case 'restore': {
      if (question?.mode === 'restore') {
        const sequence = choice.eventIds
          .map((id) => question.events.indexOf(id) + 1)
          .join(' → ');
        return format(t.result.order, { sequence });
      }
      return choice.eventIds.map((id) => titleOf(events, id)).join(' → ');
    }
  }
}

/** Ссылки на Писание для верной последовательности, §1.3 UI. */
export function answerReferences(
  choice: Choice,
  question: Question | null,
  events: ReadonlyMap<string, DatasetEvent>,
): string[] {
  let ids: string[] = [];
  if (choice.mode === 'restore') {
    ids = choice.eventIds;
  } else if (choice.mode === 'compare' || (choice.mode === 'repair' && choice.stage === 1)) {
    ids = [choice.eventId];
  } else if (question?.mode === 'line' || question?.mode === 'insert') {
    ids = [question.card];
  } else if (question?.mode === 'repair') {
    ids = [question.target];
  }
  return ids
    .map((id) => referenceOf(events, id))
    .filter((reference): reference is string => reference !== null);
}

export function Result({ result, question, events, author, nextTeam }: ResultProps) {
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
  const references = answerReferences(result.answer, question, events);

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
          answer: describeChoice(result.answer, question, events, t),
        })}
      </p>
      {references.length > 0 ? (
        <p className="text-sm text-fg-muted">
          {format(t.result.reference, { references: references.join(' · ') })}
        </p>
      ) : null}
      {!correct ? (
        <p className="text-sm text-fg-muted">
          {format(t.result.choice, {
            choice: result.choice
              ? describeChoice(result.choice, question, events, t)
              : t.result.none,
          })}
        </p>
      ) : null}
      {correct ? (
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-fg">
          <div className="flex gap-1">
            <dt>{t.result.baseLabel}</dt>
            <dd className="font-semibold tabular-nums">
              {format(t.result.base, { points: result.base })}
            </dd>
          </div>
          <div className="flex gap-1">
            <dt>{t.result.bonusLabel}</dt>
            <dd className="font-semibold tabular-nums">
              {format(t.result.bonus, { points: result.bonus })}
            </dd>
          </div>
          <div className="flex gap-1">
            <dt>{t.result.totalLabel}</dt>
            <dd className="font-semibold tabular-nums">
              {format(t.result.total, { points: total })}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="text-sm font-semibold text-fg">{t.result.error}</p>
      )}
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
