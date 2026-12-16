import { applyOperationToSnapshot, recomputeSnapshotDerivedFields } from './compute';
import {
  enqueueOutboxOperation,
  getOfflineSnapshot,
  listOutboxOperations,
  removeOutboxOperations,
  saveOfflineSnapshot,
} from './db';
import type {
  OfflineSnapshot,
  SyncAction,
  SyncEntity,
  SyncOperation,
} from './types';

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function isBrowserOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function isNetworkError(err: unknown): boolean {
  if (!isBrowserOnline()) return true;
  if (err instanceof TypeError) return true;
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('network request failed') ||
      msg.includes('load failed') ||
      msg.includes('offline')
    );
  }
  return false;
}

const inFlightSyncs = new Map<string, Promise<SyncResult>>();

export interface SyncResult {
  syncedCount: number;
  remainingCount: number;
  failedMessages: string[];
  snapshot: OfflineSnapshot | null;
  authError?: boolean;
  networkError?: boolean;
}

export async function loadSnapshotWithPending(
  userId: string,
  fallback?: OfflineSnapshot
): Promise<{ snapshot: OfflineSnapshot | null; pendingCount: number }> {
  const [stored, outbox] = await Promise.all([
    getOfflineSnapshot(userId),
    listOutboxOperations(userId),
  ]);

  let base = stored ?? fallback ?? null;
  if (!base) {
    return { snapshot: null, pendingCount: outbox.length };
  }

  if (!stored && fallback) {
    for (const op of outbox) {
      base = applyOperationToSnapshot(base, op);
    }
    await saveOfflineSnapshot(base);
  } else {
    base = recomputeSnapshotDerivedFields(base);
  }

  return { snapshot: base, pendingCount: outbox.length };
}

export async function applySnapshotLocallyWithoutQueue(
  userId: string,
  entity: SyncEntity,
  action: SyncAction,
  targetId: string,
  payload: Record<string, unknown>,
  fallbackSnapshot?: OfflineSnapshot
): Promise<OfflineSnapshot | null> {
  const existing = (await getOfflineSnapshot(userId)) ?? fallbackSnapshot;
  if (!existing) return null;

  const syntheticOp: SyncOperation = {
    opId: generateUuid(),
    userId,
    entity,
    action,
    targetId,
    payload,
    createdAt: new Date().toISOString(),
    retryCount: 0,
  };
  const updated = applyOperationToSnapshot(existing, syntheticOp);
  await saveOfflineSnapshot(updated);
  return updated;
}

export async function queueOfflineOperation(params: {
  userId: string;
  entity: SyncEntity;
  action: SyncAction;
  targetId: string;
  payload: Record<string, unknown>;
  fallbackSnapshot: OfflineSnapshot;
}): Promise<{ snapshot: OfflineSnapshot; op: SyncOperation; pendingCount: number }> {
  const op: SyncOperation = {
    opId: generateUuid(),
    userId: params.userId,
    entity: params.entity,
    action: params.action,
    targetId: params.targetId,
    payload: params.payload,
    createdAt: new Date().toISOString(),
    retryCount: 0,
  };

  await enqueueOutboxOperation(op);

  const current =
    (await getOfflineSnapshot(params.userId)) ?? params.fallbackSnapshot;
  const updated = applyOperationToSnapshot(current, op);
  await saveOfflineSnapshot(updated);

  const outbox = await listOutboxOperations(params.userId);
  return {
    snapshot: updated,
    op,
    pendingCount: outbox.length,
  };
}

