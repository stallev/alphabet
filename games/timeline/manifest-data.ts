import type { GameManifest } from '@/shared/game-kit/manifest';

export const TIMELINE_MANIFEST: GameManifest = {
  slug: 'timeline',
  title: { ru: 'Таймлайн', en: 'Timeline' },
  tagline: {
    ru: 'Собери историю библейских событий по порядку',
    en: 'Put Bible events in order together',
  },
  description: {
    ru: '«Таймлайн» — командная игра о хронологии библейских событий: расставьте карточки по порядку, найдите ошибку и восстановите историю. От двух до пяти команд играют на одном экране.',
    en: 'Timeline is a team game about the order of Bible events: sort the cards, spot the mistake and restore the story. Two to five teams play on one screen.',
  },
  status: 'active',
  tags: ['team', 'party'],
  teams: { min: 2, max: 5 },
  tile: { glyph: 'T', tone: 3 },
  order: 20,
};
