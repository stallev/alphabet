'use client';

import { DatasetPicker } from '@/games/timeline/components/DatasetPicker';
import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import { TIMELINE_MANIFEST } from '@/games/timeline/manifest-data';
import type { ListDatasetsResponse } from '@/games/timeline/validators/catalog';
import type { ActiveLocale } from '@/shared/domain/locale';
import { GameShell } from '@/shared/game-kit/GameShell';
import { GameI18nProvider } from '@/shared/i18n/GameI18nProvider';

export interface TimelineClientProps {
  locale: ActiveLocale;
  dictionary: TimelineDictionary;
  initialResult: ListDatasetsResponse;
}

export function TimelineClient({
  locale,
  dictionary,
  initialResult,
}: TimelineClientProps) {
  return (
    <GameI18nProvider value={dictionary}>
      <GameShell manifest={TIMELINE_MANIFEST} phase="lobby">
        <DatasetPicker locale={locale} initialResult={initialResult} />
      </GameShell>
    </GameI18nProvider>
  );
}
