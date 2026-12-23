'use client';

import { useReducedMotion } from 'framer-motion';

import type { SoundKind } from '@/games/timeline/useFeedback';
import { Confetti } from '@/shared/game-kit/Confetti';
import { cn } from '@/shared/lib/cn';

/**
 * Визуальный сигнал результата, §1.3 UI: конфетти за верный ответ и рамка
 * за ошибку. При reduced motion движение отключено, текст разбора остаётся.
 */

export interface FeedbackProps {
  kind: SoundKind | null;
  visuals: boolean;
}

export function Feedback({ kind, visuals }: FeedbackProps) {
  const reduceMotion = useReducedMotion();
  if (!kind || !visuals) return null;

  if (kind === 'correct') {
    if (reduceMotion) return null;
    return (
      <div className="pointer-events-none fixed inset-0 z-50" aria-hidden>
        <Confetti />
      </div>
    );
  }

  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none fixed inset-0 z-50 border-4 border-danger',
        !reduceMotion && 'animate-pulse',
      )}
    />
  );
}
