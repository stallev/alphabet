'use client';

import { useEffect, useState, type ReactNode } from 'react';

import { Feedback } from '@/games/timeline/components/Feedback';
import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import {
  ERROR_LIMITS,
  SECONDS_LIMITS,
  type EffectsPreferences,
  type ErrorLimit,
  type SecondsLimit,
} from '@/games/timeline/logic/types';
import {
  FEEDBACK_DURATION_MS,
  playFeedbackSound,
  type SoundKind,
} from '@/games/timeline/useFeedback';
import { useGameT } from '@/shared/i18n/GameI18nProvider';
import { format } from '@/shared/i18n/format';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/Button';

/**
 * Лимиты, время и сигналы, §1.1 UI. Отключение таймера не сбрасывает
 * флажки скорости блоков: их хранит программа.
 */

export interface OptionsProps {
  limit: ErrorLimit;
  seconds: SecondsLimit;
  effects: EffectsPreferences;
  onLimitChange: (value: ErrorLimit) => void;
  onSecondsChange: (value: SecondsLimit) => void;
  onEffectsChange: (patch: Partial<EffectsPreferences>) => void;
}

function ChoiceButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'h-11 rounded-ctl border px-3 text-sm font-semibold',
        active
          ? 'border-primary bg-primary text-primary-fg'
          : 'border-border bg-surface text-fg-muted hover:bg-surface-muted',
      )}
    >
      {children}
    </button>
  );
}

export interface EffectsFieldProps {
  effects: EffectsPreferences;
  onChange: (patch: Partial<EffectsPreferences>) => void;
}

/** Переключатели сигналов и их проверка; кнопки не запускают игру, §1.1 UI. */
export function EffectsField({ effects, onChange }: EffectsFieldProps) {
  const t = useGameT<TimelineDictionary>();
  const [preview, setPreview] = useState<SoundKind | null>(null);

  useEffect(() => {
    if (!preview) return;
    const timer = setTimeout(() => setPreview(null), FEEDBACK_DURATION_MS);
    return () => clearTimeout(timer);
  }, [preview]);

  const testEffects = (kind: SoundKind) => {
    if (effects.sound) playFeedbackSound(kind);
    setPreview(kind);
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-base font-bold text-fg">{t.options.title}</legend>
      {(
        [
          ['visuals', t.options.visuals],
          ['sound', t.options.sound],
        ] as const
      ).map(([key, label]) => (
        <label
          key={key}
          className="flex min-h-11 items-center gap-3 text-sm font-semibold text-fg"
        >
          <input
            type="checkbox"
            checked={effects[key]}
            onChange={(event) => onChange({ [key]: event.target.checked })}
            className="size-5 accent-primary"
          />
          {label}
        </label>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-fg-muted">{t.options.testEffects}</span>
        <Button variant="secondary" size="sm" onClick={() => testEffects('correct')}>
          {t.options.testCorrect}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => testEffects('wrong')}>
          {t.options.testWrong}
        </Button>
      </div>
      <Feedback kind={preview} visuals={effects.visuals} />
    </fieldset>
  );
}

export function Options({
  limit,
  seconds,
  effects,
  onLimitChange,
  onSecondsChange,
  onEffectsChange,
}: OptionsProps) {
  const t = useGameT<TimelineDictionary>();

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-base font-bold text-fg">{t.options.limit}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ERROR_LIMITS.map((value) => (
            <ChoiceButton
              key={value}
              active={limit === value}
              onClick={() => onLimitChange(value)}
            >
              {value}
            </ChoiceButton>
          ))}
          <ChoiceButton active={limit === null} onClick={() => onLimitChange(null)}>
            {t.options.limitNone}
          </ChoiceButton>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-base font-bold text-fg">{t.options.seconds}</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {SECONDS_LIMITS.map((value) => (
            <ChoiceButton
              key={value}
              active={seconds === value}
              onClick={() => onSecondsChange(value)}
            >
              {format(t.options.secondsValue, { count: value })}
            </ChoiceButton>
          ))}
          <ChoiceButton active={seconds === null} onClick={() => onSecondsChange(null)}>
            {t.options.noTimer}
          </ChoiceButton>
        </div>
      </fieldset>

      <EffectsField effects={effects} onChange={onEffectsChange} />
    </div>
  );
}
