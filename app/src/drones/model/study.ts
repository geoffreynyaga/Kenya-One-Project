import { z } from "zod";

/**
 * What the designer has chosen, as the text they typed or the option they
 * picked. Keys are field IDs. Nothing calculated is ever written here.
 */
export const draftSchema = z.object({
  choices: z.record(z.string(), z.string()),
  /** Field IDs holding a suggested value nobody has confirmed. */
  provisional: z.array(z.string()),
  /** Field IDs nothing may change until they are unlocked. */
  locked: z.array(z.string()).default([]),
  /** Digest of the revision these choices continue from. */
  parent: z.string().nullable().default(null),
});

/** A kept set of choices. Never edited, so its digest stays true. */
export const revisionSchema = z.object({
  id: z.string().regex(/^[0-9a-f]{64}$/),
  createdAt: z.string(),
  draft: draftSchema,
});

export const studySchema = z.object({
  schema: z.literal(1),
  id: z.string().min(1),
  name: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
  /** Rises by one on each save, so two tabs cannot overwrite each other. */
  version: z.number().int().nonnegative(),
  draft: draftSchema,
  revisions: z.array(revisionSchema).default([]),
  /** Revisions kept side by side, by digest. */
  pins: z.array(z.string()).default([]),
});

export type Draft = z.infer<typeof draftSchema>;
export type Revision = z.infer<typeof revisionSchema>;
export type StudyRecord = z.infer<typeof studySchema>;

export const studyNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name for this study.")
  .max(80, "Keep the name to 80 characters.");

export function createStudy(
  name: string,
  choices: Draft["choices"] = {},
  now = new Date()
): StudyRecord {
  const stamp = now.toISOString();
  return {
    schema: 1,
    id: crypto.randomUUID(),
    name: studyNameSchema.parse(name),
    createdAt: stamp,
    updatedAt: stamp,
    version: 0,
    draft: { choices, provisional: [], locked: [], parent: null },
    revisions: [],
    pins: [],
  };
}
