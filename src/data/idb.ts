// Küçük bir IndexedDB sarmalayıcısı (bağımlılık yok).
// Depolar: kv (DEK + kişi id'si, tree etag), files (önbellek), queue (bekleyen op'lar), photos.

const DB_NAME = "cetele";
const STORES = ["kv", "files", "queue", "photos"] as const;
export type StoreName = (typeof STORES)[number];

let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) {
          db.createObjectStore(s, s === "queue" ? { autoIncrement: true } : undefined);
        }
      }
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}

function wrap<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function store(name: StoreName, mode: IDBTransactionMode) {
  return (await open()).transaction(name, mode).objectStore(name);
}

export const idb = {
  async get<T>(s: StoreName, key: IDBValidKey): Promise<T | undefined> {
    return wrap((await store(s, "readonly")).get(key)) as Promise<T | undefined>;
  },
  async set(s: StoreName, key: IDBValidKey, value: unknown): Promise<void> {
    await wrap((await store(s, "readwrite")).put(value, key));
  },
  async add(s: StoreName, value: unknown): Promise<number> {
    return (await wrap((await store(s, "readwrite")).add(value))) as number;
  },
  async del(s: StoreName, key: IDBValidKey): Promise<void> {
    await wrap((await store(s, "readwrite")).delete(key));
  },
  async entries<T>(s: StoreName): Promise<[IDBValidKey, T][]> {
    const st = await store(s, "readonly");
    const [keys, values] = await Promise.all([wrap(st.getAllKeys()), wrap(st.getAll())]);
    return keys.map((k, i) => [k, values[i] as T]);
  },
  async clear(s: StoreName): Promise<void> {
    await wrap((await store(s, "readwrite")).clear());
  },
  async clearAll(): Promise<void> {
    for (const s of STORES) await idb.clear(s);
  },
};
