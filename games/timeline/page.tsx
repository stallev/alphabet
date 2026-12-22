import { connection } from 'next/server';

import { TimelineClient } from '@/games/timeline/TimelineClient';
import { en } from '@/games/timeline/i18n/en';
import { ru } from '@/games/timeline/i18n/ru';
import { listPublishedDatasets } from '@/games/timeline/server/catalog.server';
import type { ActiveLocale, GamePageProps } from '@/shared/game-kit/manifest';

function toActiveLocale(locale: GamePageProps['locale']): ActiveLocale {
  return locale === 'en' ? 'en' : 'ru';
}

export default async function TimelineGamePage({ locale }: GamePageProps) {
  const activeLocale = toActiveLocale(locale);
  const dictionary = activeLocale === 'en' ? en : ru;

  await connection();
  const initialResult = await listPublishedDatasets(activeLocale);

  return (
    <TimelineClient
      locale={activeLocale}
      dictionary={dictionary}
      initialResult={initialResult}
    />
  );
}
