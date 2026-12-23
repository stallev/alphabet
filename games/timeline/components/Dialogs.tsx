'use client';

import { useState } from 'react';
import { useStore } from 'zustand';

import { EffectsField } from '@/games/timeline/components/Options';
import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import type { Config } from '@/games/timeline/logic/types';
import type { TimelineStore } from '@/games/timeline/store';
import { ExitConfirmDialog } from '@/shared/game-kit/ExitConfirmDialog';
import type { RulesContent } from '@/shared/game-kit/types';
import { format } from '@/shared/i18n/format';
import { useGameT } from '@/shared/i18n/GameI18nProvider';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';

/**
 * Правила и программа партии, §1.3 UI и §1.4 клиента. Программа во время
 * партии показывает набор, блоки, эффекты и выход только через подтверждение.
 */

export function buildRules(
  t: TimelineDictionary,
  config: Config,
): RulesContent {
  const sections: RulesContent = config.blocks.map((block) => ({
    heading: t.modes[block.mode],
    body: (
      <p>
        {t.modeRules[block.mode]} {block.speed ? t.rules.speedOn : t.rules.speedOff}
      </p>
    ),
  }));

  sections.push({
    heading: t.rules.costHeading,
    body: <p>{t.rules.cost}</p>,
  });
  sections.push({
    heading: t.rules.keysHeading,
    body: <p>{t.rules.keys}</p>,
  });
  sections.push({
    heading: t.rules.winHeading,
    body: (
      <div className="flex flex-col gap-1">
        <p>{t.rules.win}</p>
        <p>
          {config.limit === null
            ? t.rules.limitNone
            : format(t.rules.limit, { count: config.limit })}
        </p>
        <p>
          {config.seconds === null
            ? t.rules.noTimer
            : format(t.rules.timer, { count: config.seconds })}
        </p>
      </div>
    ),
  });
  return sections;
}

export interface ProgramDialogProps {
  open: boolean;
  store: TimelineStore;
  onClose: () => void;
  onExitConfirmed: () => void;
}

export function ProgramDialog({ open, store, onClose, onExitConfirmed }: ProgramDialogProps) {
  const t = useGameT<TimelineDictionary>();
  const config = useStore(store, (state) => state.config);
  const plan = useStore(store, (state) => state.plan);
  const effects = useStore(store, (state) => state.effects);
  const [exitOpen, setExitOpen] = useState(false);

  if (!config || !plan) return null;

  return (
    <>
      <Dialog open={open} onClose={onClose} title={t.programDialog.title}>
        <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto pr-1">
          <ol className="flex flex-col gap-2">
            {plan.blocks.map((block, index) => (
              <li
                key={index}
                className="flex flex-wrap items-center justify-between gap-2 rounded-ctl border border-border bg-bg px-3 py-2"
              >
                <span className="text-sm font-bold text-fg">
                  {format(t.programDialog.block, {
                    n: index + 1,
                    mode: t.modes[block.mode],
                  })}
                </span>
                <span className="text-sm text-fg-muted">
                  {format(t.programDialog.questions, { count: block.questions.length })} ·{' '}
                  {config.blocks[index]?.speed ? t.programDialog.speed : t.programDialog.noSpeed}
                </span>
              </li>
            ))}
          </ol>
          <p className="text-sm text-fg-muted">
            {format(t.programDialog.teams, { teams: config.names.join(', ') })}
          </p>
          <EffectsField
            effects={effects}
            onChange={(patch) => store.getState().setEffects(patch)}
          />
        </div>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button variant="danger" onClick={() => setExitOpen(true)}>
            {t.programDialog.toSettings}
          </Button>
          <Button onClick={onClose}>{t.programDialog.close}</Button>
        </div>
      </Dialog>

      <ExitConfirmDialog
        open={exitOpen}
        onStay={() => setExitOpen(false)}
        onConfirm={() => {
          setExitOpen(false);
          onExitConfirmed();
        }}
        title={t.programDialog.exitTitle}
        body={t.programDialog.exitBody}
        confirmLabel={t.programDialog.exitConfirm}
      />
    </>
  );
}
