import { ruledOut } from "./engine";
import { optionLabel, readChoice } from "./fields";
import { landingField, landingOf, LAUNCH } from "./launchFields";
import { LAYOUT, LIFT } from "./layoutFields";
import { PROPULSION_TYPE } from "./sizingFields";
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
    landingOf(draft) === "wheels"
  )
    extra.push({ id: "landing-gear", parent: root, label: "Landing gear" });
  if (landingOf(draft) === "parachute")
    extra.push({ id: "parachute", parent: root, label: "Parachute" });
  return [...parts, ...extra];
}

export interface Conflict {
  message: string;
  step: string;
}

/** Combinations whose parts contradict each other, whatever their size. */
export function configurationConflicts(draft: Draft): Conflict[] {
  const field = landingField(draft);
  const conflicts =
    field && draft.choices.landing && !landingOf(draft)
      ? [{ step: "launch", message: "Choose a net or parachute for catapult recovery." }]
      : [];
  const power = readChoice(draft, PROPULSION_TYPE);
  const refusal = power && ruledOut(draft, PROPULSION_TYPE.id, power);
  return refusal
    ? [...conflicts, { step: "equipment", message: refusal }]
    : conflicts;
}
