'use client';

import { Check, X } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

/**
 * Карточка события игрового поля. Показывает только название и ссылку:
 * rank, даты и правильность до проверки не раскрываются, §1.2 UI.
 */

export type EventCardTone = 'default' | 'target' | 'picked' | 'correct' | 'wrong';

export interface EventCardProps {
  title: string;
  reference?: string;
  meta?: ReactNode;
  tone?: EventCardTone;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
}

const TONE_CLASSES: Record<EventCardTone, string> = {
  default: 'border-border bg-surface',
  target: 'border-primary bg-primary/5',
  picked: 'border-primary bg-primary/10',
  correct: 'border-success bg-success/10',
  wrong: 'border-danger bg-danger/10',
};

const FOCUS_CLASSES =
  'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

export function EventCard({
  title,
  reference,
  meta,
  tone = 'default',
  selected,
  disabled,
  onClick,
  ariaLabel,
  className,
}: EventCardProps) {
  const content = (
    <>
      {meta ? <span className="shrink-0">{meta}</span> : null}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="break-words text-base font-bold text-fg">{title}</span>
        {reference ? (
          <span className="text-sm text-fg-muted">{reference}</span>
        ) : null}
      </span>
      {tone === 'correct' ? (
        <Check className="size-5 shrink-0 text-success" aria-hidden />
      ) : null}
      {tone === 'wrong' ? (
        <X className="size-5 shrink-0 text-danger" aria-hidden />
      ) : null}
    </>
  );

  const classes = cn(
    'flex w-full min-h-11 items-center gap-3 rounded-ctl border p-3 text-left',
    TONE_CLASSES[tone],
    disabled && 'opacity-70',
    className,
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={selected}
        aria-label={ariaLabel}
        className={cn(classes, FOCUS_CLASSES, 'transition-colors')}
      >
        {content}
      </button>
    );
  }

  return <div className={classes}>{content}</div>;
}
