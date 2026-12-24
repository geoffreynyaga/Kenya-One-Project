import { studySchema, type StudyRecord } from "../model/study";

export interface StudyList {
  studies: StudyRecord[];
  /** Saved records this version cannot read. Kept, never overwritten. */
  unreadable: unknown[];
}

export interface StudyStore {
  list(): Promise<StudyList>;
  get(id: string): Promise<StudyRecord | null>;
  /**
   * Writes the record if the stored version still matches `record.version`,
   * and returns it with the version raised. Rejects with
   * {@link StudyConflictError} otherwise, leaving the stored record as it was.
   */
  save(record: StudyRecord): Promise<StudyRecord>;
  remove(id: string): Promise<void>;
}

export class StudyConflictError extends Error {
  constructor() {
    super("This study was changed in another tab.");
    this.name = "StudyConflictError";
  }
}

export class StudyUnreadableError extends Error {
  constructor(readonly raw: unknown) {
    super("This study was saved in a format this version cannot read.");
    this.name = "StudyUnreadableError";
  }
}

const DATABASE = "ostrich-drones";
const STUDIES = "studies";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STUDIES, { keyPath: "id" });
    };
    request.onsuccess = () => {
      const database = request.result;
      // Lets another tab upgrade the database instead of blocking on this one.
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error("Close other Ostrich tabs and try again."));
  });
}

/**
 * Runs `work` in one transaction and resolves once it has committed. `work`
 * hands its answer to `done`; throwing there aborts every write it made.
 */
async function transact<T>(
  mode: IDBTransactionMode,
  work: (stores: IDBTransaction, done: (value: T) => void) => void
): Promise<T> {
  const database = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STUDIES, mode);
      let result: T;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error);
      work(transaction, (value) => {
        result = value;
      });
    });
  } finally {
    database.close();
  }
}

function readStudy(raw: unknown): StudyRecord {
  const parsed = studySchema.safeParse(raw);
  if (!parsed.success) throw new StudyUnreadableError(raw);
  return parsed.data;
}

/** Drone studies in their own IndexedDB database, apart from project state. */
export const indexedDbStudyStore: StudyStore = {
  async list() {
    if (typeof indexedDB === "undefined") {
      return { studies: [], unreadable: [] };
    }
    const rows = await transact<unknown[]>("readonly", (tx, done) => {
      const request = tx.objectStore(STUDIES).getAll();
      request.onsuccess = () => done(request.result);
    });
    const studies: StudyRecord[] = [];
    const unreadable: unknown[] = [];
    rows.forEach((raw) => {
      const parsed = studySchema.safeParse(raw);
      if (parsed.success) studies.push(parsed.data);
      else unreadable.push(raw);
    });
    studies.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { studies, unreadable };
  },

  async get(id) {
    const raw = await transact<unknown>("readonly", (tx, done) => {
      const request = tx.objectStore(STUDIES).get(id);
      request.onsuccess = () => done(request.result);
    });
    return raw === undefined ? null : readStudy(raw);
  },

  async save(record) {
    const next = { ...record, version: record.version + 1 };
    const saved = await transact<boolean>("readwrite", (tx, done) => {
      const store = tx.objectStore(STUDIES);
      const request = store.get(record.id);
      request.onsuccess = () => {
        const stored = request.result?.version ?? 0;
        if (stored !== record.version) {
          done(false);
          return;
        }
        store.put(next);
        done(true);
      };
    });
    if (!saved) throw new StudyConflictError();
    return next;
  },

  async remove(id) {
    if (typeof indexedDB === "undefined") return;
    await transact<void>("readwrite", (tx, done) => {
      const request = tx.objectStore(STUDIES).delete(id);
      request.onsuccess = () => done(undefined);
    });
  },
};

let override: StudyStore | null = null;

/** Tests supply a store here. `null` restores IndexedDB. */
export function setStudyStore(next: StudyStore | null): void {
  override = next;
}

export function getStudyStore(): StudyStore {
  return override ?? indexedDbStudyStore;
}
