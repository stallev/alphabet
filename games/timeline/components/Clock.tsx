'use client';

import { Pause, Play } from 'lucide-react';

import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import { displaySeconds } from '@/games/timeline/logic/clock';
import { useGameT } from '@/shared/i18n/GameI18nProvider';
import { format } from '@/shared/i18n/format';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/Button';

/** Часы вопроса, §1.2 UI: остаток, ∞ без таймера, последние пять секунд выделены. */

export interface ClockProps {
  remainingMs: number | null;
  paused: boolean;
  onTogglePause: () => void;
}

export function Clock({ remainingMs, paused, onTogglePause }: ClockProps) {
  const t = useGameT<TimelineDictionary>();
  const seconds = displaySeconds(remainingMs);
  const urgent = remainingMs !== null && remainingMs <= 5000;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span
        role="timer"
        aria-label={t.clock.label}
        className={cn(
          'inline-flex min-h-10 min-w-20 items-center justify-center rounded-ctl border px-3 text-lg font-extrabold tabular-nums',
          urgent ? 'border-danger text-danger' : 'border-border text-fg',
        )}
      >
        {remainingMs === null
          ? t.clock.noLimit
          : format(t.options.secondsValue, { count: seconds ?? 0 })}
      </span>
      <Button
        size="sm"
        variant={paused ? 'primary' : 'ghost'}
        onClick={onTogglePause}
        aria-pressed={paused}
      >
        {paused ? (
          <>
            <Play className="size-4" aria-hidden />
            {t.clock.resume}
          </>
        ) : (
          <>
            <Pause className="size-4" aria-hidden />
            {t.clock.pause}
          </>
        )}
      </Button>
    </div>
  );
}
