import { readHistory } from '@nightreign-hub/save-reader';

/*
 * Keeps every expedition the site has seen in this browser (IndexedDB), as
 * records of { id, openedAt, history }. There is one per character: usually one
 * in all, more if someone also opens a friend's save.
 */
const DATABASE = 'nightreign-hub';
const STORE = 'histories';
/** Before histories, the site kept one whole save file. */
const OLD_STORE = 'saves';
const OLD_KEY = 'current';

/** Everything kept, the most recently opened first. */
export async function loadKept() {
  const kept = await withStore(STORE, 'readonly', (store) => store.getAll());
  return kept.sort((a, b) => b.openedAt - a.openedAt);
}

/** Adds a record, or replaces it if it has an ID already. Returns it with its ID. */
export async function keep(record) {
  const id = await withStore(STORE, 'readwrite', (store) => store.put(record));
  return { ...record, id };
}

export const forget = (id) => withStore(STORE, 'readwrite', (store) => store.delete(id));

/** Turns a save kept by an earlier version of the site into a history. */
export async function convertOldSave() {
  const old = await withStore(OLD_STORE, 'readonly', (store) => store.get(OLD_KEY));
  if (!old) return;
  await keep({ openedAt: Date.now(), history: await readHistory(old.bytes) });
  await withStore(OLD_STORE, 'readwrite', (store) => store.delete(OLD_KEY));
}

async function withStore(name, mode, use) {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(name, mode);
      const request = use(transaction.objectStore(name));
      // Only the transaction finishing means the data is really on disk.
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 2);
    request.onupgradeneeded = ({ oldVersion }) => {
      if (oldVersion < 1) request.result.createObjectStore(OLD_STORE);
      if (oldVersion < 2) request.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
