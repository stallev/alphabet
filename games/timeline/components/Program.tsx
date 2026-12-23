'use client';

import { ArrowDown, ArrowUp, ChevronDown, Minus, Plus, X } from 'lucide-react';
import { useRef } from 'react';

import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import type { Mode } from '@/games/timeline/logic/types';
import { useGameT } from '@/shared/i18n/GameI18nProvider';
import { format } from '@/shared/i18n/format';
import { cn } from '@/shared/lib/cn';
import { IconButton } from '@/shared/ui/IconButton';

/**
 * Программа партии, §1.1 UI: не больше пяти уникальных режимов,
 * перестановка стрелками, счётчик не округляет недопустимый ввод.
 */

export interface ProgramBlockDraft {
  mode: Mode;
  /** Строка ввода: пустое, дробное, 0 и 100 остаются как есть. */
  count: string;
  speed: boolean;
}

export const MODE_ORDER: readonly Mode[] = [
  'compare',
  'line',
  'restore',
  'repair',
  'insert',
];

const MAIN_MODES: readonly Mode[] = ['compare', 'line', 'restore', 'repair'];

const DEFAULT_COUNTS: Record<Mode, number> = {
  compare: 5,
  line: 10,
  restore: 5,
  repair: 5,
  insert: 5,
};

const DEFAULT_SPEED: Record<Mode, boolean> = {
  compare: true,
  line: true,
  restore: false,
  repair: false,
  insert: true,
};

export const DEFAULT_PROGRAM: readonly ProgramBlockDraft[] = [
  { mode: 'compare', count: '5', speed: true },
  { mode: 'line', count: '10', speed: true },
];

export function createProgramBlock(mode: Mode): ProgramBlockDraft {
  return { mode, count: String(DEFAULT_COUNTS[mode]), speed: DEFAULT_SPEED[mode] };
}

/** Целое 1–99 или null; строка проверяется целиком, без parseInt. */
export function blockQuestionCount(block: ProgramBlockDraft): number | null {
  const raw = block.count.trim();
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 99) return null;
  return value;
}

export function programQuestionTotal(blocks: readonly ProgramBlockDraft[]): number {
  return blocks.reduce((total, block) => total + (blockQuestionCount(block) ?? 0), 0);
}

export function programIsValid(blocks: readonly ProgramBlockDraft[]): boolean {
  return (
    blocks.length >= 1 &&
    blocks.length <= 5 &&
    blocks.every((block) => blockQuestionCount(block) !== null) &&
    new Set(blocks.map((block) => block.mode)).size === blocks.length
  );
}

export interface ProgramProps {
  blocks: readonly ProgramBlockDraft[];
  onChange: (blocks: ProgramBlockDraft[]) => void;
  /** При отключённом таймере флажки скорости недоступны, но сохраняются. */
  timerEnabled: boolean;
}

