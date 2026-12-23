import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

/**
 * Регрессия R08-T1: на экране перехода между блоками видны действия
 * «пауза» и «досрочный переход», причём кнопка перехода ровно одна и
 * вызывает next. Button подменяется, чтобы перехватить onClick без DOM.
 */

const captured = vi.hoisted(
  () => [] as { children?: unknown; onClick?: () => void; disabled?: boolean }[],
);

vi.mock('@/shared/ui/Button', () => ({
  Button: (props: { children?: unknown; onClick?: () => void; disabled?: boolean }) => {
    captured.push(props);
    return (
      <button type="button" onClick={props.onClick} disabled={props.disabled}>
        {props.children as ReactNode}
      </button>
    );
  },
}));

import { ru as portalRu } from '@/shared/i18n/dictionaries/ru';
import { GameI18nProvider } from '@/shared/i18n/GameI18nProvider';
import { I18nProvider } from '@/shared/i18n/I18nProvider';

import { Board, SCOREBOARD_BADGE_CONTRAST_CLASS } from './Board';
import { ru } from '../i18n/ru';
import type { Config, Dataset, Plan } from '../logic/types';
import { createTimelineStore } from '../store';

const dataset: Dataset = {
  slug: 'jesus',
  version: 1,
  events: [
    { id: 'e1', title: 'One', rank: 1, reference: 'r1', groups: [] },
    { id: 'e2', title: 'Two', rank: 2, reference: 'r2', groups: [] },
    { id: 'e3', title: 'Three', rank: 3, reference: 'r3', groups: [] },
  ],
};

const config: Config = {
  slug: 'jesus',
  version: 1,
  names: ['A', 'B'],
  limit: null,
  seconds: 30,
  blocks: [
    { mode: 'compare', count: 1, speed: true },
    { mode: 'line', count: 1, speed: true },
  ],
};

const plan: Plan = {
  generatorVersion: 1,
  seed: 5,
  blocks: [
    {
      mode: 'compare',
      questions: [{ mode: 'compare', left: 'e1', right: 'e2' }],
    },
    {
      mode: 'line',
      questions: [{ mode: 'line', line: ['e1', 'e2'], card: 'e3' }],
    },
  ],
};

function textOf(node: unknown): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (typeof node === 'object' && 'props' in node) {
    return textOf((node as { props: { children?: unknown } }).props.children);
  }
  return '';
}

/** Значение семантического токена из общей таблицы стилей. */
function token(name: string): string {
  const css = readFileSync(path.join(process.cwd(), 'shared/styles/tokens.css'), 'utf8');
  const match = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!match) throw new Error(`token ${name} is missing`);
  return match[1];
}

/** Контраст WCAG двух цветов #rrggbb. */
function contrast(first: string, second: string): number {
  const luminance = (hex: string) => {
    const channels = [1, 3, 5].map(
      (offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255,
    );
    const [r, g, b] = channels.map((value) =>
      value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('Board transition', () => {
  it('renders a single early-transition button that calls next', () => {
    const store = createTimelineStore();
    store.getState().startMatch({ config, dataset, plan, matchId: 'board-test' });
    store.getState().open(0);
    store.getState().pick(1, 1_000);
    expect(store.getState().match?.stage).toBe('transition');
    // SSR читает начальное состояние: для проверки текущего экрана
    // подставляем его снимок без подписки.
    store.getInitialState = store.getState;

    captured.length = 0;
    const html = renderToStaticMarkup(
      <I18nProvider locale="ru" dictionary={portalRu}>
        <GameI18nProvider value={ru}>
          <Board store={store} onRematch={() => {}} onChangeProgram={() => {}} />
        </GameI18nProvider>
      </I18nProvider>,
    );

    expect(html).toContain(ru.transition.title.split('{')[0].trim());
    expect(html).toContain(ru.controls.next);
    expect(html).toContain('bg-danger/10');
    expect(html).toContain('text-danger-fg');
    const nextButtons = captured.filter((props) =>
      textOf(props.children).includes(ru.controls.next),
    );
    expect(nextButtons).toHaveLength(1);

    nextButtons[0]?.onClick?.();
    expect(store.getState().match?.blockIndex).toBe(1);
    expect(store.getState().match?.stage).toBe('ready');
  });
});

describe('Board error badge contrast', () => {
  it('keeps the shared badge override at WCAG AA', () => {
    expect(SCOREBOARD_BADGE_CONTRAST_CLASS).toContain(
      "[&_span[class*='bg-danger/10']]",
    );
    expect(SCOREBOARD_BADGE_CONTRAST_CLASS).toContain('text-danger-fg');
    // Метка ошибок на активной карточке: сплошной danger и danger-fg.
    expect(contrast(token('danger'), token('danger-fg'))).toBeGreaterThanOrEqual(4.5);
  });
});
