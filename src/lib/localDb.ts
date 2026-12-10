export const STORES = ['kv', 'favorites', 'recents', 'projects', 'files', 'pdfSessions', 'pdfBlobs'] as const;

type Store = {
  get<T = any>(name: string, key: IDBValidKey): Promise<T | undefined>;
  getAll<T = any>(name: string): Promise<T[]>;
  put(name: string, key: IDBValidKey, value: any): Promise<void>;
  delete(name: string, key: IDBValidKey): Promise<void>;
  clear(name: string): Promise<void>;
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open('everything-local', 3);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (e) {
      reject(e);
    }
  });
  return dbPromise;
}

function reqResult<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function getStore(): Promise<Store> {
  const db = await openDb();
  return {
    get<T = any>(name: string, key: IDBValidKey) {
      return reqResult<T | undefined>(db.transaction(name, 'readonly').objectStore(name).get(key));
    },
    getAll<T = any>(name: string) {
      return reqResult<T[]>(db.transaction(name, 'readonly').objectStore(name).getAll());
    },
    async put(name: string, key: IDBValidKey, value: any) {
      const tx = db.transaction(name, 'readwrite');
      tx.objectStore(name).put(value, key);
      await txDone(tx);
    },
    async delete(name: string, key: IDBValidKey) {
      const tx = db.transaction(name, 'readwrite');
      tx.objectStore(name).delete(key);
      await txDone(tx);
    },
    async clear(name: string) {
      const tx = db.transaction(name, 'readwrite');
      tx.objectStore(name).clear();
      await txDone(tx);
    },
  };
}

export async function clearAllLocalData() {
  const s = await getStore();
  await Promise.all(STORES.map((name) => s.clear(name)));
}
