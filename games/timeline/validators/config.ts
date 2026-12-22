import { z } from 'zod';

import { MODES, type Config } from '../logic/types';

/**
 * Настройки партии Timeline, §1.1 движка и §1.1 клиента.
 * Имена нормализуются: trim, схлопывание пробелов, NFC; сравнение без учёта
 * регистра и лишних пробелов. Флаги скорости сохраняются и без таймера.
 */

export const TEAM_NAME_MAX = 20;

const WHITESPACE = /\s+/gu;
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F]/u;

export function normalizeTeamName(value: string): string {
  return value.replace(WHITESPACE, ' ').trim().normalize('NFC');
}

/** Ключ сравнения имён: NFC и ru-локаль без учёта регистра. */
export function teamNameKey(value: string): string {
  return normalizeTeamName(value).normalize('NFC').toLocaleLowerCase('ru');
}

export function teamNameIssues(value: string): string[] {
  const normalized = normalizeTeamName(value);
  const issues: string[] = [];
  if (normalized.length === 0) issues.push('NAME_EMPTY');
  if (normalized.length > TEAM_NAME_MAX) issues.push('NAME_TOO_LONG');
  if (CONTROL_CHARS.test(normalized)) issues.push('NAME_CONTROL');
  return issues;
}

export const blockConfigSchema = z.strictObject({
  mode: z.enum(MODES),
  count: z.number().int().min(1).max(99),
  speed: z.boolean(),
});

export const configSchema = z
  .strictObject({
    slug: z.string().min(1),
    version: z.number().int().positive(),
    names: z.array(z.string()).min(2).max(3),
    limit: z.union([z.literal(1), z.literal(3), z.literal(5), z.null()]),
    seconds: z.union([
      z.literal(10),
      z.literal(15),
      z.literal(30),
      z.literal(45),
      z.literal(60),
      z.null(),
    ]),
    blocks: z.array(blockConfigSchema).min(1).max(5),
  })
  .superRefine((config, ctx) => {
    config.names.forEach((name, index) => {
      for (const message of teamNameIssues(name)) {
        ctx.addIssue({ code: 'custom', message, path: ['names', index] });
      }
    });
    const keys = config.names.map(teamNameKey);
    if (new Set(keys).size !== keys.length) {
      ctx.addIssue({ code: 'custom', message: 'NAME_DUPLICATE', path: ['names'] });
    }
    const modes = config.blocks.map((block) => block.mode);
    if (new Set(modes).size !== modes.length) {
      ctx.addIssue({ code: 'custom', message: 'MODE_DUPLICATE', path: ['blocks'] });
    }
  });

export type ConfigInput = z.infer<typeof configSchema>;

export type ConfigValidation =
  | { ok: true; config: Config }
  | { ok: false; issues: string[] };

export function normalizeConfig(config: ConfigInput): Config {
  return { ...config, names: config.names.map(normalizeTeamName) };
}

/** Проверка формы настроек; успех возвращает нормализованную копию. */
export function validateConfig(input: unknown): ConfigValidation {
  const parsed = configSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues.map((issue) => issue.message) };
  }
  return { ok: true, config: normalizeConfig(parsed.data) };
}
