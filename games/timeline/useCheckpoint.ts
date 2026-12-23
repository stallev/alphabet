'use client';

import { useEffect } from 'react';

import { writeSnapshot } from './storage';
import type { TimelineStore } from './store';
import { createSnapshot, serializeSnapshot } from './validators/snapshot';

/**
 * Контрольная точка, §1.3 клиента: одна запись после старта, каждого
 * принятого дискретного действия и перехода, при паузе, скрытии вкладки,
 * pagehide и раз в секунду активного отсчёта. Тики визуализации не пишутся.
 */

export const CHECKPOINT_INTERVAL_MS = 1000;

export function useCheckpoint(store: TimelineStore): void {
  useEffect(() => {
    let lastWriteAt = 0;

    const write = () => {
      const state = store.getState();
      const { config, dataset, plan, match, effects } = state;
      if (!config || !dataset || !plan || !match || match.stage === 'finished') return;
      const result = writeSnapshot(
        serializeSnapshot(
          createSnapshot({
            matchId: match.matchId,
            config,
            effects,
            dataset,
            plan,
            state: match,
          }),
        ),
      );
      lastWriteAt = performance.now();
      if (result === 'unavailable') state.setStorageNotice('unavailable');
    };

    write();

    const unsubscribe = store.subscribe((state, previous) => {
      const match = state.match;
      if (!match) return;
      if (match === previous.match) return;
      // Тик меняет остаток без revision: пишется только дискретное действие.
      if (previous.match !== null && match.revision === previous.match.revision) return;
      write();
    });

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') write();
    };
    const onPageHide = () => write();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    const timer = setInterval(() => {
      const match = store.getState().match;
      if (!match) return;
      if (match.clockStartedAt === null && match.transitionStartedAt === null) return;
      if (performance.now() - lastWriteAt >= CHECKPOINT_INTERVAL_MS) write();
    }, CHECKPOINT_INTERVAL_MS);

    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      clearInterval(timer);
    };
  }, [store]);
}
