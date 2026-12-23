'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';

import { Board } from '@/games/timeline/components/Board';
import { ProgramDialog, buildRules } from '@/games/timeline/components/Dialogs';
import { Feedback } from '@/games/timeline/components/Feedback';
import { Lobby } from '@/games/timeline/components/Lobby';
import { Resume } from '@/games/timeline/components/Resume';
import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import type { State } from '@/games/timeline/logic/types';
import { TIMELINE_MANIFEST } from '@/games/timeline/manifest-data';
import { clearSnapshot, readSnapshot } from '@/games/timeline/storage';
import { createTimelineStore } from '@/games/timeline/store';
import { useCheckpoint } from '@/games/timeline/useCheckpoint';
import { useFeedback } from '@/games/timeline/useFeedback';
import { useInput } from '@/games/timeline/useInput';
import { createMatchSeed } from '@/games/timeline/usePreparation';
import type { ListDatasetsResponse } from '@/games/timeline/validators/catalog';
import type { Snapshot } from '@/games/timeline/validators/snapshot';
import type { ActiveLocale } from '@/shared/domain/locale';
import { GameShell } from '@/shared/game-kit/GameShell';
import type { GamePhase } from '@/shared/game-kit/types';
import { GameI18nProvider } from '@/shared/i18n/GameI18nProvider';

export interface TimelineClientProps {
  locale: ActiveLocale;
  dictionary: TimelineDictionary;
  initialResult: ListDatasetsResponse;
}

interface ResumeState {
  snapshot: Snapshot;
  state: State;
}

export function TimelineClient({ locale, dictionary, initialResult }: TimelineClientProps) {
  const [store] = useState(() => createTimelineStore());
  const match = useStore(store, (state) => state.match);
  const effects = useStore(store, (state) => state.effects);
  const config = useStore(store, (state) => state.config);
  const plan = useStore(store, (state) => state.plan);
  const storageNotice = useStore(store, (state) => state.storageNotice);
  const [programOpen, setProgramOpen] = useState(false);
  const [resume, setResume] = useState<ResumeState | null>(null);

  const feedback = useFeedback(store);
  useInput(store);
  useCheckpoint(store);

  // Вложенные диалоги удерживают одну паузу: закрытие последнего возвращает игру.
  const dialogDepth = useRef(0);
  const dialogPaused = useRef(false);

  const acquireDialogPause = useCallback(() => {
    const current = store.getState();
    if (!current.match || current.match.stage === 'finished') return;
    dialogDepth.current += 1;
    if (dialogDepth.current === 1 && !current.match.paused) {
      dialogPaused.current = true;
      current.pause('dialog', performance.now());
    }
  }, [store]);

  const releaseDialogPause = useCallback(() => {
    if (dialogDepth.current > 0) dialogDepth.current -= 1;
    if (dialogDepth.current > 0 || !dialogPaused.current) return;
    dialogPaused.current = false;
    const current = store.getState();
    if (current.match?.paused?.reason === 'dialog') current.resume(performance.now());
  }, [store]);

  const discardDialogPause = useCallback(() => {
    dialogDepth.current = 0;
    dialogPaused.current = false;
  }, []);

  // Снимок читается до нового старта; F5 восстанавливает партию на паузе.
  useEffect(() => {
    if (store.getState().match) return;
    const read = readSnapshot();
    if (read.status === 'ok') {
      setResume({ snapshot: read.snapshot, state: read.state });
    } else if (read.status === 'invalid') {
      store.getState().setStorageNotice('invalid');
    } else if (read.status === 'unavailable') {
      store.getState().setStorageNotice('unavailable');
    }
  }, [store]);

  useEffect(() => {
    if (match?.stage === 'finished') clearSnapshot();
  }, [match?.stage]);

  const handleExitOpenChange = useCallback(
    (open: boolean) => {
      if (open) acquireDialogPause();
      else releaseDialogPause();
    },
    [acquireDialogPause, releaseDialogPause],
  );

  const handleExitConfirmed = useCallback(() => {
    discardDialogPause();
    store.getState().reset();
    clearSnapshot();
  }, [discardDialogPause, store]);

  const openProgram = useCallback(() => {
    acquireDialogPause();
    setProgramOpen(true);
  }, [acquireDialogPause]);

  const closeProgram = useCallback(() => {
    setProgramOpen(false);
    releaseDialogPause();
  }, [releaseDialogPause]);

  const handleProgramExit = useCallback(() => {
    setProgramOpen(false);
    discardDialogPause();
    store.getState().reset();
    clearSnapshot();
  }, [discardDialogPause, store]);

  const handleRematch = useCallback(() => {
    store.getState().rematch(createMatchSeed(), crypto.randomUUID());
  }, [store]);

  const handleChangeProgram = useCallback(() => {
    store.getState().reset();
    clearSnapshot();
  }, [store]);

  const handleRestoreContinue = useCallback(() => {
    if (!resume) return;
    store.getState().restoreMatch({
      config: resume.snapshot.config,
      effects: resume.snapshot.effects,
      dataset: resume.snapshot.dataset,
      plan: resume.snapshot.plan,
      match: resume.state,
    });
    setResume(null);
  }, [resume, store]);

  const handleRestoreRestart = useCallback(() => {
    clearSnapshot();
    setResume(null);
  }, []);

  const phase: GamePhase = !match
    ? 'lobby'
    : match.stage === 'finished'
      ? 'finished'
      : match.paused
        ? 'paused'
        : 'playing';

  return (
    <GameI18nProvider value={dictionary}>
      <GameShell
        manifest={TIMELINE_MANIFEST}
        phase={phase}
        pausedOverlay={false}
        rules={config ? buildRules(dictionary, config) : undefined}
        onRulesOpenChange={handleExitOpenChange}
        onExitOpenChange={handleExitOpenChange}
        onExitConfirmed={match ? handleExitConfirmed : undefined}
        headerActions={
          match ? (
            <button
              type="button"
              role="menuitem"
              onClick={openProgram}
              className="flex w-full min-h-11 items-center rounded-ctl px-3 text-left text-sm font-semibold text-fg hover:bg-bg"
            >
              {dictionary.programDialog.open}
            </button>
          ) : undefined
        }
      >
        {resume ? (
          <Resume
            snapshot={resume.snapshot}
            state={resume.state}
            onContinue={handleRestoreContinue}
            onRestart={handleRestoreRestart}
          />
        ) : match ? (
          <Board
            store={store}
            onRematch={handleRematch}
            onChangeProgram={handleChangeProgram}
          />
        ) : (
          <Lobby locale={locale} initialResult={initialResult} store={store} />
        )}
        {storageNotice ? (
          <p
            role="alert"
            className="mx-auto max-w-5xl px-4 pb-4 text-sm font-semibold text-danger"
          >
            {storageNotice === 'invalid'
              ? dictionary.storage.invalid
              : dictionary.storage.unavailable}
          </p>
        ) : null}
      </GameShell>

      {match && config && plan ? (
        <ProgramDialog
          open={programOpen}
          store={store}
          onClose={closeProgram}
          onExitConfirmed={handleProgramExit}
        />
      ) : null}

      <Feedback kind={feedback} visuals={effects.visuals} />
    </GameI18nProvider>
  );
}
