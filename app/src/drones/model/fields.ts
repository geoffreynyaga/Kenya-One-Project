import { z } from "zod";

import type { Draft } from "./study";

interface FieldBase {
  id: string;
  label: string;
  /** The step that owns this field, as a path under the study. */
  step: string;
  /** What the quantity is, in terms that need no other document. */
  hint: string;
}

export interface ChoiceOption {
  value: string;
  label: string;
  note: string;
}

export interface ChoiceField extends FieldBase {
  kind: "choice";
  options: readonly ChoiceOption[];
}

export interface NumberField extends FieldBase {
  kind: "number";
  unit: string;
  /** Hard physical limits only. Typical ranges are advice, not limits. */
  schema: z.ZodType<number, number>;
  /** Advice on usual values, from the source in `cite`. Never a limit. */
  typical?: string;
  cite?: string;
  /** A published value from `cite` to begin with, as typed text. */
  start?: string;
  /** Blank is an answer, meaning no limit. */
  optional?: boolean;
}

export type FieldSpec = ChoiceField | NumberField;

export type Reading =
  | { status: "ok"; value: number }
  | { status: "missing" | "provisional" | "invalid"; message: string };

/** Checks typed text. Blank is missing, never zero. */
export function readText(text: string, schema: z.ZodType<number, number>): Reading {
  const trimmed = text.trim();
  if (trimmed === "") return { status: "missing", message: "Enter a value." };
  const parsed = z.coerce
    .number("Enter a number.")
    .refine(Number.isFinite, "Enter a number.")
    .pipe(schema)
    .safeParse(trimmed);
  return parsed.success
    ? { status: "ok", value: parsed.data }
    : { status: "invalid", message: parsed.error.issues[0].message };
}

/** A number the rest of the study may rely on, or why there is none. */
export function readNumber(draft: Draft, field: NumberField): Reading {
  const reading = readText(draft.choices[field.id] ?? "", field.schema);
  if (reading.status === "ok" && draft.provisional.includes(field.id))
    return { status: "provisional", message: "Confirm or replace this value." };
  return reading;
}

/** Plain decimal text, so a converted value stays editable. */
export const toText = (value: number, decimals = 4): string =>
  String(Number(value.toFixed(decimals)));

/** The confirmed option for `field`, or null when there is none to rely on. */
export function readChoice(draft: Draft, field: ChoiceField): string | null {
  const value = draft.choices[field.id];
  if (value === undefined || draft.provisional.includes(field.id)) return null;
  return field.options.some((option) => option.value === value) ? value : null;
}

export function optionLabel(field: ChoiceField, value: string | null): string {
  const option = field.options.find((item) => item.value === value);
  return option?.label ?? "Not chosen";
}

export const isLocked = (draft: Draft, id: string): boolean =>
  draft.locked.includes(id);

export const toggleLock = (draft: Draft, id: string): Draft => ({
  ...draft,
  locked: isLocked(draft, id)
    ? draft.locked.filter((item) => item !== id)
    : [...draft.locked, id],
});

/** Writes entries. Whatever a person enters is no longer provisional. */
export function writeChoices(
  draft: Draft,
  changes: Record<string, string>
): Draft {
  return {
    ...draft,
    choices: { ...draft.choices, ...changes },
    provisional: draft.provisional.filter((id) => !(id in changes)),
  };
}

/** Enters each field's published value, marked as not confirmed. */
export const writeStarts = (draft: Draft, fields: NumberField[]): Draft => {
  const started = fields.filter(({ start }) => start !== undefined);
  return {
    ...draft,
    choices: {
      ...draft.choices,
      ...Object.fromEntries(started.map(({ id, start }) => [id, start ?? ""])),
    },
    provisional: [
      ...new Set([...draft.provisional, ...started.map(({ id }) => id)]),
    ],
  };
};
