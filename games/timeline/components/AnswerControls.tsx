'use client';

import { ArrowRight, Check, Eraser, Undo2 } from 'lucide-react';
import type { ReactNode } from 'react';

import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import type { Mode, Stage } from '@/games/timeline/logic/types';
import { format } from '@/shared/i18n/format';
import { useGameT } from '@/shared/i18n/GameI18nProvider';
import { Button } from '@/shared/ui/Button';

/**
 * Действия игрового поля и подсказки клавиш, §1.2 UI. Кнопки и клавиши
 * эквивалентны, цели касания не меньше 44 px, подтверждение доступно только
 * при полном выборе.
 */

export interface AnswerControlsProps {
  stage: Stage;
  mode: Mode;
  choiceReady: boolean;
  hasChoice: boolean;
  maxPick: number;
  paused?: boolean;
  onConfirm: () => void;
  onUndo: () => void;
  onClear: () => void;
  onNext: () => void;
}

function Hint({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center gap-1">{children}</span>;
}

export function AnswerControls({
  stage,
  mode,
  choiceReady,
  hasChoice,
  maxPick,
  paused = false,
  onConfirm,
  onUndo,
  onClear,
  onNext,
}: AnswerControlsProps) {
  const t = useGameT<TimelineDictionary>();
  const hints: ReactNode[] = [];

  if ((stage === 'ask' || stage === 'confirm') && mode === 'compare') {
    hints.push(<span key="pick">{format(t.controls.pickHint, { max: 2 })}</span>);
  } else if (stage === 'ask' || stage === 'confirm') {
    hints.push(<span key="pick">{format(t.controls.pickHint, { max: maxPick })}</span>);
    hints.push(<span key="confirm">{t.controls.confirmHint}</span>);
    hints.push(<span key="undo">{t.controls.undoHint}</span>);
    hints.push(<span key="clear">{t.controls.clearHint}</span>);
  } else if (stage === 'decision') {
    hints.push(<span key="decision">{t.controls.decisionHint}</span>);
  } else if (stage === 'review' || stage === 'transition') {
    hints.push(<span key="next">{t.controls.nextHint}</span>);
  }
  if (stage === 'ask' || stage === 'transition') {
    hints.push(<span key="pause">{t.controls.pauseHint}</span>);
  }

  return (
    <div className="flex flex-col gap-3">
      {(stage === 'ask' || stage === 'confirm') && mode !== 'compare' ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={onUndo} disabled={!hasChoice || paused}>
            <Undo2 className="size-4" aria-hidden />
            {t.controls.undo}
          </Button>
          <Button variant="ghost" onClick={onClear} disabled={!hasChoice || paused}>
            <Eraser className="size-4" aria-hidden />
            {t.controls.clear}
          </Button>
          <Button onClick={onConfirm} disabled={!choiceReady || paused}>
            <Check className="size-4" aria-hidden />
            {t.controls.confirm}
          </Button>
        </div>
      ) : null}

      {stage === 'review' || stage === 'transition' ? (
        <Button onClick={onNext} disabled={paused}>
          {t.controls.next}
          <ArrowRight className="size-4" aria-hidden />
        </Button>
      ) : null}

      {hints.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-muted">
          {hints.map((hint, index) => (
            <Hint key={index}>{hint}</Hint>
          ))}
        </div>
      ) : null}
    </div>
  );
}
