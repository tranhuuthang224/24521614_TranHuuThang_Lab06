export interface OfflineQueuedPost {
  clientRequestId: string;
  authorUid: string;
  username: string;
  caption: string;
  matchTag: string;
  mediaUrl: string;
  createdAt: string;
}

const DB_NAME = 'lab6-offline-queue';
const DB_VERSION = 1;
const STORE_NAME = 'pending_posts';

// Clean fallback store for environments without IndexedDB (e.g. Node/jsdom tests)
const memoryQueueFallback = new Map<string, OfflineQueuedPost>();

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'clientRequestId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB queue.'));
  });
}

/**
 * Bonus Homework 1 (Advanced A1 — Slide 36):
 * Persists failed network post submissions into IndexedDB so affected cards display
 * a visible 'Pending Sync' badge and automatically flush upon window 'online'.
 */
export async function enqueuePendingPost(item: OfflineQueuedPost): Promise<void> {
  if (!hasIndexedDb()) {
    memoryQueueFallback.set(item.clientRequestId, item);
    return;
  }

  const db = await openQueueDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to enqueue offline post.'));
    });
  } finally {
    db.close();
  }
}

export async function listPendingPosts(): Promise<OfflineQueuedPost[]> {
  if (!hasIndexedDb()) {
    return Array.from(memoryQueueFallback.values()).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
  }

  const db = await openQueueDb();
  try {
    return await new Promise<OfflineQueuedPost[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result as OfflineQueuedPost[]) ?? [];
        resolve(items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)));
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read offline queue.'));
    });
  } finally {
    db.close();
  }
}

export async function removePendingPost(clientRequestId: string): Promise<void> {
  if (!hasIndexedDb()) {
    memoryQueueFallback.delete(clientRequestId);
    return;
  }

  const db = await openQueueDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(clientRequestId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to remove synced offline post.'));
    });
  } finally {
    db.close();
  }
}

export async function clearPendingPosts(): Promise<void> {
  memoryQueueFallback.clear();
  if (!hasIndexedDb()) return;

  const db = await openQueueDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear offline queue.'));
    });
  } finally {
    db.close();
  }
}
