'use client';

import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import type { State } from '@/games/timeline/logic/types';
import type { Snapshot } from '@/games/timeline/validators/snapshot';
import { ScoreBoard, type ScoreBoardTeam } from '@/shared/game-kit/ScoreBoard';
import { format } from '@/shared/i18n/format';
import { useGameT } from '@/shared/i18n/GameI18nProvider';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';

/**
 * Восстановление после F5, §1.3 клиента: набор, номера блока и вопроса и
 * табло показываются даже при отказе чтения свежего каталога. Продолжение
 * открывает партию на паузе, начало заново удаляет снимок.
 */

export interface ResumeProps {
  snapshot: Snapshot;
  state: State;
  onContinue: () => void;
  onRestart: () => void;
}

export function Resume({ snapshot, state, onContinue, onRestart }: ResumeProps) {
  const t = useGameT<TimelineDictionary>();
  const { config, dataset, plan } = snapshot;
  const block = plan.blocks[state.blockIndex];
  const mode = block?.mode ?? config.blocks[state.blockIndex]?.mode ?? 'compare';
  const total = block?.questions.length ?? 0;

  const teams: ScoreBoardTeam[] = config.names.map((name, index) => ({
    id: String(index),
    name,
    score: state.teams[index]?.score ?? 0,
    errors: state.teams[index]?.errors ?? 0,
    eliminated:
      config.limit !== null && (state.teams[index]?.errors ?? 0) >= config.limit,
    colorIndex: index,
  }));

  return (
    <Dialog open onClose={onContinue} title={t.resume.title} closeOnBackdrop={false}>
      <div className="flex flex-col gap-4">
        <p className="text-sm font-semibold text-fg">
          {format(t.resume.dataset, {
            dataset: t.dataset[dataset.slug as keyof TimelineDictionary['dataset']] ?? dataset.slug,
          })}
        </p>
        <p className="text-sm text-fg-muted">
          {format(t.resume.progress, {
            block: state.blockIndex + 1,
            blocks: plan.blocks.length,
            question: state.questionIndex + 1,
            total,
            mode: t.modes[mode],
          })}
        </p>
        <ScoreBoard
          teams={teams}
          activeTeamId={String(state.teamIndex)}
          modeLabel={t.modes[mode]}
          errorsLabel={t.board.errors}
          eliminatedLabel={t.board.eliminated}
        />
        <p className="text-sm text-fg-muted">{t.resume.hint}</p>
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onRestart}>
            {t.resume.restart}
          </Button>
          <Button onClick={onContinue}>{t.resume.continue}</Button>
        </div>
      </div>
    </Dialog>
  );
}
