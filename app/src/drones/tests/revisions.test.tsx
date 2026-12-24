import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { writeChoices } from "../model/fields";
import {
  digestOf,
  exportStudy,
  hasChanges,
  mergeStudy,
  openRevision,
  PIN_LIMIT,
  readStudyFile,
  revisionLabel,
  saveRevision,
  togglePin,
} from "../model/revisions";
import { studySchema, type StudyRecord } from "../model/study";
import { setStudyStore } from "../storage/studyStore";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

const edit = (study: StudyRecord, changes: Record<string, string>) => ({
  ...study,
  draft: writeChoices(study.draft, changes),
});
const keep = async (study: StudyRecord) =>
  (await saveRevision(study.draft))(study);

/** A, then B from A, then C also from A. */
async function branched() {
  const a = await keep(testStudy({ layout: "canard", span: "2" }));
  const b = await keep(edit(a, { layout: "bwb" }));
  const reopened = openRevision(b.revisions[0])(b);
  return keep(edit(reopened, { span: "3" }));
}

test("a digest ignores entry order and follows the parent", async () => {
  const one = testStudy({ span: "2", layout: "bwb" }).draft;
  const two = testStudy({ layout: "bwb", span: "2" }).draft;
  expect(await digestOf(one)).toBe(await digestOf(two));
  expect(await digestOf({ ...one, parent: "x" })).not.toBe(await digestOf(one));
});

test("reopening a revision branches from it and leaves the others alone", async () => {
  const study = await branched();
  const [a, b, c] = study.revisions;
  expect(b.draft.parent).toBe(a.id);
  expect(c.draft.parent).toBe(a.id);
  expect(a.draft.choices).toEqual({ layout: "canard", span: "2" });
  expect(revisionLabel(study, c.id)).toBe("C");
  expect(hasChanges(study)).toBe(false);
});

test("an edit made while a revision is being kept is not lost", async () => {
  const study = testStudy({ span: "2" });
  const apply = await saveRevision(study.draft);
  const after = apply(edit(study, { span: "2.5" }));
  expect(after.revisions[0].draft.choices.span).toBe("2");
  expect(after.draft.choices.span).toBe("2.5");
});

test("only six revisions can be pinned", () => {
  const study = Array.from({ length: PIN_LIMIT + 1 }, (_, index) =>
    togglePin(String(index))
  ).reduce((current, pin) => pin(current), testStudy());
  expect(study.pins).toHaveLength(PIN_LIMIT);
});

test("importing a study twice adds nothing the second time", async () => {
  const study = await branched();
  const file = await readStudyFile(JSON.stringify(exportStudy(study)));
  const first = mergeStudy(null, file);
  expect(first.revisions).toEqual(study.revisions);
  expect(mergeStudy(first, file)).toBe(first);

  const older = { ...study, revisions: study.revisions.slice(0, 1) };
  expect(mergeStudy(older, file).revisions).toEqual(study.revisions);
});

test("an altered file is refused", async () => {
  const text = JSON.stringify(exportStudy(await branched()));
  await expect(
    readStudyFile(text.replace('"span":"2"', '"span":"9"'))
  ).rejects.toThrow("does not match its contents");
  await expect(readStudyFile("{}")).rejects.toThrow("not a drone study");
});

const dropped = (...texts: string[]) => ({
  dataTransfer: {
    types: ["Files"],
    files: texts.map((text) => ({ text: async () => text })),
  },
});

test("a study file dropped on the page is imported and opened", async () => {
  const study = await branched();
  const file = dropped(JSON.stringify(exportStudy(study)));
  const { rows } = renderDrones();
  await screen.findByText("No drone studies yet. Create one, or import a study file.");

  fireEvent.dragOver(document.body, { dataTransfer: { types: ["text/plain"] } });
  expect(screen.queryByText(/Drop the study file/)).toBeNull();
  fireEvent.dragOver(document.body, file);
  screen.getByText(/Drop the study file/);
  fireEvent.dragLeave(document.body);
  expect(screen.queryByText(/Drop the study file/)).toBeNull();

  fireEvent.drop(document.body, file);
  await screen.findByRole("heading", { name: "Design", level: 1 });
  expect(rows.has(study.id)).toBe(true);
});

test("a study opens on its design", async () => {
  const study = await branched();
  const user = userEvent.setup();
  renderDrones("", study);
  await screen.findByRole("heading", { name: "Design", level: 1 });
  await user.click(screen.getByRole("link", { name: "Revisions" }));
  await user.click(
    await screen.findByRole("link", { name: "Show the 3D design" })
  );
  await screen.findByRole("heading", { name: "Design", level: 1 });
});

test("a drop that is not one study export is refused", async () => {
  renderDrones();
  await screen.findByText("No drone studies yet. Create one, or import a study file.");
  fireEvent.drop(document.body, dropped("{}", "{}"));
  await screen.findByText("Import one study file at a time.");
  fireEvent.drop(document.body, dropped("{}"));
  await screen.findByText("This file is not a drone study export.");
});

test("a study saved before revisions existed still opens", () => {
  const { revisions, pins, draft, ...rest } = testStudy({ span: "2" });
  expect([revisions, pins]).toEqual([[], []]);
  const old = { choices: draft.choices, provisional: [] };
  expect(studySchema.parse({ ...rest, draft: old }).revisions).toEqual([]);
});

test("keep, change and go back from the page", async () => {
  const user = userEvent.setup();
  const study = testStudy({ layout: "canard" });
  const { rows } = renderDrones("/revisions", study);
  await user.click(
    await screen.findByRole("button", { name: "Keep as revision" })
  );
  expect(await screen.findByText("Same as revision A")).toBeVisible();
  await user.click(screen.getByRole("button", { name: /^Mission/ }));
  await user.click(screen.getByRole("link", { name: /^Layout/ }));
  await user.click(screen.getByRole("radio", { name: /Flying wing/ }));
  await user.click(screen.getByRole("link", { name: "Revisions" }));
  await user.click(screen.getByRole("button", { name: "Keep as revision" }));
  expect(await screen.findByText("Same as revision B")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Continue from A" }));
  expect(screen.getByText("Same as revision A")).toBeVisible();
  await waitFor(() =>
    expect(rows.get(study.id)?.draft.choices.layout).toBe("canard")
  );
  expect(rows.get(study.id)?.revisions).toHaveLength(2);
});
