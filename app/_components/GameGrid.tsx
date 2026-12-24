import type { ActiveLocale, GameManifest } from '@/shared/game-kit/manifest';

import { GameCard } from './GameCard';

export interface GameGridProps {
  games: GameManifest[];
  locale: ActiveLocale;
}

export function GameGrid({ games, locale }: GameGridProps) {
  return (
    <ul className="mt-6 grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-3 xl:gap-8">
      {games.map((manifest) => (
        <li key={manifest.slug} className="h-full max-w-xs md:max-w-none">
          <GameCard manifest={manifest} locale={locale} />
        </li>
      ))}
    </ul>
  );
}
