import { designFields, SPAN } from "./designFields";
import { evaluate, type Evaluation, type EvaluationResult } from "./evaluate";
import { readNumber, writeChoices, type NumberField } from "./fields";
import {
  ENGINE,
  ENGINE_INSTALL_KG,
  ENGINE_MOUNT,
  LIFT_BATTERY,
} from "./engine";
import { LAYOUT } from "./layoutFields";
import { LIMITS, MASS_LIMIT, SPAN_LIMIT } from "./limitFields";
import { LIFT_ID } from "./liftSystem";
import { BSFC_G_KWH, PROPULSION_TYPE } from "./sizingFields";
import type { Draft } from "./study";

export interface Objective {
  id: string;
  label: string;
  /** What the figure is, for a column of them. */
  quantity: string;
  unit: string;
  hint: string;
  /** +1 when more is better, -1 when less is. */
  better: 1 | -1;
  decimals: number;
  read: (result: Evaluation, draft: Draft) => number;
}

/** 44.3 MJ/kg. IPCC 2006 Guidelines, Volume 2, Table 1.2, motor gasoline. */
const PETROL_WH_PER_KG = 44.3e6 / 3600;

const energyUsed = ({ energy }: Evaluation) =>
  energy.packs.reduce((sum, { drawnWh }) => sum + drawnWh, 0) +
  (energy.fuel?.burnedKg ?? 0) * PETROL_WH_PER_KG;

/** Every one is above zero for a solved design, which the score relies on. */
export const OBJECTIVES: Objective[] = [
  {
    id: "mass",
    label: "Low takeoff mass",
    quantity: "Takeoff mass",
    unit: "kg",
    hint: "Mass as it leaves the ground, with payload, battery and fuel.",
    better: -1,
    decimals: 2,
    read: ({ takeoffKg }) => takeoffKg,
  },
  {
    id: "energy",
    label: "Low energy use",
    quantity: "Energy",
    unit: "Wh",
    hint: "Energy taken from the battery over the whole flight. Petrol counts with its full heat of burning, 44.3 MJ/kg.",
    better: -1,
    decimals: 0,
    read: energyUsed,
  },
  {
    id: "power",
    label: "Endurance",
    quantity: "Average power",
    unit: "W",
    hint: "Judged by average power in flight. The battery is sized to the mission, so a design that draws less power is the one that would stay up longer on the same battery.",
    better: -1,
    decimals: 0,
    read: (result) => energyUsed(result) / (result.energy.minutes / 60),
  },
  {
    id: "glide",
    label: "Lift-to-drag ratio",
    quantity: "Lift to drag",
    unit: "",
    hint: "The lowest value over the flight phases, at the cruise airspeed.",
    better: 1,
    decimals: 1,
    read: ({ energy }) =>
      Math.min(
        ...energy.packs.flatMap(({ phases }) =>
          phases.map(({ liftToDrag }) => liftToDrag)
        )
      ),
  },
  {
    id: "span",
    label: "Compact span",
    quantity: "Span",
    unit: "m",
    hint: "Tip to tip.",
    better: -1,
    decimals: 2,
    read: (_result, draft) => Number(draft.choices[SPAN.id]),
  },
];

export const weightId = (objective: Objective) => `weight.${objective.id}`;
export const WEIGHT_MAX = 100;

/** From 0 to 100. Anything blank or unusable counts as not used. */
export function weightOf(draft: Draft, objective: Objective): number {
  const value = Number(draft.choices[weightId(objective)] ?? "0");
  return value >= 0 && value <= WEIGHT_MAX ? value : 0;
}

export const usedObjectives = (draft: Draft): Objective[] =>
  OBJECTIVES.filter((objective) => weightOf(draft, objective) > 0);

/** Limits the design breaks, named. No preference can make up for one. */
export function brokenLimits(draft: Draft, result: Evaluation): string[] {
  const over = (field: NumberField, value: number) => {
    const limit = readNumber(draft, field);
    return limit.status === "ok" && value > limit.value ? [field.label] : [];
  };
  return [
    ...over(SPAN_LIMIT, Number(draft.choices[SPAN.id])),
    ...over(MASS_LIMIT, result.takeoffKg),
  ];
}

