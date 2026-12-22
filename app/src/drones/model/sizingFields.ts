import { z } from "zod";

import type { NumberField } from "./fields";

const share = z
  .number()
  .nonnegative("Enter a share from 0 up to 100.")
  .lt(100, "Keep the share under 100.");
const efficiency = z
  .number()
  .positive("Efficiency is above 0.")
  .max(100, "Efficiency cannot pass 100.");
const positive = z.number().positive("Enter a value above zero.");

const field = (
  id: string,
  label: string,
  unit: string,
  schema: z.ZodType<number, number>,
  hint: string,
  more: Partial<NumberField> = {}
): NumberField => ({
  id,
  kind: "number",
  label,
  unit,
  step: "sizing",
  schema,
  hint,
  ...more,
});

const GUNDLACH = "Gundlach, Designing Unmanned Aircraft Systems, 2012";
const RAYMER = "Raymer, Aircraft Design, 6th ed.";

export const CRUISE_SPEED = field(
  "cruiseSpeed",
  "Cruise airspeed",
  "km/h",
  positive,
  "True airspeed held in level flight, on every phase. In still air it is also the speed over the ground."
);
export const AVIONICS_MASS = field(
  "avionicsMass",
  "Avionics",
  "kg",
  z.number().nonnegative("Mass cannot be negative."),
  "Autopilot, radio, navigation and wiring. It does not grow with the aircraft."
);

export const STRUCTURE_SHARE = field(
  "structureShare",
  "Structure",
  "%",
  share,
  "Airframe mass as a share of take-off mass. It is held fixed, so a longer wing does not get heavier here.",
  { start: "25", cite: `${GUNDLACH}, Example 3.1` }
);
export const SUBSYSTEMS_SHARE = field(
  "subsystemsShare",
  "Subsystems",
  "%",
  share,
  "Actuators, landing gear and similar parts that grow with the aircraft, as a share of take-off mass.",
  { start: "5", cite: `${GUNDLACH}, Example 3.1` }
);
export const PROPULSION_SHARE = field(
  "propulsionShare",
  "Propulsion",
  "%",
  share,
  "Motor, controller and propeller as a share of take-off mass, without the battery.",
  { start: "10", cite: `${GUNDLACH}, Example 3.2` }
);

export const FRICTION = field(
  "friction",
  "Friction coefficient",
  "",
  positive,
  "Drag that does not come from lift, per unit of wetted area. It covers friction and a usual amount of separation.",
  {
    start: "0.0055",
    typical: "0.0045 to 0.0055 for light propeller aircraft",
    cite: `${RAYMER}, Table 12.3`,
  }
);
export const SPAN_EFFICIENCY = field(
  "spanEfficiency",
  "Oswald efficiency",
  "",
  z
    .number()
    .positive("Efficiency is above 0.")
    .max(1, "A single flat wing cannot pass 1."),
  "How close the drag due to lift comes to the least possible for this aspect ratio.",
  {
    start: "0.8",
    typical: "0.7 to 0.85",
    cite: `${RAYMER}, p. 444`,
  }
);

export const SPECIFIC_ENERGY = field(
  "specificEnergy",
  "Battery specific energy",
  "Wh/kg",
  positive,
  "Energy stored per kilogram of complete pack, with its casing and wiring. A bare cell stores more.",
  {
    start: "130",
    cite: "Gudmundsson, General Aviation Aircraft Design, Example 20-4",
  }
);
export const USABLE_SHARE = field(
  "usableShare",
  "Usable charge",
  "%",
  efficiency,
  "Share of the stored energy you are willing to draw before the pack counts as empty. Take it from the cell maker's discharge limit."
);
export const PACK_EFFICIENCY = field(
  "packEfficiency",
  "Discharge efficiency",
  "%",
  efficiency,
  "Share of the drawn energy that reaches the pack terminals rather than heating the pack. Take it from the pack's test data."
);
export const CONTROLLER_EFFICIENCY = field(
  "controllerEfficiency",
  "Controller efficiency",
  "%",
  efficiency,
  "Electrical power out of the speed controller over power in.",
  { start: "98", cite: `${RAYMER}, p. 756` }
);
export const MOTOR_EFFICIENCY = field(
  "motorEfficiency",
  "Motor efficiency",
  "%",
  efficiency,
  "Shaft power out over electrical power in, at the cruise setting.",
  { start: "95", cite: `${RAYMER}, p. 756` }
);
export const PROPELLER_EFFICIENCY = field(
  "propellerEfficiency",
  "Propeller efficiency",
  "%",
  efficiency,
  "Thrust times airspeed over shaft power, at cruise.",
  { start: "80", cite: `${RAYMER}, p. 756` }
);

export const SIZING_GROUPS: { title: string; fields: NumberField[] }[] = [
  { title: "Flight", fields: [CRUISE_SPEED] },
  {
    title: "Mass",
    fields: [
      AVIONICS_MASS,
      STRUCTURE_SHARE,
      SUBSYSTEMS_SHARE,
      PROPULSION_SHARE,
    ],
  },
  { title: "Drag", fields: [FRICTION, SPAN_EFFICIENCY] },
  {
    title: "Battery and propulsion",
    fields: [
      SPECIFIC_ENERGY,
      USABLE_SHARE,
      PACK_EFFICIENCY,
      CONTROLLER_EFFICIENCY,
      MOTOR_EFFICIENCY,
      PROPELLER_EFFICIENCY,
    ],
  },
];

export const SIZING_FIELDS = SIZING_GROUPS.flatMap(({ fields }) => fields);
