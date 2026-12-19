import { z } from "zod";

import {
  draftSchema,
  studyNameSchema,
  studySchema,
  type Draft,
  type Revision,
  type StudyRecord,
} from "./study";

export const PIN_LIMIT = 6;

/** The same choices always give the same text, whatever order they came in. */
const canonical = (draft: Draft): string =>
  JSON.stringify({
    parent: draft.parent,
    choices: Object.entries(draft.choices).sort(([a], [b]) => (a < b ? -1 : 1)),
    provisional: [...draft.provisional].sort(),
  });

/** SHA-256 of the choices and the revision they came from. */
export async function digestOf(draft: Draft): Promise<string> {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonical(draft))
  );
  return Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

export const revisionOf = (
  study: StudyRecord,
  id: string | null
): Revision | undefined => study.revisions.find((item) => item.id === id);

/** A to Z, then AA. Revisions are only ever added, so a letter never moves. */
export function revisionLabel(study: StudyRecord, id: string): string {
  const index = study.revisions.findIndex((item) => item.id === id);
  const letter = String.fromCharCode(65 + (index % 26));
  return letter.repeat(Math.floor(index / 26) + 1);
}

/** The draft says something its parent revision does not. */
export function hasChanges(study: StudyRecord): boolean {
  const parent = revisionOf(study, study.draft.parent);
  if (!parent) return Object.keys(study.draft.choices).length > 0;
  return (
    canonical({ ...study.draft, parent: null }) !==
    canonical({ ...parent.draft, parent: null })
  );
}

/** Keeps `draft` as a revision of its parent and continues from it. */
export async function saveRevision(
  draft: Draft,
  now = new Date()
): Promise<(study: StudyRecord) => StudyRecord> {
  const id = await digestOf(draft);
  const revision = { id, createdAt: now.toISOString(), draft };
  return (study) => ({
    ...study,
    revisions: revisionOf(study, id)
      ? study.revisions
      : [...study.revisions, revision],
    // Only a draft nobody has touched since continues from the new revision.
    draft: study.draft === draft ? { ...draft, parent: id } : study.draft,
  });
}

/** Continues from an earlier revision. The current locks stay. */
export const openRevision =
  (revision: Revision) =>
  (study: StudyRecord): StudyRecord => ({
    ...study,
    draft: {
      ...revision.draft,
      parent: revision.id,
      locked: study.draft.locked,
    },
  });

export const togglePin =
  (id: string) =>
  (study: StudyRecord): StudyRecord => {
    if (study.pins.includes(id))
      return { ...study, pins: study.pins.filter((pin) => pin !== id) };
    return study.pins.length < PIN_LIMIT
      ? { ...study, pins: [...study.pins, id] }
      : study;
  };

const FORMAT = "ostrich-drone-study";
const fileSchema = z.object({
  format: z.literal(FORMAT),
  study: studySchema.extend({
    name: studyNameSchema,
    draft: draftSchema,
    pins: z.array(z.string()).max(PIN_LIMIT),
  }),
});

export const exportStudy = (study: StudyRecord) => ({ format: FORMAT, study });

/**
 * Reads an exported study. Every revision is checked against its digest and
 * its parent, so an edited or truncated file is refused whole.
 */
export async function readStudyFile(text: string): Promise<StudyRecord> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("This file is not a drone study export.");
  }
  const parsed = fileSchema.safeParse(raw);
  if (!parsed.success)
    throw new Error("This file is not a drone study export.");
  const { study } = parsed.data;
  const known = new Set<string | null>([null]);
  for (const { id, draft } of study.revisions) {
    // Checked in order, because a revision must follow its parent.
    if (!known.has(draft.parent) || (await digestOf(draft)) !== id)
      throw new Error("A revision in this file does not match its contents.");
    known.add(id);
  }
  if (!known.has(study.draft.parent) || study.pins.some((pin) => !known.has(pin)))
    throw new Error("This file refers to a revision it does not contain.");
  return study;
}

/**
 * Adds the revisions `local` does not have yet. Its own draft and pins stay,
 * so importing the same file twice changes nothing the second time.
 */
export function mergeStudy(
  local: StudyRecord | null,
  incoming: StudyRecord
): StudyRecord {
  if (!local) return { ...incoming, version: 0 };
  const added = incoming.revisions.filter(({ id }) => !revisionOf(local, id));
  return added.length
    ? { ...local, revisions: [...local.revisions, ...added] }
    : local;
}
