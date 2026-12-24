import { z } from "zod";

import { readChoice, type NumberField } from "./fields";
import { LAUNCH } from "./launchFields";
import type { Draft } from "./study";

const positive = z.number().positive("Enter a value above zero.");

export const MAX_LIFT: NumberField = {
  id: "maxLift",
  kind: "number",
  label: "Maximum lift coefficient",
  unit: "",
  step: "evidence",
  schema: positive,
  hint: "The most lift the whole wing gives before it stalls, per unit of wing area and dynamic pressure. The area of a canard counts its foreplane too. Take it from tests of your section at this size. A finite wing gives less than its section does.",
};

export const LAUNCH_SPEED: NumberField = {
  id: "launchSpeed",
  kind: "number",
  label: "Launch airspeed",
  unit: "km/h",
  step: "evidence",
  schema: positive,
  hint: "Airspeed as the aircraft leaves the hand, the rail or the ground. It has to be safely above the stalling speed.",
};

/** A vertical launch starts from hover, so it has no launch airspeed. */
export const evidenceFields = (draft: Draft): NumberField[] =>
  readChoice(draft, LAUNCH) === "vtol"
    ? [MAX_LIFT]
    : [MAX_LIFT, LAUNCH_SPEED];
