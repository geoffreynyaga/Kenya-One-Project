import { z } from "zod";

import type { SectionsField } from "./fields";
import type { BodySection } from "./geometry";
import type { Draft } from "./study";

export const BODY_SECTIONS: SectionsField = {
  id: "bodySections",
  kind: "sections",
  label: "Cross-sections",
  step: "fuselage",
  hint: "The body cut across at several places from front to back. Each cut is a rectangle with rounded corners. The outside runs smoothly from one to the next.",
};

/** How an agent writes the entry. */
export const SECTIONS_FORMAT =
  "Text. Cross-sections from front to back, apart by semicolons, each with five numbers in %: distance from the front over body length, width over bodyWidth, height over bodyHeight, corner radius over half the shorter side (0 square, 100 round), and height of its middle above the wing root over bodyHeight. The first is at 0 and the last at 100. One has to reach 100 wide and one 100 high.";

const percent = z.coerce
  .number("Enter numbers only.")
  .min(0, "Enter zero or more.")
  .max(100, "Enter 100 or less.");

const row = z
  .tuple(
    [
      percent,
      percent,
      percent,
      percent,
      z.coerce.number("Enter numbers only."),
    ],
    "Each cross-section needs five numbers."
  )
  .transform(([at, width, height, corner, rise]): BodySection => ({
    at: at / 100,
    width: width / 100,
    height: height / 100,
    corner: corner / 100,
    rise: rise / 100,
  }));

const sectionsSchema = z
  .array(row)
  .min(2, "Enter at least two cross-sections.")
  .refine(
    (rows) => rows[0].at === 0 && rows[rows.length - 1].at === 1,
    "The first cross-section is at the front of the body and the last at its back."
  )
  .refine(
    (rows) => rows.every(({ at }, i) => i === 0 || at > rows[i - 1].at),
    "Each cross-section has to be behind the one before it."
  )
  .refine(
    (rows) =>
      rows.slice(1, -1).every(({ width, height }) => width > 0 && height > 0),
    "Only the first and the last cross-section can close to a point."
  )
  .refine(
    (rows) =>
      Math.max(...rows.map(({ width }) => width)) === 1 &&
      Math.max(...rows.map(({ height }) => height)) === 1,
    "One cross-section has to have the full body width, and one the full height."
  );

/**
 * Reads the stored text: cross-sections apart by semicolons, each with its
 * distance from the front, width, height, corner radius and height of its
 * middle, all in per cent.
 */
export const parseSections = (text: string) =>
  sectionsSchema.safeParse(
    text
      .split(";")
      .filter((part) => part.trim())
      .map((part) => part.trim().split(/[\s,]+/))
  );

const cell = (share: number) => String(Number((share * 100).toFixed(3)));

export const formatSections = (sections: BodySection[]): string =>
  sections
    .map(({ at, width, height, corner, rise }) =>
      [at, width, height, corner, rise].map(cell).join(" ")
    )
    .join("; ");

/** Whether cross-sections are entered but cannot be read as a body. */
export function sectionsInvalid(draft: Draft): boolean {
  const text = draft.choices[BODY_SECTIONS.id]?.trim();
  return Boolean(text) && !parseSections(text).success;
}

/** What to do before the cross-sections can be relied on, or null. */
export function sectionsProblem(draft: Draft): string | null {
  const text = draft.choices[BODY_SECTIONS.id];
  if (!text?.trim()) return "Draw the cross-sections.";
  const parsed = parseSections(text);
  if (!parsed.success) return parsed.error.issues[0].message;
  return draft.provisional.includes(BODY_SECTIONS.id)
    ? "Confirm or replace these cross-sections."
    : null;
}

export const readSections = (draft: Draft): BodySection[] | null =>
  sectionsProblem(draft)
    ? null
    : (parseSections(draft.choices[BODY_SECTIONS.id]).data ?? null);
