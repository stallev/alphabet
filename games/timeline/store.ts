import { createStore, type StoreApi } from 'zustand/vanilla';

import { createMatch, reduce } from './logic/match';
import { isPreparationError, prepare } from './logic/prepare';
import {
  NO_EFFECTS,
  type Action,
  type Config,
  type Dataset,
  type Effects,
  type EffectsPreferences,
  type PauseReason,
  type Plan,
  type StartMatchInput,
  type State,
} from './logic/types';

/**
 * Фабрика Zustand для одной смонтированной игры, §1.1 клиента.
 * Глобального состояния нет: каждый вызов создаёт независимый store.
 * config, effects, dataset, Plan и State хранятся отдельными полями.
 * Подключение sessionStorage отложено до фазы F.
 */

export type TimelineStatus = 'lobby' | 'playing' | 'finished';

/** Предупреждение о сохранении: игра продолжается в памяти, §1.3 клиента. */
export type StorageNotice = 'unavailable' | 'invalid';

export interface RestoreMatchInput {
  config: Config;
  effects: EffectsPreferences;
  dataset: Dataset;
  plan: Plan;
  match: State;
}

export interface TimelineStoreState {
  config: Config | null;
  effects: EffectsPreferences;
  dataset: Dataset | null;
  plan: Plan | null;
  match: State | null;
  status: TimelineStatus;
  storageNotice: StorageNotice | null;
  startMatch(input: StartMatchInput): void;
  restoreMatch(input: RestoreMatchInput): void;
  /** Новая партия той же программы с новым seed; при отказе финал сохраняется. */
  rematch(seed: number, matchId: string): boolean;
  setStorageNotice(notice: StorageNotice | null): void;
  dispatch(action: Action): Effects;
  setEffects(patch: Partial<EffectsPreferences>): void;
  open(at: number): Effects;
  tick(at: number): Effects;
  pause(reason: PauseReason, at: number): Effects;
  resume(at: number): Effects;
  pick(pick: number, at: number): Effects;
  confirm(at: number): Effects;
  undo(at: number): Effects;
  clear(at: number): Effects;
  continueSeries(at: number): Effects;
  pass(at: number): Effects;
  next(at: number): Effects;
  reset(): void;
}

export type TimelineStore = StoreApi<TimelineStoreState>;

const DEFAULT_EFFECTS: EffectsPreferences = { sound: true, visuals: true };

function actionTarget(match: State, at: number) {
  return { matchId: match.matchId, revision: match.revision, at };
}

export function createTimelineStore(
  initialEffects: EffectsPreferences = DEFAULT_EFFECTS,
): TimelineStore {
  return createStore<TimelineStoreState>()((set, get) => ({
    config: null,
    effects: { ...initialEffects },
    dataset: null,
    plan: null,
    match: null,
    status: 'lobby',
    storageNotice: null,
    startMatch(input) {
      set({
        config: input.config,
        dataset: input.dataset,
        plan: input.plan,
        match: createMatch(input.config, input.dataset, input.plan, input.matchId),
        status: 'playing',
        storageNotice: null,
      });
    },
    restoreMatch(input) {
      set({
        config: input.config,
        effects: input.effects,
        dataset: input.dataset,
        plan: input.plan,
        // Служебные revision и отметки времени создаются заново, §1.3 клиента.
        match: {
          ...input.match,
          revision: 0,
          clockStartedAt: null,
          transitionStartedAt: null,
          paused: { reason: 'restore' },
        },
        status: 'playing',
        storageNotice: null,
      });
    },
    rematch(seed, matchId) {
      const { config, dataset } = get();
      if (!config || !dataset) return false;
      const plan = prepare(config, dataset, seed);
      if (isPreparationError(plan)) return false;
      set({
        plan,
        match: createMatch(config, dataset, plan, matchId),
        status: 'playing',
        storageNotice: null,
      });
      return true;
    },
    setStorageNotice(notice) {
      set({ storageNotice: notice });
    },
    dispatch(action) {
      const { config, dataset, plan, match } = get();
      if (!config || !dataset || !plan || !match) return NO_EFFECTS;
      const result = reduce(match, action, { config, dataset, plan });
      if (result.state !== match) {
        set({
          match: result.state,
          status: result.state.stage === 'finished' ? 'finished' : 'playing',
        });
      }
      return result.effects;
    },
    setEffects(patch) {
      set({ effects: { ...get().effects, ...patch } });
    },
    open(at) {
      const { match } = get();
      return match ? get().dispatch({ type: 'OPEN', ...actionTarget(match, at) }) : NO_EFFECTS;
    },
    tick(at) {
      const { match } = get();
      return match ? get().dispatch({ type: 'TICK', ...actionTarget(match, at) }) : NO_EFFECTS;
    },
    pause(reason, at) {
      const { match } = get();
      return match
        ? get().dispatch({ type: 'PAUSE', reason, ...actionTarget(match, at) })
        : NO_EFFECTS;
    },
    resume(at) {
      const { match } = get();
      return match ? get().dispatch({ type: 'RESUME', ...actionTarget(match, at) }) : NO_EFFECTS;
    },
    pick(pick, at) {
      const { match } = get();
      return match
        ? get().dispatch({ type: 'PICK', pick, ...actionTarget(match, at) })
        : NO_EFFECTS;
    },
    confirm(at) {
      const { match } = get();
      return match ? get().dispatch({ type: 'CONFIRM', ...actionTarget(match, at) }) : NO_EFFECTS;
    },
    undo(at) {
      const { match } = get();
      return match ? get().dispatch({ type: 'UNDO', ...actionTarget(match, at) }) : NO_EFFECTS;
    },
    clear(at) {
      const { match } = get();
      return match ? get().dispatch({ type: 'CLEAR', ...actionTarget(match, at) }) : NO_EFFECTS;
    },
    continueSeries(at) {
      const { match } = get();
      return match
        ? get().dispatch({ type: 'CONTINUE', ...actionTarget(match, at) })
        : NO_EFFECTS;
    },
    pass(at) {
      const { match } = get();
      return match ? get().dispatch({ type: 'PASS', ...actionTarget(match, at) }) : NO_EFFECTS;
    },
    next(at) {
      const { match } = get();
      return match ? get().dispatch({ type: 'NEXT', ...actionTarget(match, at) }) : NO_EFFECTS;
    },
    reset() {
      set({
        config: null,
        dataset: null,
        plan: null,
        match: null,
        status: 'lobby',
      });
    },
  }));
}
