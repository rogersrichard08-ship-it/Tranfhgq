import { PatientTransfer } from '../types';

const DB_NAME = 'fluxomed_indexed_db';
const DB_VERSION = 1;
const STORE_TRANSFERS = 'transfers';
const STORE_METADATA = 'metadata';

let dbInstance: IDBDatabase | null = null;
let dbPromise: Promise<IDBDatabase> | null = null;

/**
 * Initializes and returns a singleton Promise of the IndexedDB database.
 */
export function openIndexedDB(): Promise<IDBDatabase> {
  if (dbInstance) {
    return Promise.resolve(dbInstance);
  }

  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB is not supported in this environment'));
    }

    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Transfers store
        if (!db.objectStoreNames.contains(STORE_TRANSFERS)) {
          const transferStore = db.createObjectStore(STORE_TRANSFERS, { keyPath: 'id' });
          transferStore.createIndex('createdAt', 'createdAt', { unique: false });
          transferStore.createIndex('status', 'status', { unique: false });
        }

        // Metadata store
        if (!db.objectStoreNames.contains(STORE_METADATA)) {
          db.createObjectStore(STORE_METADATA, { keyPath: 'key' });
        }
      };

      request.onsuccess = (event) => {
        dbInstance = (event.target as IDBOpenDBRequest).result;

        dbInstance.onversionchange = () => {
          dbInstance?.close();
          dbInstance = null;
          dbPromise = null;
        };

        resolve(dbInstance);
      };

      request.onerror = (event) => {
        console.warn('IndexedDB open error:', (event.target as IDBOpenDBRequest).error);
        dbPromise = null;
        reject((event.target as IDBOpenDBRequest).error);
      };
    } catch (err) {
      dbPromise = null;
      reject(err);
    }
  });

  return dbPromise;
}

/**
 * Retrieves all cached transfers from IndexedDB, ordered by createdAt descending.
 */
export async function getCachedTransfers(): Promise<PatientTransfer[]> {
  try {
    const db = await openIndexedDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_TRANSFERS], 'readonly');
      const store = transaction.objectStore(STORE_TRANSFERS);
      const request = store.getAll();

      request.onsuccess = () => {
        const results = (request.result as PatientTransfer[]) || [];
        // Sort descending by createdAt
        results.sort((a, b) => {
          const timeA = new Date(a.createdAt || 0).getTime();
          const timeB = new Date(b.createdAt || 0).getTime();
          return timeB - timeA;
        });
        resolve(results);
      };

      request.onerror = () => {
        console.warn('Failed to get cached transfers from IndexedDB');
        resolve([]);
      };
    });
  } catch (error) {
    console.warn('Error reading from IndexedDB cache:', error);
    return [];
  }
}

/**
 * Saves or updates a full batch of transfers in IndexedDB, replacing existing records.
 */
export async function setCachedTransfers(transfers: PatientTransfer[]): Promise<void> {
  try {
    const db = await openIndexedDB();
    return new Promise((resolve) => {
      const transaction = db.transaction([STORE_TRANSFERS, STORE_METADATA], 'readwrite');
      const transferStore = transaction.objectStore(STORE_TRANSFERS);
      const metaStore = transaction.objectStore(STORE_METADATA);

      // Clear existing records to ensure deleted records on cloud are pruned locally
      transferStore.clear();

      for (const item of transfers) {
        if (item && item.id) {
          transferStore.put(item);
        }
      }

      // Record synchronization metadata
      metaStore.put({
        key: 'sync_info',
        lastSyncTimestamp: Date.now(),
        count: transfers.length
      });

      transaction.oncomplete = () => {
        resolve();
      };

      transaction.onerror = (e) => {
        console.warn('IndexedDB transaction error during batch cache write:', e);
        resolve(); // resolve gracefully so UI doesn't crash
      };
    });
  } catch (error) {
    console.warn('Error writing to IndexedDB cache:', error);
  }
}

/**
 * Saves or updates a single transfer in IndexedDB.
 */
export async function upsertCachedTransfer(transfer: PatientTransfer): Promise<void> {
  if (!transfer || !transfer.id) return;
  try {
    const db = await openIndexedDB();
    return new Promise((resolve) => {
      const transaction = db.transaction([STORE_TRANSFERS, STORE_METADATA], 'readwrite');
      const store = transaction.objectStore(STORE_TRANSFERS);
      store.put(transfer);

      const metaStore = transaction.objectStore(STORE_METADATA);
      metaStore.put({
        key: 'sync_info',
        lastSyncTimestamp: Date.now()
      });

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => resolve();
    });
  } catch (error) {
    console.warn('Error upserting to IndexedDB cache:', error);
  }
}

/**
 * Removes a transfer by ID from the IndexedDB cache.
 */
export async function deleteCachedTransfer(id: string): Promise<void> {
  if (!id) return;
  try {
    const db = await openIndexedDB();
    return new Promise((resolve) => {
      const transaction = db.transaction([STORE_TRANSFERS], 'readwrite');
      const store = transaction.objectStore(STORE_TRANSFERS);
      store.delete(id);

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => resolve();
    });
  } catch (error) {
    console.warn('Error deleting from IndexedDB cache:', error);
  }
}

/**
 * Retrieves sync metadata (timestamp and cached count).
 */
export async function getSyncMetadata(): Promise<{ lastSyncTimestamp: number | null; count: number } | null> {
  try {
    const db = await openIndexedDB();
    return new Promise((resolve) => {
      const transaction = db.transaction([STORE_METADATA], 'readonly');
      const store = transaction.objectStore(STORE_METADATA);
      const request = store.get('sync_info');

      request.onsuccess = () => {
        if (request.result) {
          resolve({
            lastSyncTimestamp: request.result.lastSyncTimestamp || null,
            count: request.result.count || 0
          });
        } else {
          resolve(null);
        }
      };

      request.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}
