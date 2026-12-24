import type { StudyRecord } from "../model/study";
import { StudyConflictError, type StudyStore } from "../storage/studyStore";

export function memoryStudyStore(initial: StudyRecord[] = []) {
  const rows = new Map(initial.map((row) => [row.id, row]));
  const store: StudyStore = {
    list: async () => ({ studies: [...rows.values()], unreadable: [] }),
    get: async (id) => rows.get(id) ?? null,
    save: async (record) => {
      if ((rows.get(record.id)?.version ?? 0) !== record.version)
        throw new StudyConflictError();
      const next = { ...record, version: record.version + 1 };
      rows.set(record.id, next);
      return next;
    },
    remove: async (id) => {
      rows.delete(id);
    },
  };
  return { store, rows };
}
