/** The last answers from the server, kept in IndexedDB so Rspin opens at once, even offline. */
const DATABASE = 'rspin';
const STORE = 'cache';

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const run = async <Result>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<Result>) => {
  const database = await open();
  try {
    return await new Promise<Result>((resolve, reject) => {
      const request = work(database.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
};

export async function cached<Value>(key: string): Promise<Value | undefined> {
  try {
    return await run<Value | undefined>('readonly', store => store.get(key));
  } catch {
    return undefined;
  }
}

export async function keep(key: string, value: unknown) {
  try {
    await run('readwrite', store => store.put(value, key));
  } catch {
    // No IndexedDB (private window): Rspin only opens online.
  }
}

/** The fresh answer says the same as the kept one: nothing to draw again. */
export const same = (first: unknown, second: unknown) => JSON.stringify(first) === JSON.stringify(second);

/** Answers by name, all kept together under one key: the ones of this visit, and the last ones for when it fails. */
export function lastAnswers<Value>(key: string) {
  const answers = new Map<string, Value>();
  let before: Promise<Record<string, Value> | undefined> | null = null;
  const earlier = async () => (await (before ??= cached<Record<string, Value>>(key))) ?? {};
  return {
    /** The answers of this visit. */
    answers,
    async save() {
      void keep(key, {...(await earlier()), ...Object.fromEntries(answers)});
    },
    /** What was answered at an earlier visit. */
    async last(name: string): Promise<Value | undefined> {
      const all = await earlier();
      return Object.hasOwn(all, name) ? all[name] : undefined;
    },
  };
}
