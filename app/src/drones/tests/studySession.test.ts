import { createStudy, type StudyRecord } from "../model/study";
import {
  openStudySession,
  saveStateAtom,
  studyAtom,
} from "../state/studySession";
import { memoryStudyStore } from "./memoryStudyStore";

const rename = (name: string) => (study: StudyRecord) => ({ ...study, name });

async function setup() {
  const memory = memoryStudyStore();
  const record = await memory.store.save(createStudy("First"));
  return { ...memory, record, session: openStudySession(record, memory.store) };
}

test("edits show at once and are saved in order", async () => {
  const { rows, record, session } = await setup();
  session.update(rename("Second"));
  session.update(rename("Third"));
  expect(session.store.get(studyAtom).name).toBe("Third");

  await vi.waitFor(() =>
    expect(session.store.get(saveStateAtom)).toBe("saved")
  );
  expect(rows.get(record.id)?.name).toBe("Third");
});

test("two studies do not share state", async () => {
  const { session } = await setup();
  const other = await setup();
  session.update(rename("Changed"));
  expect(other.session.store.get(studyAtom).name).toBe("First");
});

test("a failed save keeps the edit and succeeds on retry", async () => {
  const { rows, record, store } = await setup();
  let blocked = true;
  const session = openStudySession(record, {
    ...store,
    save: (study) =>
      blocked ? Promise.reject(new Error("quota")) : store.save(study),
  });
  session.update(rename("Kept"));
  await vi.waitFor(() =>
    expect(session.store.get(saveStateAtom)).toBe("failed")
  );
  expect(session.store.get(studyAtom).name).toBe("Kept");

  blocked = false;
  session.retry();
  await vi.waitFor(() => expect(rows.get(record.id)?.name).toBe("Kept"));
});

test("a second tab cannot overwrite the first", async () => {
  const { rows, record, store, session } = await setup();
  const otherTab = openStudySession(record, store);
  session.update(rename("From tab one"));
  await vi.waitFor(() =>
    expect(rows.get(record.id)?.name).toBe("From tab one")
  );

  otherTab.update(rename("From tab two"));
  await vi.waitFor(() =>
    expect(otherTab.store.get(saveStateAtom)).toBe("conflict")
  );
  expect(rows.get(record.id)?.name).toBe("From tab one");
  expect(otherTab.store.get(studyAtom).name).toBe("From tab two");
});