/**
 * How much better `candidate` is than `baseline`, as one number: the weighted
 * geometric mean of the improvement in each objective. 1 is equal and 1.1 is a
 * tenth better. Being ratios, the units cancel and no scale has to be chosen.
 * Null when no objective carries weight.
 */
export function score(
  draft: Draft,
  baseline: number[],
  candidate: number[]
): number | null {
  let total = 0;
  let sum = 0;
  OBJECTIVES.forEach((objective, index) => {
    const weight = weightOf(draft, objective);
    if (weight === 0) return;
    total += weight;
    sum +=
      weight * objective.better * Math.log(candidate[index] / baseline[index]);
  });
  return total > 0 ? Math.exp(sum / total) : null;
}

export const valuesOf = (draft: Draft, result: Evaluation): number[] =>
  OBJECTIVES.map(({ read }) => read(result, draft));

/** Field IDs that describe the shape of `draft`. */
const shapeIds = (draft: Draft): string[] => [
  LAYOUT.id,
  ...designFields(draft).map(({ id }) => id),
];

/**
 * `draft` with the shape of another one. The mission, battery, limits and
 * priorities stay, so the two can be compared on equal terms.
 */
export function withShapeOf(draft: Draft, other: Draft): Draft {
  const ids = shapeIds(other);
  const taken = Object.fromEntries(
    ids.map((id) => [id, other.choices[id] ?? ""])
  );
  const next = writeChoices(draft, taken);
  return {
    ...next,
    provisional: [
      ...next.provisional,
      ...other.provisional.filter((id) => ids.includes(id)),
    ],
  };
}

export interface Judged {
  draft: Draft;
  result: EvaluationResult;
  values: number[] | null;
  /** Why it cannot be ranked, or null when it can. */
  refusal: string | null;
}

/** Evaluates a design and decides whether it may be ranked at all. */
export function judge(draft: Draft): Judged {
  const result = evaluate(draft, LIMITS);
  if (result.status !== "ok") {
    const reason = {
      blocked: "Entries missing",
      failed: "No mass closes",
      "not-converged": "Not settled",
    }[result.status];
    return { draft, result, values: null, refusal: reason };
  }
  const unmet = [
    ...result.evidence
      .filter(({ finding }) => finding === "not-met")
      .map(({ label }) => label),
    ...brokenLimits(draft, result),
  ];
  const unknown = result.evidence.filter((item) => item.blocksComparison);
  let refusal: string | null = null;
  if (unmet.length) refusal = `Not met: ${unmet.join(", ").toLowerCase()}`;
  else if (unknown.length)
    refusal = `Not checked: ${unknown[0].label.toLowerCase()}`;
  return { draft, result, values: valuesOf(draft, result), refusal };
}

// Keep the active mission, objectives and safety limits. Replace the entire
// installation, including absent keys, so a removed motor cannot leak back.
export function withAssemblyOf(draft: Draft, other: Draft): Draft {
  const shape = withShapeOf(draft, other);
  const physical = (key: string) =>
    key.startsWith("equipment.") ||
    [
      "motorCount",
      "equipmentSetup",
      "hardwareId",
      LIFT_ID,
      PROPULSION_TYPE.id,
      ENGINE.id,
      ENGINE_INSTALL_KG.id,
      ENGINE_MOUNT.id,
      LIFT_BATTERY.id,
      BSFC_G_KWH.id,
      "payloadShape",
    ].includes(key);
  const choices = Object.fromEntries([
    ...Object.entries(shape.choices).filter(([key]) => !physical(key)),
    ...Object.entries(other.choices).filter(([key]) => physical(key)),
  ]);
  return {
    ...shape,
    choices,
    provisional: [
      ...shape.provisional.filter((key) => !physical(key)),
      ...other.provisional.filter(physical),
    ],
  };
}
