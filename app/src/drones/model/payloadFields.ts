import { z } from "zod";

import {
  readChoice,
  readNumber,
  type ChoiceField,
  type NumberField,
} from "./fields";
import { phasesOf, type Phase } from "./missionFields";
import type { Draft } from "./study";

const mass = (id: string, label: string, hint: string): NumberField => ({
  id,
  kind: "number",
  label,
  unit: "kg",
  step: "payload",
  schema: z.number().positive("Enter a mass above zero."),
  hint,
});

export const PAYLOAD_MASS: NumberField = {
  ...mass(
    "payloadMass",
    "Payload at launch",
    "Everything carried for the mission rather than for flying, such as a parcel with its packaging or a camera. Enter 0 to launch empty."
  ),
  schema: z.number().nonnegative("Mass cannot be negative."),
};
export const DELIVERED_MASS = mass(
  "deliveredMass",
  "Mass delivered",
  "How much of the launch payload is left at the site. Packaging or a holder that comes back is not delivered."
);
export const COLLECTED_MASS = mass(
  "collectedMass",
  "Mass collected",
  "What the aircraft picks up at the site and carries from then on."
);

export const PAYLOAD_EVENT: ChoiceField = {
  id: "payloadEvent",
  kind: "choice",
  label: "What happens to it",
  step: "payload",
  hint: "The change is taken at the end of the first flight phase. On a flight to a site, that is on arrival.",
  options: [
    { value: "retain", label: "Kept on board", note: "Comes back unchanged" },
    { value: "deliver", label: "Delivered", note: "Some or all is left" },
    { value: "collect", label: "Collected", note: "More is picked up" },
    {
      value: "exchange",
      label: "Exchanged",
      note: "One load is left and another picked up",
    },
  ],
};

const side = (id: string, label: string, hint: string): NumberField => ({
  id,
  kind: "number",
  label,
  unit: "mm",
  step: "payload",
  schema: z.number().positive("Enter a length above zero."),
  hint,
});

export const ENVELOPE = {
  length: side(
    "payloadLength",
    "Length",
    "Longest size along the flight direction, with packaging and any space the load needs around it."
  ),
  width: side(
    "payloadWidth",
    "Width",
    "Largest size across the span, with packaging."
  ),
  height: side(
    "payloadHeight",
    "Height",
    "Largest vertical size, with packaging."
  ),
};

export const MOUNT: ChoiceField = {
  id: "mount",
  kind: "choice",
  label: "Where it is carried",
  step: "payload",
  hint: "An internal load sets the size of the body. An external one adds drag.",
  options: [
    { value: "internal", label: "Inside the airframe", note: "In a bay" },
    { value: "belly", label: "Under the body", note: "Out in the airflow" },
    { value: "wing", label: "Under the wings", note: "Out in the airflow" },
  ],
};

export const delivers = (draft: Draft): boolean =>
  ["deliver", "exchange"].includes(readChoice(draft, PAYLOAD_EVENT) ?? "");

export const collects = (draft: Draft): boolean =>
  ["collect", "exchange"].includes(readChoice(draft, PAYLOAD_EVENT) ?? "");

export interface PayloadPlan {
  phases: (Phase & { massKg: number | null })[];
  landingKg: number | null;
  heaviestKg: number | null;
  /** False only when the aircraft launches empty and stays empty. */
  carriesLoad: boolean;
  conflicts: string[];
}

/** Payload carried in each phase. One delivery and one pickup at most. */
export function payloadPlan(draft: Draft): PayloadPlan {
  const read = (field: NumberField) => {
    const reading = readNumber(draft, field);
    return reading.status === "ok" ? reading.value : null;
  };
  const event = readChoice(draft, PAYLOAD_EVENT);
  const launchKg = read(PAYLOAD_MASS);
  const deliveredKg = delivers(draft) ? read(DELIVERED_MASS) : 0;
  const collectedKg = collects(draft) ? read(COLLECTED_MASS) : 0;
  const conflicts: string[] = [];

  let landingKg: number | null = null;
  if (launchKg !== null && deliveredKg !== null && deliveredKg > launchKg)
    conflicts.push("The mass delivered is more than the payload at launch.");
  else if (
    event !== null &&
    launchKg !== null &&
    deliveredKg !== null &&
    collectedKg !== null
  )
    landingKg = launchKg - deliveredKg + collectedKg;

  return {
    phases: phasesOf(draft).map((phase, index) => ({
      ...phase,
      massKg: index === 0 ? launchKg : landingKg,
    })),
    landingKg,
    heaviestKg:
      launchKg === null || landingKg === null
        ? null
        : Math.max(launchKg, landingKg),
    carriesLoad: !(launchKg === 0 && event === "retain"),
    conflicts,
  };
}

/** Length, width and height in millimetres, once all three are entered. */
export function envelopeMm(draft: Draft): [number, number, number] | null {
  const sides = Object.values(ENVELOPE).map((field) => {
    const reading = readNumber(draft, field);
    return reading.status === "ok" ? reading.value : null;
  });
  return sides.some((value) => value === null)
    ? null
    : (sides as [number, number, number]);
}
