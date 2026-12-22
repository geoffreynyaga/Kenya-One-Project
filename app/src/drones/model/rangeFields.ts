import { z } from "zod";

import {
  readChoice,
  readNumber,
  type ChoiceField,
  type NumberField,
} from "./fields";
import { hasPhase } from "./missionFields";
import type { Draft } from "./study";

const distance = z.number().positive("Enter a distance above zero.");

export const OUTBOUND_KM: NumberField = {
  id: "outboundKm",
  kind: "number",
  label: "Outbound distance",
  unit: "km",
  step: "range",
  schema: distance,
  hint: "Distance flown over the ground from launch to the site, along the route you expect to fly.",
};

export const RETURN_KM: NumberField = {
  id: "returnKm",
  kind: "number",
  label: "Return distance",
  unit: "km",
  step: "range",
  schema: distance,
  hint: "Distance flown over the ground from the site back to launch. It can differ from the outbound distance when the route differs.",
};

export const PACK: ChoiceField = {
  id: "pack",
  kind: "choice",
  label: "Energy for the return",
  step: "range",
  hint: "Whether the energy loaded at launch has to cover both legs.",
  options: [
    {
      value: "same",
      label: "Same pack or tank",
      note: "One load covers the whole flight",
    },
    {
      value: "replenished",
      label: "Swapped or recharged at the site",
      note: "Each leg starts full",
    },
  ],
};

export interface RangeSummary {
  outboundKm: number | null;
  returnKm: number | null;
  /** Distance flown, once every leg of the profile is entered. */
  totalKm: number | null;
  /**
   * The site cannot be farther than the shorter leg in a straight line. Null
   * until the legs are known.
   */
  farthestSiteKm: number | null;
  samePack: boolean | null;
}

export function rangeSummary(draft: Draft): RangeSummary {
  const leg = (phase: "outbound" | "return", field: NumberField) => {
    if (!hasPhase(draft, phase)) return undefined;
    const reading = readNumber(draft, field);
    return reading.status === "ok" ? reading.value : null;
  };
  const outbound = leg("outbound", OUTBOUND_KM);
  const back = leg("return", RETURN_KM);
  const legs = [outbound, back].filter((value) => value !== undefined);
  const known = legs.filter((value) => value !== null);
  const complete = legs.length > 0 && known.length === legs.length;
  const pack = readChoice(draft, PACK);

  return {
    outboundKm: outbound ?? null,
    returnKm: back ?? null,
    totalKm: complete ? known.reduce((sum, value) => sum + value, 0) : null,
    farthestSiteKm: complete ? Math.min(...known) : null,
    samePack: pack === null ? null : pack === "same",
  };
}
