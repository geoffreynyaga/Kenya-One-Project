import { z } from "zod";
import { selectedHardware } from "./hardware";
import { LIFT_ROTORS, tiltsFront } from "./liftSystem";
import type { Draft } from "./study";
import { PACK_POWER } from "./energyFields";
import {
  PROPULSION_SHARE,
  sizingGroupsFor,
  SPECIFIC_ENERGY,
} from "./sizingFields";
import { readChoice, writeChoices, type FieldSpec } from "./fields";
import {
  ENGINE_MOUNT,
  isPetrol,
  petrolBatteryFields,
  selectedEngine,
  selectedLiftBattery,
} from "./engine";

export const counts = ["1", "2", "3", "4"] as const;
const countSchema = z.enum(counts);
/** Motors that push in cruise. A tilting front pair takes their place. */
export const motorCount = (draft: Draft) => {
  if (tiltsFront(draft)) return LIFT_ROTORS / 2;
  if (isPetrol(draft)) return 1;
  return Number(countSchema.safeParse(draft.choices.motorCount).data ?? "2");
};

export function powerConflict(draft: Draft) {
  if (isPetrol(draft)) return null;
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
  const replaced = new Set([
    ...(selectedHardware(draft) ? [PROPULSION_SHARE.id] : []),
    ...(installedPack(draft) ? [PACK_POWER.id, SPECIFIC_ENERGY.id] : []),
  ]);
  return fields.filter((field) => !replaced.has(field.id));
}

/** The cruise drives in words, for a table of designs. */
export const drivesLabel = (draft: Draft) => {
  const drive = isPetrol(draft)
    ? selectedEngine(draft)
    : selectedHardware(draft);
  return `${motorCount(draft)} × ${drive?.name ?? "Estimated"}`;
};

/** The chosen battery, whether it comes with a power system or feeds lift only. */
export function installedPack(draft: Draft) {
  const battery =
    selectedHardware(draft)?.battery ?? selectedLiftBattery(draft);
  return (
    battery && {
      battery,
      whPerKg: battery.wh / battery.kg,
      wattsPerKg: (battery.volts * battery.maxA) / battery.kg,
    }
  );
}

/** The sizing entries in use, by group, for the cruise power of this study. */
export function activeSizingGroups(draft: Draft) {
  const groups = sizingGroupsFor(
    draft,
    selectedHardware(draft) !== null,
    selectedEngine(draft) !== null
  );
  if (isPetrol(draft))
    groups.push({
      title: "Lift and electronics battery",
      fields: petrolBatteryFields(draft),
    });
  return groups
    .map((group) => ({ ...group, fields: powerFields(draft, group.fields) }))
    .filter(({ fields }) => fields.length > 0);
}

export function installedPower(draft: Draft) {
  const kit = selectedHardware(draft);
  if (!kit) return null;
  const { motor, esc } = kit;
  return { kit, driveKg: motorCount(draft) * (motor.kg + esc.kg) };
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

/**
 * Moves the engine to the other end. A position entered for the old end is
 * dropped, so the engine takes the suggested place at the new one.
 */
export function changeEngineMount(draft: Draft, mount: string): Draft {
  const choices = { ...draft.choices };
  if (mount !== readChoice(draft, ENGINE_MOUNT))
    for (const axis of ["x", "y", "z"]) {
      const id = `equipment.engine.${axis}`;
      if (!draft.locked.includes(id)) delete choices[id];
    }
  return writeChoices(
    {
      ...draft,
      choices,
      provisional: draft.provisional.filter((id) => id in choices),
    },
    { [ENGINE_MOUNT.id]: mount }
  );
}
