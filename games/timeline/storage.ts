import { isPreparationError, prepare } from './logic/prepare';
import { replayMatch } from './logic/replay';
import type { State } from './logic/types';
import {
  SNAPSHOT_STORAGE_KEY,
  parseSnapshot,
  type Snapshot,
} from './validators/snapshot';

/**
 * Контрольная точка в sessionStorage, §1.3 клиента. Ошибки доступа и квоты
 * перехватываются: игра продолжается в памяти, а снимок считается
 * недоступным. Повреждённый или несогласованный снимок удаляется.
 */

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type SnapshotRead =
  | { status: 'empty' }
  | { status: 'unavailable' }
  | { status: 'invalid' }
  | { status: 'ok'; snapshot: Snapshot; state: State };

export type StorageWrite = 'ok' | 'unavailable';

function defaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function removeQuietly(storage: StorageLike): void {
  try {
    storage.removeItem(SNAPSHOT_STORAGE_KEY);
  } catch {
    // Удалить устаревшую копию не удалось; сообщение уже дано.
  }
}

export function writeSnapshot(raw: string, storage?: StorageLike | null): StorageWrite {
  const target = storage ?? defaultStorage();
  if (!target) return 'unavailable';
  try {
    target.setItem(SNAPSHOT_STORAGE_KEY, raw);
    return 'ok';
  } catch {
    removeQuietly(target);
    return 'unavailable';
  }
}

export function readSnapshot(storage?: StorageLike | null): SnapshotRead {
  const target = storage ?? defaultStorage();
  if (!target) return { status: 'unavailable' };
  let raw: string | null;
  try {
    raw = target.getItem(SNAPSHOT_STORAGE_KEY);
  } catch {
    removeQuietly(target);
    return { status: 'unavailable' };
  }
  if (raw === null) return { status: 'empty' };

  const parsed = parseSnapshot(raw);
  if (!parsed.ok) {
    removeQuietly(target);
    return { status: 'invalid' };
  }
  const snapshot = parsed.snapshot;
  try {
    // План перестраивается из снимка DTO и seed и сверяется структурно, §1.3.
    const rebuilt = prepare(snapshot.config, snapshot.dataset, snapshot.plan.seed);
    if (
      isPreparationError(rebuilt) ||
      JSON.stringify(rebuilt) !== JSON.stringify(snapshot.plan)
    ) {
      removeQuietly(target);
      return { status: 'invalid' };
    }
    const replay = replayMatch({
      config: snapshot.config,
      dataset: snapshot.dataset,
      plan: snapshot.plan,
      matchId: snapshot.matchId,
      saved: snapshot.state,
    });
    if (!replay.ok) {
      removeQuietly(target);
      return { status: 'invalid' };
    }
    return { status: 'ok', snapshot, state: replay.state };
  } catch {
    // Битые ссылки или индексы: тот же отказ без исключения, §1.3 клиента.
    removeQuietly(target);
    return { status: 'invalid' };
  }
}

export function clearSnapshot(storage?: StorageLike | null): boolean {
  const target = storage ?? defaultStorage();
  if (!target) return false;
  try {
    target.removeItem(SNAPSHOT_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
