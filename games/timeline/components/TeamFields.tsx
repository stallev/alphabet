'use client';

import { useState } from 'react';

import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import {
  TEAM_NAME_MAX,
  normalizeTeamName,
  teamNameKey,
} from '@/games/timeline/validators/config';
import { useGameT } from '@/shared/i18n/GameI18nProvider';
import { format } from '@/shared/i18n/format';
import { cn } from '@/shared/lib/cn';
import { Input } from '@/shared/ui/Input';

/**
 * Имена и число команд, §1.1 клиента и UI. Скрытые имена сохраняются
 * в форме и не участвуют в проверке; сравнение без учёта регистра и пробелов.
 */

export const TEAM_COUNT_OPTIONS = [2, 3, 4, 5] as const;
export const MAX_TEAMS = TEAM_COUNT_OPTIONS[TEAM_COUNT_OPTIONS.length - 1];

export interface TeamNameIssue {
  nameRequired?: boolean;
  nameLength?: boolean;
  duplicateName?: boolean;
}

const TEAM_DOT_CLASSES = [
  'bg-team-1',
  'bg-team-2',
  'bg-team-3',
  'bg-team-4',
  'bg-team-5',
] as const;

export function teamNameIssues(
  names: readonly string[],
  count: number,
): (TeamNameIssue | null)[] {
  const visible = names.slice(0, count).map(normalizeTeamName);
  const keys = visible.map(teamNameKey);
  return visible.map((name, index) => {
    const issue: TeamNameIssue = {};
    if (name.length === 0) issue.nameRequired = true;
    if (name.length > TEAM_NAME_MAX) issue.nameLength = true;
    if (keys.filter((key) => key === keys[index]).length > 1) {
      issue.duplicateName = true;
    }
    return Object.keys(issue).length > 0 ? issue : null;
  });
}

export function teamNamesValid(names: readonly string[], count: number): boolean {
  return teamNameIssues(names, count).every((issue) => issue === null);
}

export interface TeamFieldsProps {
  count: number;
  names: readonly string[];
  onCountChange: (count: number) => void;
  onNameChange: (index: number, value: string) => void;
}

export function TeamFields({
  count,
  names,
  onCountChange,
  onNameChange,
}: TeamFieldsProps) {
  const t = useGameT<TimelineDictionary>();
  const [touched, setTouched] = useState<boolean[]>(() => Array.from({ length: MAX_TEAMS }, () => false));
  const issues = teamNameIssues(names, count);

  const issueText = (issue: TeamNameIssue | null, index: number): string | undefined => {
    if (!issue) return undefined;
    if (issue.nameRequired) return touched[index] ? t.teams.nameRequired : undefined;
    if (issue.nameLength) return t.teams.nameLength;
    if (issue.duplicateName) return t.teams.duplicateName;
    return undefined;
  };

  return (
    <fieldset className="flex min-w-0 flex-col gap-4">
      <legend className="text-base font-bold text-fg">{t.teams.title}</legend>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold text-fg">{t.teams.count}</span>
        <div className="grid grid-cols-4 gap-2">
          {TEAM_COUNT_OPTIONS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={count === value}
              onClick={() => onCountChange(value)}
              className={cn(
                'h-11 rounded-ctl border px-3 text-sm font-semibold',
                count === value
                  ? 'border-primary bg-primary text-primary-fg'
                  : 'border-border bg-surface text-fg-muted hover:bg-surface-muted',
              )}
            >
              {value}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3">
        {Array.from({ length: count }, (_, index) => (
          <div key={index} className="flex items-end gap-2">
            <span
              className={cn(
                'mb-3 size-3 shrink-0 rounded-full',
                TEAM_DOT_CLASSES[index % TEAM_DOT_CLASSES.length],
              )}
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <Input
                label={format(t.teams.name, { n: index + 1 })}
                value={names[index] ?? ''}
                maxLength={TEAM_NAME_MAX}
                autoComplete="off"
                onBlur={() => setTouched((current) => current.map((value, at) => (at === index ? true : value)))}
                onChange={(event) => {
                  if (!touched[index]) {
                    setTouched((current) => current.map((value, at) => (at === index ? true : value)));
                  }
                  onNameChange(index, event.target.value);
                }}
                error={issueText(issues[index] ?? null, index)}
              />
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