export function Program({ blocks, onChange, timerEnabled }: ProgramProps) {
  const t = useGameT<TimelineDictionary>();
  const toggleRefs = useRef<Partial<Record<Mode, HTMLButtonElement | null>>>({});
  const selected = new Set(blocks.map((block) => block.mode));
  const atLimit = blocks.length >= 5;

  const toggleMode = (mode: Mode) => {
    if (selected.has(mode)) {
      onChange(blocks.filter((block) => block.mode !== mode));
      toggleRefs.current[mode]?.focus();
      return;
    }
    if (atLimit) return;
    onChange([...blocks, createProgramBlock(mode)]);
  };

  const replaceBlock = (index: number, patch: Partial<ProgramBlockDraft>) => {
    onChange(blocks.map((block, at) => (at === index ? { ...block, ...patch } : block)));
  };

  const moveBlock = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    const held = next[index];
    next[index] = next[target];
    next[target] = held;
    onChange(next);
  };

  const stepCount = (index: number, delta: number) => {
    const block = blocks[index];
    const base = blockQuestionCount(block) ?? (delta > 0 ? 0 : 1);
    const value = Math.min(99, Math.max(1, base + delta));
    replaceBlock(index, { count: String(value) });
  };

  const renderToggle = (mode: Mode) => {
    const isSelected = selected.has(mode);
    return (
      <button
        key={mode}
        ref={(node) => {
          toggleRefs.current[mode] = node;
        }}
        type="button"
        onClick={() => toggleMode(mode)}
        disabled={!isSelected && atLimit}
        aria-label={format(
          isSelected ? t.lobby.removeMode : t.lobby.addMode,
          { mode: t.modes[mode] },
        )}
        className={cn(
          'flex min-h-11 items-center justify-between gap-2 rounded-ctl border px-3 py-2 text-sm font-semibold transition-colors',
          isSelected
            ? 'border-primary bg-primary/10 text-fg'
            : 'border-border bg-surface text-fg-muted hover:bg-surface-muted',
          'disabled:cursor-not-allowed disabled:opacity-50',
        )}
      >
        <span className="min-w-0 text-left">{t.modes[mode]}</span>
        {isSelected ? (
          <X className="size-4 shrink-0" aria-hidden />
        ) : (
          <Plus className="size-4 shrink-0" aria-hidden />
        )}
      </button>
    );
  };

  return (
    <section
      aria-labelledby="timeline-program-title"
      className="flex min-w-0 flex-col gap-4 rounded-card border border-border bg-surface p-5 text-fg shadow-card md:p-6"
    >
      <h2 id="timeline-program-title" className="text-xl font-bold">
        {t.lobby.programTitle}
      </h2>

      <div className="grid gap-2 sm:grid-cols-2">
        {MAIN_MODES.map(renderToggle)}
      </div>

      <details className="group rounded-ctl border border-border bg-bg">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm font-semibold text-fg-muted">
          {t.lobby.extraModes}
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="grid gap-2 border-t border-border p-3 sm:grid-cols-2">
          {renderToggle('insert')}
        </div>
      </details>

      {atLimit ? (
        <p className="text-sm text-fg-muted">{t.lobby.blocksLimit}</p>
      ) : null}

      {blocks.length === 0 ? (
        <p className="rounded-ctl border border-dashed border-border p-4 text-sm text-fg-muted">
          {t.program.empty}
        </p>
      ) : (
        <ol className="flex flex-col gap-3">
          {blocks.map((block, index) => {
            const count = blockQuestionCount(block);
            const invalid = count === null;
            const errorId = `program-${block.mode}-count-error`;
            return (
              <li
                key={block.mode}
                className="flex min-w-0 flex-col gap-3 rounded-ctl border border-border bg-bg p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex min-w-0 items-center gap-2 text-sm font-bold text-fg">
                    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs text-primary-fg">
                      {index + 1}
                    </span>
                    <span className="truncate">{t.modes[block.mode]}</span>
                  </span>
                  <span className="flex shrink-0 gap-1">
                    <IconButton
                      aria-label={t.lobby.moveUp}
                      disabled={index === 0}
                      onClick={() => moveBlock(index, -1)}
                    >
                      <ArrowUp className="size-4" aria-hidden />
                    </IconButton>
                    <IconButton
                      aria-label={t.lobby.moveDown}
                      disabled={index === blocks.length - 1}
                      onClick={() => moveBlock(index, 1)}
                    >
                      <ArrowDown className="size-4" aria-hidden />
                    </IconButton>
                  </span>
                </div>

                <div className="flex flex-wrap items-end gap-4">
                  <div className="flex min-w-0 flex-col gap-1">
                    <span
                      id={`${errorId}-label`}
                      className="text-xs font-bold tracking-wide text-fg-muted"
                    >
                      {t.program.count}
                    </span>
                    <div
                      className={cn(
                        'flex items-center overflow-hidden rounded-ctl border bg-surface',
                        invalid ? 'border-danger' : 'border-border',
                      )}
                    >
                      <button
                        type="button"
                        aria-label={`${t.program.count}: −`}
                        onClick={() => stepCount(index, -1)}
                        className="flex size-10 shrink-0 items-center justify-center text-fg-muted hover:bg-surface-muted"
                      >
                        <Minus className="size-4" aria-hidden />
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={block.count}
                        onChange={(event) => replaceBlock(index, { count: event.target.value })}
                        aria-labelledby={`${errorId}-label`}
                        aria-invalid={invalid || undefined}
                        aria-describedby={invalid ? errorId : undefined}
                        className="h-10 w-14 min-w-0 border-x border-border bg-transparent text-center text-base font-bold tabular-nums text-fg outline-none"
                      />
                      <button
                        type="button"
                        aria-label={`${t.program.count}: +`}
                        onClick={() => stepCount(index, 1)}
                        className="flex size-10 shrink-0 items-center justify-center text-fg-muted hover:bg-surface-muted"
                      >
                        <Plus className="size-4" aria-hidden />
                      </button>
                    </div>
                    {invalid ? (
                      <p id={errorId} role="alert" className="text-sm text-danger">
                        {t.program.countInvalid}
                      </p>
                    ) : null}
                  </div>

                  <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-fg">
                    <input
                      type="checkbox"
                      checked={block.speed}
                      disabled={!timerEnabled}
                      onChange={(event) =>
                        replaceBlock(index, { speed: event.target.checked })
                      }
                      className="size-5 accent-primary disabled:opacity-50"
                    />
                    <span className={cn(!timerEnabled && 'text-fg-muted')}>
                      {t.program.speed}
                    </span>
                  </label>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
