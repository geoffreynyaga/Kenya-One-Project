import { selectAtom } from "jotai/utils";
import { evaluateFlight, checkAssembly, flightInputs } from "../model/evaluate";
import { atom, createStore } from "jotai";

import { startsOf } from "../model/starts";
import type { Draft, StudyRecord } from "../model/study";
import { StudyConflictError, type StudyStore } from "../storage/studyStore";

export type SaveState = "saved" | "saving" | "failed" | "conflict";

export interface StudySession {
  /** Scoped to this study, so no atom is shared with another one. */
  store: ReturnType<typeof createStore>;
  update(change: (study: StudyRecord) => StudyRecord): void;
  retry(): void;
  /** Puts back the choices as they were before the last change. */
  undo(): void;
}

const recordAtom = atom<StudyRecord | null>(null);

export const studyAtom = atom((get) => {
  const study = get(recordAtom);
  if (!study) throw new Error("No study is open.");
  return study;
});
export const draftAtom = atom<Draft>((get) => get(studyAtom).draft);
export const flightDraftAtom = selectAtom(
  draftAtom,
  flightInputs,
  (a, b) => JSON.stringify(a) === JSON.stringify(b)
);
export const startsAtom = atom((get) => startsOf(get(flightDraftAtom)));
const flightAtom = atom((get) => evaluateFlight(get(flightDraftAtom)));
export const assemblyAtom = atom((get) =>
  checkAssembly(get(draftAtom), get(flightAtom))
);
export const saveStateAtom = atom<SaveState>("saved");

interface PastDraft {
  draft: Draft;
  /** The choices the change touched, and when. */
  changed: string;
  at: number;
}

const pastAtom = atom<PastDraft[]>([]);
export const canUndoAtom = atom((get) => get(pastAtom).length > 0);

const UNDO_LIMIT = 100;
/** Changes to the same choice closer together than this undo as one. */
const SAME_EDIT_MS = 1000;

const changedChoices = (from: Draft, to: Draft): string =>
  Object.keys({ ...from.choices, ...to.choices })
    .filter((id) => from.choices[id] !== to.choices[id])
    .sort()
    .join();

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

  const remember = (from: Draft, to: Draft) => {
    const past = store.get(pastAtom);
    const last = past.at(-1);
    const changed = changedChoices(from, to);
    const at = Date.now();
    const continues =
      last &&
      changed &&
      last.changed === changed &&
      at - last.at < SAME_EDIT_MS;
    store.set(
      pastAtom,
      continues
        ? [...past.slice(0, -1), { ...last, at }]
        : [...past, { draft: from, changed, at }].slice(-UNDO_LIMIT)
    );
  };

  const write = (next: StudyRecord) => {
    store.set(recordAtom, { ...next, updatedAt: new Date().toISOString() });
    dirty = true;
    if (store.get(saveStateAtom) !== "conflict") void flush();
  };

  return {
    store,
    update(change) {
      const current = store.get(studyAtom);
      const next = change(current);
      if (next === current) return;
      if (next.draft !== current.draft) remember(current.draft, next.draft);
      write(next);
    },
    undo() {
      const past = store.get(pastAtom);
      const last = past.at(-1);
      if (!last) return;
      store.set(pastAtom, past.slice(0, -1));
      write({ ...store.get(studyAtom), draft: last.draft });
    },
    retry() {
      dirty = true;
      void flush();
    },
  };
}
