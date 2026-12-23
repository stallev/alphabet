'use client';

import { useCallback, useRef, useState } from 'react';
import { useStore } from 'zustand';

import { Board } from '@/games/timeline/components/Board';
import { Lobby } from '@/games/timeline/components/Lobby';
import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import { TIMELINE_MANIFEST } from '@/games/timeline/manifest-data';
import { createTimelineStore } from '@/games/timeline/store';
import { useInput } from '@/games/timeline/useInput';
import type { ListDatasetsResponse } from '@/games/timeline/validators/catalog';
import type { ActiveLocale } from '@/shared/domain/locale';
import { GameShell } from '@/shared/game-kit/GameShell';
import type { GamePhase } from '@/shared/game-kit/types';
import { GameI18nProvider } from '@/shared/i18n/GameI18nProvider';

export interface TimelineClientProps {
  locale: ActiveLocale;
  dictionary: TimelineDictionary;
  initialResult: ListDatasetsResponse;
}

export function TimelineClient({ locale, dictionary, initialResult }: TimelineClientProps) {
  const [store] = useState(() => createTimelineStore());
  const match = useStore(store, (state) => state.match);
  const dialogPausedRef = useRef(false);

  useInput(store);

  const phase: GamePhase = !match
    ? 'lobby'
    : match.stage === 'finished'
      ? 'finished'
      : match.paused
        ? 'paused'
        : 'playing';

  // Открытие окна выхода останавливает игру; закрытие возвращает прежнее состояние.
  const handleExitOpenChange = useCallback(
    (open: boolean) => {
      const current = store.getState();
      if (!current.match || current.match.stage === 'finished') return;
      if (open && !current.match.paused) {
        dialogPausedRef.current = true;
        current.pause('dialog', performance.now());
      } else if (!open && dialogPausedRef.current) {
        dialogPausedRef.current = false;
        current.resume(performance.now());
      }
    },
    [store],
  );

  const handleExitConfirmed = useCallback(() => {
    dialogPausedRef.current = false;
    store.getState().reset();
  }, [store]);

  return (
    <GameI18nProvider value={dictionary}>
      <GameShell
        manifest={TIMELINE_MANIFEST}
        phase={phase}
        pausedOverlay={false}
        onExitOpenChange={handleExitOpenChange}
        onExitConfirmed={match ? handleExitConfirmed : undefined}
      >
        {match ? (
          <Board store={store} />
        ) : (
          <Lobby locale={locale} initialResult={initialResult} store={store} />
        )}
      </GameShell>
    </GameI18nProvider>
  );
}
