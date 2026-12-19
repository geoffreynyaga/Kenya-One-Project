import { optionLabel, readChoice } from "./fields";
import { LANDING, LAUNCH } from "./launchFields";
import { LAYOUT, LIFT } from "./layoutFields";
import type { Draft } from "./study";

export interface Component {
  /** Fixed by the component's role, so later choices can refer to it. */
  id: string;
  parent: string | null;
  label: string;
}

const LAYOUT_PARTS: Record<string, Component[]> = {
  "flying-wing": [
    { id: "wing", parent: null, label: "Wing" },
    { id: "elevons", parent: "wing", label: "Elevons" },
  ],
  bwb: [
    { id: "wing", parent: null, label: "Wing" },
    { id: "centre-body", parent: "wing", label: "Centre body" },
    { id: "elevons", parent: "wing", label: "Elevons" },
  ],
  canard: [
    { id: "body", parent: null, label: "Body" },
    { id: "wing", parent: "body", label: "Main wing" },
    { id: "foreplane", parent: "body", label: "Foreplane" },
    { id: "fin", parent: "body", label: "Fin" },
  ],
  conventional: [
    { id: "body", parent: null, label: "Body" },
    { id: "wing", parent: "body", label: "Main wing" },
    { id: "tailplane", parent: "body", label: "Tailplane" },
    { id: "fin", parent: "body", label: "Fin" },
  ],
};

/** The parts the chosen layout, launch and landing call for. */
export function componentsOf(draft: Draft): Component[] {
  const parts = LAYOUT_PARTS[readChoice(draft, LAYOUT) ?? ""];
  if (!parts) return [];
  const root = parts[0].id;
  const extra: Component[] = [];
  if (readChoice(draft, LAUNCH) === "vtol") {
    const lift = readChoice(draft, LIFT);
    extra.push({
      id: "lift-system",
      parent: root,
      label: lift ? optionLabel(LIFT, lift) : "Vertical lift, not chosen",
    });
  }
  if (
    readChoice(draft, LAUNCH) === "wheels" ||
    readChoice(draft, LANDING) === "wheels"
  )
    extra.push({ id: "landing-gear", parent: root, label: "Landing gear" });
  if (readChoice(draft, LANDING) === "parachute")
    extra.push({ id: "parachute", parent: root, label: "Parachute" });
  return [...parts, ...extra];
}

export interface Conflict {
  message: string;
  step: string;
}

/** Combinations whose parts contradict each other, whatever their size. */
export function configurationConflicts(draft: Draft): Conflict[] {
  const launch = readChoice(draft, LAUNCH);
  const landing = readChoice(draft, LANDING);
  const lift = readChoice(draft, LIFT);
  const conflicts: Conflict[] = [];
  if (landing === "vertical" && launch !== null && launch !== "vtol")
    conflicts.push({
      step: "launch",
      message:
        "A vertical landing needs a vertical lift system, and this launch method does not include one.",
    });
  if (launch === "vtol" && lift === "tail-sitter" && landing === "wheels")
    conflicts.push({
      step: "launch",
      message:
        "A tail-sitter comes down on its tail, so it cannot also land on wheels.",
    });
  return conflicts;
}
