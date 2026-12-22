import { atom, createStore } from "jotai";

import type { Draft, StudyRecord } from "../model/study";
import { StudyConflictError, type StudyStore } from "../storage/studyStore";

export type SaveState = "saved" | "saving" | "failed" | "conflict";

export interface StudySession {
  /** Scoped to this study, so no atom is shared with another one. */
  store: ReturnType<typeof createStore>;
  update(change: (study: StudyRecord) => StudyRecord): void;
  retry(): void;
}

const recordAtom = atom<StudyRecord | null>(null);

export const studyAtom = atom((get) => {
  const study = get(recordAtom);
  if (!study) throw new Error("No study is open.");
  return study;
});
export const draftAtom = atom<Draft>((get) => get(studyAtom).draft);
export const saveStateAtom = atom<SaveState>("saved");

/**
 * Holds one open study. An update shows at once and is then saved; updates
 * made while a save is running are written together when it finishes. A failed
 * or conflicting save keeps the edited study in memory.
 */
export function openStudySession(
  record: StudyRecord,
  storage: StudyStore
): StudySession {
  const store = createStore();
  store.set(recordAtom, record);

  let dirty = false;
  let running = false;

  const flush = async () => {
    if (running) return;
    running = true;
    store.set(saveStateAtom, "saving");
    try {
      while (dirty) {
        dirty = false;
        // Saves must land in order, since each one checks the version before it.
        const saved = await storage.save(store.get(studyAtom));
        store.set(recordAtom, (current) => ({
          ...(current ?? saved),
          version: saved.version,
        }));
      }
      store.set(saveStateAtom, "saved");
    } catch (error) {
      dirty = true;
      store.set(
        saveStateAtom,
        error instanceof StudyConflictError ? "conflict" : "failed"
      );
    } finally {
      running = false;
    }
  };

  return {
    store,
    update(change) {
      const current = store.get(studyAtom);
      const next = change(current);
      if (next === current) return;
      store.set(recordAtom, { ...next, updatedAt: new Date().toISOString() });
      dirty = true;
      if (store.get(saveStateAtom) !== "conflict") void flush();
    },
    retry() {
      dirty = true;
      void flush();
    },
  };
}
