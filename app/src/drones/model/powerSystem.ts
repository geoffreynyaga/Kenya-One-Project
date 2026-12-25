import { z } from "zod";
import { selectedHardware } from "./hardware";
import { LIFT_ROTORS, tiltsFront } from "./liftSystem";
import type { Draft } from "./study";
import { PACK_POWER } from "./energyFields";
import { PROPULSION_SHARE, SPECIFIC_ENERGY } from "./sizingFields";
import type { FieldSpec } from "./fields";

export const counts = ["1", "2", "3", "4"] as const;
const countSchema = z.enum(counts);
/** Motors that push in cruise. A tilting front pair takes their place. */
export const motorCount = (draft: Draft) =>
  tiltsFront(draft)
    ? LIFT_ROTORS / 2
    : Number(countSchema.safeParse(draft.choices.motorCount).data ?? "2");

export function powerConflict(draft: Draft) {
  if (
    !tiltsFront(draft) &&
    draft.choices.motorCount !== undefined &&
    (!countSchema.safeParse(draft.choices.motorCount).success ||
      draft.provisional.includes("motorCount"))
  )
    return "Choose a motor count on Equipment.";
  if (
    draft.choices.hardwareId &&
    (!selectedHardware(draft) || draft.provisional.includes("hardwareId"))
  )
    return "Choose a current power system on Equipment.";
  return null;
}

export function powerFields<T extends FieldSpec>(
  draft: Draft,
  fields: T[]
): T[] {
  if (!selectedHardware(draft)) return fields;
  const replaced = new Set([
    PACK_POWER.id,
    PROPULSION_SHARE.id,
    SPECIFIC_ENERGY.id,
  ]);
  return fields.filter((field) => !replaced.has(field.id));
}

export function installedPower(draft: Draft) {
  const kit = selectedHardware(draft);
  if (!kit) return null;
  const { battery, motor, esc } = kit;
  return {
    kit,
    driveKg: motorCount(draft) * (motor.kg + esc.kg),
    whPerKg: battery.wh / battery.kg,
    wattsPerKg: (battery.volts * battery.maxA) / battery.kg,
  };
}

// Keep the inner pair when adding a nose motor. A former nose motor must
// never appear at an outer wing station with the old centreline coordinates.
export function changeDriveCount(draft: Draft, count: string) {
  const before = motorCount(draft);
  const next = countSchema.parse(count);
  const choices = { ...draft.choices };
  for (const id of Object.keys(choices)) {
    const index = /^equipment\.(?:motor|esc)(\d+)\.[xyz]$/.exec(id)?.[1];
    if (index === undefined || draft.locked.includes(id)) continue;
    const centre = (n: number) => n === 1 || (n === 3 && index === "2");
    if (
      Number(index) >= Number(next) ||
      centre(before) !== centre(Number(next))
    )
      delete choices[id];
  }
  return {
    ...draft,
    choices: { ...choices, motorCount: next },
    provisional: draft.provisional.filter(
      (id) => id !== "motorCount" && id in choices
    ),
  };
}
