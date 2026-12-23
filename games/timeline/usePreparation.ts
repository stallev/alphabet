'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { isPreparationError, prepare } from '@/games/timeline/logic/prepare';
import type {
  Config,
  Dataset,
  Mode,
  StartMatchInput,
} from '@/games/timeline/logic/types';
import { getDataset } from '@/games/timeline/server/actions/get-dataset';
import { parseGetDatasetResponse } from '@/games/timeline/validators/catalog';
import type { ActiveLocale } from '@/shared/domain/locale';

/**
 * Подготовка партии, §1.2 клиента и §1.1 UI. Синхронный захват попытки,
 * отрисовка busy, чтение выбранной версии, сборка и проверка плана.
 * Устаревший ответ никогда не заменяет партию.
 */

export const PREPARATION_TIMEOUT_MS = 15_000;

export interface AttemptGateState {
  current: number;
  inFlight: number | null;
}

export const IDLE_ATTEMPT_GATE: AttemptGateState = { current: 0, inFlight: null };

/** Вторая попытка при уже идущей игнорируется: один запрос на запуск. */
export function beginAttempt(
  state: AttemptGateState,
): { state: AttemptGateState; attemptId: number } | null {
  if (state.inFlight !== null) return null;
  const attemptId = state.current + 1;
  return { state: { current: attemptId, inFlight: attemptId }, attemptId };
}

export function invalidateAttempt(state: AttemptGateState): AttemptGateState {
  if (state.inFlight === null) return state;
  return { current: state.current + 1, inFlight: null };
}

export function isCurrentAttempt(state: AttemptGateState, attemptId: number): boolean {
  return state.current === attemptId;
}

/** Завершает только текущую попытку; чужой ответ возвращает settled: false. */
export function settleAttempt(
  state: AttemptGateState,
  attemptId: number,
): { state: AttemptGateState; settled: boolean } {
  if (state.inFlight !== attemptId) return { state, settled: false };
  return { state: { ...state, inFlight: null }, settled: true };
}

export function preparationTimedOut(
  startedAt: number,
  at: number,
  timeoutMs: number = PREPARATION_TIMEOUT_MS,
): boolean {
  return at - startedAt >= timeoutMs;
}

export type PreparationFailure =
  | { code: 'NO_PLAN'; mode: Mode }
  | { code: 'INVALID_DATA' }
  | { code: 'READ_FAILED' };

export interface DatasetSelection {
  slug: string;
  version: number;
}

export interface UsePreparationOptions {
  locale: ActiveLocale;
  selection: DatasetSelection | null;
  onPrepared: (input: StartMatchInput) => void;
}

export interface UsePreparationResult {
  busy: boolean;
  failure: PreparationFailure | null;
  prepareMatch: (config: Config) => Promise<void>;
  clearFailure: () => void;
}

const TIMED_OUT = Symbol('timed-out');

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T | typeof TIMED_OUT> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<typeof TIMED_OUT>((resolve) => {
        timer = setTimeout(() => resolve(TIMED_OUT), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => resolve());
      return;
    }
    setTimeout(resolve, 0);
  });
}

/** Новый seed партии из криптографического источника, границы uint32. */
export function createMatchSeed(): number {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return values[0];
}

export function usePreparation({
  locale,
  selection,
  onPrepared,
}: UsePreparationOptions): UsePreparationResult {
  const gateRef = useRef<AttemptGateState>(IDLE_ATTEMPT_GATE);
  const selectionRef = useRef<DatasetSelection | null>(selection);
  const onPreparedRef = useRef(onPrepared);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<PreparationFailure | null>(null);

  useEffect(() => {
    onPreparedRef.current = onPrepared;
  }, [onPrepared]);

  useEffect(() => {
    const previous = selectionRef.current;
    selectionRef.current = selection;
    if (
      previous !== null &&
      selection !== null &&
      (previous.slug !== selection.slug || previous.version !== selection.version)
    ) {
      gateRef.current = invalidateAttempt(gateRef.current);
      setBusy(false);
    }
  }, [selection]);

  const clearFailure = useCallback(() => setFailure(null), []);

  const prepareMatch = useCallback(
    async (config: Config) => {
      const begun = beginAttempt(gateRef.current);
      if (begun === null) return;
      gateRef.current = begun.state;
      const attemptId = begun.attemptId;
      const requested = selectionRef.current;
      if (requested === null) {
        setFailure({ code: 'READ_FAILED' });
        return;
      }

      setFailure(null);
      setBusy(true);
      // Браузер должен успеть показать busy до сетевого запроса, §1.2 клиента.
      await nextFrame();

      let response: Awaited<ReturnType<typeof getDataset>> | typeof TIMED_OUT;
      try {
        response = await withTimeout(
          getDataset({ slug: requested.slug, version: requested.version, locale }),
          PREPARATION_TIMEOUT_MS,
        );
      } catch {
        response = TIMED_OUT;
      }

      const settled = settleAttempt(gateRef.current, attemptId);
      gateRef.current = settled.state;
      const stillSelected =
        selectionRef.current?.slug === requested.slug &&
        selectionRef.current?.version === requested.version;
      if (!settled.settled || !stillSelected) return;

      setBusy(false);

      if (response === TIMED_OUT) {
        setFailure({ code: 'READ_FAILED' });
        return;
      }
      const parsed = parseGetDatasetResponse(response);
      if (parsed === null || (parsed.ok === false && parsed.code === 'INVALID_DATA')) {
        setFailure({ code: 'INVALID_DATA' });
        return;
      }
      if (!parsed.ok) {
        setFailure({ code: 'READ_FAILED' });
        return;
      }

      const dataset: Dataset = {
        slug: parsed.data.slug,
        version: parsed.data.version,
        events: parsed.data.events,
      };
      const plan = prepare(config, dataset, createMatchSeed());
      if (isPreparationError(plan)) {
        setFailure(
          plan.code === 'NO_PLAN'
            ? { code: 'NO_PLAN', mode: plan.mode ?? config.blocks[0].mode }
            : { code: 'INVALID_DATA' },
        );
        return;
      }
      onPreparedRef.current({
        config,
        dataset,
        plan,
        matchId: crypto.randomUUID(),
      });
    },
    [locale],
  );

  return { busy, failure, prepareMatch, clearFailure };
}
