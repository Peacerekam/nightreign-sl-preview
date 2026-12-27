/*
 * Keeps the opened save in this browser (IndexedDB), so the profile is there on
 * the next visit. The file itself is kept rather than the finished profile:
 * whenever the site learns to read more, old saves show more too.
 */
const DATABASE = 'nightreign-hub';
const STORE = 'saves';
const KEY = 'current';

/** Returns { bytes, modifiedAt } or null. */
export const loadSave = () => withStore('readonly', (store) => store.get(KEY)).then((saved) => saved ?? null);

export const keepSave = (save) => withStore('readwrite', (store) => store.put(save, KEY));

export const forgetSave = () => withStore('readwrite', (store) => store.delete(KEY));

async function withStore(mode, use) {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = use(transaction.objectStore(STORE));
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
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
