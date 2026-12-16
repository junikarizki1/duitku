import type { OfflineSnapshot, SyncOperation } from './types';

const DB_NAME = 'duitku-offline-v1';
const DB_VERSION = 1;
const SNAPSHOT_STORE = 'snapshots';
const OUTBOX_STORE = 'outbox';

const FALLBACK_SNAPSHOT_PREFIX = 'duitku:offline:snapshot:';
const FALLBACK_OUTBOX_PREFIX = 'duitku:offline:outbox:';

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error('IndexedDB tidak tersedia.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
        db.createObjectStore(SNAPSHOT_STORE, { keyPath: 'userId' });
      }
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
        const outbox = db.createObjectStore(OUTBOX_STORE, { keyPath: 'opId' });
        outbox.createIndex('by_userId', 'userId', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Gagal membuka IndexedDB.'));
  });
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Operasi IndexedDB gagal.'));
        tx.oncomplete = () => db.close();
        tx.onerror = () => db.close();
      })
  );
}

function readLocalStorageJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeLocalStorageJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export async function getOfflineSnapshot(
  userId: string
): Promise<OfflineSnapshot | null> {
  if (!userId) return null;
  try {
    const res = await runTx<OfflineSnapshot | undefined>(
      SNAPSHOT_STORE,
      'readonly',
      (store) => store.get(userId)
    );
    return res ?? null;
  } catch {
    return readLocalStorageJson<OfflineSnapshot>(
      `${FALLBACK_SNAPSHOT_PREFIX}${userId}`
    );
  }
}

export async function saveOfflineSnapshot(
  snapshot: OfflineSnapshot
): Promise<void> {
  if (!snapshot.userId) return;
  try {
    await runTx(SNAPSHOT_STORE, 'readwrite', (store) => store.put(snapshot));
  } catch {
    writeLocalStorageJson(
      `${FALLBACK_SNAPSHOT_PREFIX}${snapshot.userId}`,
      snapshot
    );
  }
}

export async function listOutboxOperations(
  userId: string
): Promise<SyncOperation[]> {
  if (!userId) return [];
  try {
    const db = await openDb();
    return await new Promise<SyncOperation[]>((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, 'readonly');
      const store = tx.objectStore(OUTBOX_STORE);
      const index = store.index('by_userId');
      const req = index.getAll(userId);
      req.onsuccess = () => {
        const rows = (req.result as SyncOperation[] | undefined) ?? [];
        rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        resolve(rows);
      };
      req.onerror = () =>
        reject(req.error ?? new Error('Gagal membaca antrean sinkronisasi.'));
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    const rows =
      readLocalStorageJson<SyncOperation[]>(`${FALLBACK_OUTBOX_PREFIX}${userId}`) ??
      [];
    return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
}

export async function enqueueOutboxOperation(
  op: SyncOperation
): Promise<void> {
  try {
    await runTx(OUTBOX_STORE, 'readwrite', (store) => store.put(op));
  } catch {
    const list =
      readLocalStorageJson<SyncOperation[]>(
        `${FALLBACK_OUTBOX_PREFIX}${op.userId}`
      ) ?? [];
    const next = list.filter((item) => item.opId !== op.opId);
    next.push(op);
    writeLocalStorageJson(`${FALLBACK_OUTBOX_PREFIX}${op.userId}`, next);
  }
}

export async function removeOutboxOperations(
  userId: string,
  opIds: string[]
): Promise<void> {
  if (opIds.length === 0) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, 'readwrite');
      const store = tx.objectStore(OUTBOX_STORE);
      for (const opId of opIds) {
        store.delete(opId);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Gagal menghapus item antrean.'));
      };
    });
  } catch {
    const idSet = new Set(opIds);
    const list =
      readLocalStorageJson<SyncOperation[]>(`${FALLBACK_OUTBOX_PREFIX}${userId}`) ??
      [];
    writeLocalStorageJson(
      `${FALLBACK_OUTBOX_PREFIX}${userId}`,
      list.filter((item) => !idSet.has(item.opId))
    );
  }
}

export async function updateOutboxOperationError(
  op: SyncOperation
): Promise<void> {
  await enqueueOutboxOperation(op);
}

export async function clearUserOfflineData(userId: string): Promise<void> {
  if (!userId) return;
  try {
    const ops = await listOutboxOperations(userId);
    await removeOutboxOperations(
      userId,
      ops.map((o) => o.opId)
    );
    await runTx(SNAPSHOT_STORE, 'readwrite', (store) => store.delete(userId));
  } catch {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(`${FALLBACK_SNAPSHOT_PREFIX}${userId}`);
      window.localStorage.removeItem(`${FALLBACK_OUTBOX_PREFIX}${userId}`);
    }
  }
}
