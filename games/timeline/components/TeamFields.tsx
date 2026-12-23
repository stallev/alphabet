'use client';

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
 * Имена и число команд, §1.1 клиента и UI. Скрытое третье имя сохраняется
 * в форме и не участвует в проверке; сравнение без учёта регистра и пробелов.
 */

export interface TeamNameIssue {
  nameRequired?: boolean;
  nameLength?: boolean;
  duplicateName?: boolean;
}

const TEAM_DOT_CLASSES = ['bg-team-1', 'bg-team-2', 'bg-team-3'] as const;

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
  const issues = teamNameIssues(names, count);

  const issueText = (issue: TeamNameIssue | null): string | undefined => {
    if (!issue) return undefined;
    if (issue.nameRequired) return t.teams.nameRequired;
    if (issue.nameLength) return t.teams.nameLength;
    if (issue.duplicateName) return t.teams.duplicateName;
    return undefined;
  };

  return (
    <fieldset className="flex min-w-0 flex-col gap-4">
      <legend className="text-base font-bold text-fg">{t.teams.title}</legend>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold text-fg">{t.teams.count}</span>
        <div className="flex gap-2">
          {[2, 3].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={count === value}
              onClick={() => onCountChange(value)}
              className={cn(
                'h-11 flex-1 rounded-ctl border px-3 text-sm font-semibold',
                count === value
                  ? 'border-primary bg-primary text-primary-fg'
                  : 'border-border bg-surface text-fg-muted hover:bg-surface-muted',
              )}
            >
              {value === 2 ? t.teams.countTwo : t.teams.countThree}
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
                onChange={(event) => onNameChange(index, event.target.value)}
                error={issueText(issues[index] ?? null)}
              />
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
