import { z } from "zod";

import type { NumberField } from "./fields";

const positive = z.number().positive("Enter a value above zero.");

export const SPAN_LIMIT: NumberField = {
  id: "spanLimit",
  kind: "number",
  label: "Widest span allowed",
  unit: "m",
  step: "objectives",
  schema: positive,
  hint: "Needed because the mass model charges nothing for a longer wing. Set it from the launcher, transport or storage.",
};
export const MASS_LIMIT: NumberField = {
  id: "massLimit",
  kind: "number",
  label: "Heaviest take-off allowed",
  unit: "kg",
  step: "objectives",
  schema: positive,
  optional: true,
  hint: "From the launcher, the operating rules or who has to lift it. Leave blank for no limit.",
};

export const LIMITS = [SPAN_LIMIT, MASS_LIMIT];