export async function syncWithServer(
  userId: string,
  options: { hydrateIfEmpty?: boolean } = {}
): Promise<SyncResult> {
  const existingPromise = inFlightSyncs.get(userId);
  if (existingPromise) {
    return existingPromise;
  }

  const run = async (): Promise<SyncResult> => {
    if (!isBrowserOnline()) {
      const stored = await getOfflineSnapshot(userId);
      const outbox = await listOutboxOperations(userId);
      return {
        syncedCount: 0,
        remainingCount: outbox.length,
        failedMessages: [],
        snapshot: stored,
        networkError: true,
      };
    }

    const outbox = await listOutboxOperations(userId);

    if (outbox.length === 0) {
      if (options.hydrateIfEmpty === false) {
        const stored = await getOfflineSnapshot(userId);
        return {
          syncedCount: 0,
          remainingCount: 0,
          failedMessages: [],
          snapshot: stored,
        };
      }

      try {
        const res = await fetch('/api/sync', {
          method: 'GET',
          cache: 'no-store',
        });
        if (res.status === 401) {
          return {
            syncedCount: 0,
            remainingCount: 0,
            failedMessages: ['Sesi tidak valid. Silakan masuk kembali.'],
            snapshot: await getOfflineSnapshot(userId),
            authError: true,
          };
        }
        if (!res.ok) {
          return {
            syncedCount: 0,
            remainingCount: 0,
            failedMessages: [],
            snapshot: await getOfflineSnapshot(userId),
            networkError: true,
          };
        }
        const data = (await res.json()) as { snapshot: OfflineSnapshot };
        // Check if any ops were queued while GET /api/sync was in-flight
        const freshOutbox = await listOutboxOperations(userId);
        let merged = recomputeSnapshotDerivedFields(data.snapshot);
        for (const pendingOp of freshOutbox) {
          merged = applyOperationToSnapshot(merged, pendingOp);
        }
        await saveOfflineSnapshot(merged);
        return {
          syncedCount: 0,
          remainingCount: freshOutbox.length,
          failedMessages: [],
          snapshot: merged,
        };
      } catch {
        return {
          syncedCount: 0,
          remainingCount: 0,
          failedMessages: [],
          snapshot: await getOfflineSnapshot(userId),
          networkError: true,
        };
      }
    }

    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operations: outbox.map((o) => ({
            opId: o.opId,
            entity: o.entity,
            action: o.action,
            targetId: o.targetId,
            payload: o.payload,
            createdAt: o.createdAt,
          })),
        }),
      });

      if (res.status === 401) {
        return {
          syncedCount: 0,
          remainingCount: outbox.length,
          failedMessages: ['Sesi berakhir. Masuk kembali untuk menyinkronkan data.'],
          snapshot: await getOfflineSnapshot(userId),
          authError: true,
        };
      }

      if (!res.ok && res.status !== 207) {
        return {
          syncedCount: 0,
          remainingCount: outbox.length,
          failedMessages: [],
          snapshot: await getOfflineSnapshot(userId),
          networkError: true,
        };
      }

      const data = (await res.json()) as {
        results: Array<{
          opId: string;
          ok: boolean;
          permanent?: boolean;
          error?: string;
        }>;
        snapshot: OfflineSnapshot | null;
      };

      const doneOpIds: string[] = [];
      const failedMessages: string[] = [];
      let syncedCount = 0;

      for (const r of data.results ?? []) {
        if (r.ok) {
          doneOpIds.push(r.opId);
          syncedCount += 1;
        } else if (r.permanent) {
          doneOpIds.push(r.opId);
          if (r.error) failedMessages.push(r.error);
        }
      }

      await removeOutboxOperations(userId, doneOpIds);
      const remainingOps = await listOutboxOperations(userId);

      let nextSnapshot =
        data.snapshot !== null
          ? recomputeSnapshotDerivedFields(data.snapshot)
          : await getOfflineSnapshot(userId);

      if (nextSnapshot) {
        for (const rem of remainingOps) {
          nextSnapshot = applyOperationToSnapshot(nextSnapshot, rem);
        }
        await saveOfflineSnapshot(nextSnapshot);
      }

      return {
        syncedCount,
        remainingCount: remainingOps.length,
        failedMessages,
        snapshot: nextSnapshot,
      };
    } catch {
      return {
        syncedCount: 0,
        remainingCount: outbox.length,
        failedMessages: [],
        snapshot: await getOfflineSnapshot(userId),
        networkError: true,
      };
    }
  };

  const promise = run().finally(() => {
    inFlightSyncs.delete(userId);
  });
  inFlightSyncs.set(userId, promise);
  return promise;
}
