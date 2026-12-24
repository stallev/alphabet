'use client';

import Link from 'next/link';
import { Clock, Users } from 'lucide-react';

import type { ActiveLocale, GameManifest, GameTag } from '@/shared/game-kit/manifest';
import { useLocale, useT } from '@/shared/i18n/I18nProvider';
import { plural } from '@/shared/i18n/plural';
import { Badge } from '@/shared/ui/Badge';
import { cn } from '@/shared/lib/cn';

import { GameTile } from './GameTile';

export interface GameCardProps {
  manifest: GameManifest;
  locale?: ActiveLocale;
}

export function GameCard({ manifest, locale: localeProp }: GameCardProps) {
  const contextLocale = useLocale();
  const locale = localeProp ?? contextLocale;
  const t = useT();
  const isComingSoon = manifest.status === 'coming-soon';
  const tags = manifest.tags.slice(0, 3);

  const teamsLabel = plural(locale, t.catalog.teams, manifest.teams.max)
    .replace('{min}', String(manifest.teams.min))
    .replace('{max}', String(manifest.teams.max));

  const durationLabel =
    manifest.durationMinutes != null
      ? `${manifest.durationMinutes.min}–${manifest.durationMinutes.max} ${t.catalog.minutes.replace('{count}', String(manifest.durationMinutes.max))}`
      : null;

  const body = (
    <article
      className={cn(
        'flex h-full flex-col overflow-hidden rounded-card border border-border bg-surface shadow-card transition-shadow',
        !isComingSoon && 'hover:shadow-card focus-within:ring-2 focus-within:ring-ring',
        isComingSoon && 'opacity-80',
      )}
      aria-disabled={isComingSoon || undefined}
    >
      <GameTile tile={manifest.tile} muted={isComingSoon} />
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 text-base font-bold text-fg">{manifest.title[locale]}</h3>
          {isComingSoon ? (
            <Badge variant="accent" className="text-sm">
              {t.catalog.comingSoon}
            </Badge>
          ) : null}
        </div>
        <p className="line-clamp-2 text-sm leading-snug text-fg-muted">{manifest.tagline[locale]}</p>
        <div className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <Badge key={tag} className="text-sm">
              {t.catalog.tags[tag as GameTag]}
            </Badge>
          ))}
        </div>
        <p className="mt-auto flex flex-wrap items-center gap-2.5 text-sm font-semibold text-fg-muted">
          <span className="inline-flex items-center gap-1">
            <Users className="size-4" aria-hidden />
            {teamsLabel}
          </span>
          {durationLabel ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="size-4" aria-hidden />
              {durationLabel}
            </span>
          ) : null}
          {manifest.minAge != null ? (
            <span>{t.catalog.age.replace('{minAge}', String(manifest.minAge))}</span>
          ) : null}
        </p>
        {!isComingSoon ? (
          <span className="sr-only">{t.catalog.play}</span>
        ) : null}
      </div>
    </article>
  );

  if (isComingSoon) {
    return body;
  }

  return (
    <div className="flex h-full flex-col gap-2">
      <Link
        href={`/${locale}/${manifest.slug}`}
        className="block flex-1 rounded-card focus-visible:outline-none"
      >
        {body}
      </Link>
      <Link
        href={`/${locale}/${manifest.slug}/rules`}
        className="inline-flex min-h-11 items-center justify-center self-start rounded-ctl border border-border bg-surface px-3 text-sm font-semibold text-fg transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        {t.catalog.rules}
      </Link>
    </div>
  );
}
