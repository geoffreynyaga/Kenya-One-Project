import type { Draft } from "./study";
import { readChoice, type ChoiceField } from "./fields";

export const LAUNCH: ChoiceField = {
  id: "launch",
  kind: "choice",
  label: "Launch method",
  step: "launch",
  hint: "How the aircraft goes from standing still to flying.",
  options: [
    { value: "hand", label: "Hand launch", note: "Thrown by one person" },
    {
      value: "catapult",
      label: "Catapult",
      note: "Accelerated along a rail",
    },
    {
      value: "wheels",
      label: "Wheeled takeoff",
      note: "Rolls on landing gear",
    },
    { value: "vtol", label: "VTOL", note: "Lifts vertically, then cruises" },
  ],
};

export const LANDING: ChoiceField = {
  id: "landing",
  kind: "choice",
  label: "Landing method",
  step: "launch",
  hint: "How the aircraft comes to rest. Choose the recovery equipment available at the landing site.",
  options: [
    { value: "skid", label: "Belly or skid", note: "Slides on the airframe" },
    { value: "wheels", label: "Wheels", note: "Rolls to a stop" },
    { value: "vertical", label: "Vertical", note: "Descends onto a pad" },
    { value: "net", label: "Net", note: "Caught by a net or line" },
    { value: "parachute", label: "Parachute", note: "Descends under canopy" },
  ],
};

/** Only catapult recovery requires a separate decision. */
export function landingField(draft: Draft): ChoiceField | null {
  if (readChoice(draft, LAUNCH) !== "catapult") return null;
  return { ...LANDING, options: LANDING.options.filter(
    ({ value }) => value === "net" || value === "parachute"
  ) };
}

export function landingOf(draft: Draft): string | null {
  switch (readChoice(draft, LAUNCH)) {
    case "hand": return "skid";
    case "wheels": return "wheels";
    case "vtol": return "vertical";
    default: {
      const field = landingField(draft);
      return field && readChoice(draft, field);
    }
  }
}
