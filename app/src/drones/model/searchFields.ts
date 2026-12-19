import { z } from "zod";

import {
  BREAK_CHORD,
  BREAK_SHARE,
  designFields,
  ROOT_CHORD,
  SPAN,
  TIP_CHORD,
} from "./designFields";
import {
  isLocked,
  readNumber,
  type ChoiceField,
  type NumberField,
} from "./fields";
import { SPAN_LIMIT } from "./limitFields";
import type { Draft } from "./study";

export const METHOD: ChoiceField = {
  id: "searchMethod",
  kind: "choice",
  label: "Method",
  step: "search",
  hint: "Both try the same number of designs between the same bounds. Neither can prove that nothing better exists.",
  options: [
    {
      value: "random",
      label: "Random",
      note: "Covers the whole range evenly.",
    },
    {
      value: "evolution",
      label: "Evolution",
      note: "Breeds new designs from the better ones found so far.",
    },
  ],
};
export const REACH: NumberField = {
  id: "searchReach",
  kind: "number",
  label: "How far to look",
  unit: "±%",
  step: "search",
  schema: z
    .number()
    .positive("Enter a share above zero.")
    .lt(100, "Keep the share under 100."),
  hint: "How far each wing dimension may move from the current design, either way.",
};
export const SEED: NumberField = {
  id: "searchSeed",
  kind: "number",
  label: "Repeat number",
  unit: "",
  step: "search",
  schema: z.number().int("Enter a whole number.").nonnegative("Enter 0 or more."),
  optional: true,
  hint: "The same number on the same design always gives the same search. Change it to try other shapes. Blank counts as 0.",
};

/**
 * The dimensions a search may move. Sweep, dihedral and thickness are left
 * out because no check here would show what changing them costs, and so are the
 * tail and body, which would only shrink.
 */
const MOVABLE = [SPAN, ROOT_CHORD, BREAK_SHARE, BREAK_CHORD, TIP_CHORD];

export interface Variable {
  id: string;
  label: string;
  unit: string;
  low: number;
  high: number;
}

/** Unlocked dimensions with their bounds, taken from the design itself. */
export function variablesOf(draft: Draft): Variable[] {
  const reach = readNumber(draft, REACH);
  if (reach.status !== "ok") return [];
  const used = designFields(draft).map(({ id }) => id);
  return MOVABLE.filter(
    ({ id }) => used.includes(id) && !isLocked(draft, id)
  ).flatMap((field) => {
    const now = readNumber(draft, field);
    if (now.status !== "ok") return [];
    const limit = readNumber(draft, SPAN_LIMIT);
    let high = now.value * (1 + reach.value / 100);
    if (field.id === SPAN.id && limit.status === "ok")
      high = Math.min(high, limit.value);
    if (field.id === BREAK_SHARE.id) high = Math.min(high, 99);
    const low = Math.min(now.value * (1 - reach.value / 100), high);
    return [{ id: field.id, label: field.label, unit: field.unit, low, high }];
  });
}
