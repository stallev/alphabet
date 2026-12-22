import { createStore, type StoreApi } from 'zustand/vanilla';

import { createMatch, reduce } from './logic/match';
import {
  NO_EFFECTS,
  type Action,
  type Config,
  type Dataset,
  type Effects,
  type EffectsPreferences,
  type Plan,
  type StartMatchInput,
  type State,
} from './logic/types';

/**
 * Фабрика Zustand для одной смонтированной игры, §1.1 клиента.
 * Глобального состояния нет: каждый вызов создаёт независимый store.
 * Подключение браузера и sessionStorage отложены до фазы F.
 */

export interface TimelineStoreState {
  config: Config | null;
  effects: EffectsPreferences;
  dataset: Dataset | null;
  plan: Plan | null;
  match: State | null;
  startMatch(input: StartMatchInput): void;
  dispatch(action: Action): Effects;
  setEffects(patch: Partial<EffectsPreferences>): void;
  reset(): void;
}

export type TimelineStore = StoreApi<TimelineStoreState>;

const DEFAULT_EFFECTS: EffectsPreferences = { sound: true, visuals: true };

export function createTimelineStore(
  initialEffects: EffectsPreferences = DEFAULT_EFFECTS,
): TimelineStore {
  return createStore<TimelineStoreState>()((set, get) => ({
    config: null,
    effects: { ...initialEffects },
    dataset: null,
    plan: null,
    match: null,
    startMatch(input) {
      set({
        config: input.config,
        dataset: input.dataset,
        plan: input.plan,
        match: createMatch(input.config, input.dataset, input.plan, input.matchId),
      });
    },
    dispatch(action) {
      const { config, dataset, plan, match } = get();
      if (!config || !dataset || !plan || !match) return NO_EFFECTS;
      const result = reduce(match, action, { config, dataset, plan });
      if (result.state !== match) set({ match: result.state });
      return result.effects;
    },
    setEffects(patch) {
      set({ effects: { ...get().effects, ...patch } });
    },
    reset() {
      set({ config: null, dataset: null, plan: null, match: null });
    },
  }));
}
