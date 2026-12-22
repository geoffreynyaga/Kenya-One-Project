import { readChoice, type ChoiceField } from "./fields";
import type { Draft } from "./study";

export const ROLE: ChoiceField = {
  id: "role",
  kind: "choice",
  label: "Mission role",
  step: "mission",
  hint: "What the flight is for. The role describes the job and does not change the layout.",
  options: [
    { value: "delivery", label: "Delivery", note: "Carries a load to a site" },
    { value: "survey", label: "Survey", note: "Covers an area with a sensor" },
    {
      value: "inspection",
      label: "Inspection",
      note: "Looks closely at one place",
    },
    {
      value: "interceptor",
      label: "Interceptor",
      note: "Reaches a moving target quickly",
    },
    { value: "custom", label: "Custom", note: "Described in the brief" },
  ],
};

export const PROFILE: ChoiceField = {
  id: "profile",
  kind: "choice",
  label: "Flight profile",
  step: "mission",
  hint: "The order of the flight phases. It decides which distances, altitudes and times are asked for next.",
  options: [
    {
      value: "return",
      label: "Out and back",
      note: "Reach the site, then return to launch",
    },
    {
      value: "station-return",
      label: "Out, stay, back",
      note: "Work on station before returning",
    },
    { value: "one-way", label: "One way", note: "Land at the site" },
    {
      value: "overhead",
      label: "Stay near launch",
      note: "Work around the launch point",
    },
  ],
};

/** The designer's own words, kept exactly as applied. */
export const BRIEF_ID = "brief";

export type PhaseId = "outbound" | "station" | "return";

export interface Phase {
  id: PhaseId;
  label: string;
}

const PHASES: Record<PhaseId, Phase> = {
  outbound: { id: "outbound", label: "Outbound" },
  station: { id: "station", label: "On station" },
  return: { id: "return", label: "Return" },
};

const ORDER: Record<string, PhaseId[]> = {
  return: ["outbound", "return"],
  "station-return": ["outbound", "station", "return"],
  "one-way": ["outbound"],
  overhead: ["station"],
};

/** The level-flight phases in the order they are flown, or none if unknown. */
export function phasesOf(draft: Draft): Phase[] {
  return (ORDER[readChoice(draft, PROFILE) ?? ""] ?? []).map(
    (id) => PHASES[id]
  );
}

export const hasPhase = (draft: Draft, id: PhaseId): boolean =>
  phasesOf(draft).some((phase) => phase.id === id);
