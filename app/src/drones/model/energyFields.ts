import { z } from "zod";

import type { NumberField } from "./fields";

const field = (
  id: string,
  label: string,
  unit: string,
  schema: z.ZodType<number, number>,
  hint: string
): NumberField => ({
  id,
  kind: "number",
  label,
  unit,
  step: "energy",
  schema,
  hint,
});

const positive = z.number().positive("Enter a value above zero.");

export const CLIMB_RATE = field(
  "climbRate",
  "Climb rate",
  "m/s",
  positive,
  "Vertical speed held in every climb, flown at the cruise airspeed. A faster climb needs more power for less time."
);
export const AUXILIARY_POWER = field(
  "auxiliaryPower",
  "Electronics power",
  "W",
  z.number().nonnegative("Power cannot be negative."),
  "Average draw of the autopilot, radio, payload and anything else on the main battery, for the whole flight."
);
export const HEADWIND = field(
  "headwind",
  "Headwind",
  "km/h",
  z.number().nonnegative("Enter the headwind as 0 or more."),
  "Wind against the aircraft, taken on the way out and on the way back. Enter 0 for still air."
);
export const RESERVE_SHARE = field(
  "reserveShare",
  "Reserve",
  "%",
  z
    .number()
    .nonnegative("Enter a share from 0 up to 100.")
    .lt(100, "Keep the share under 100."),
  "Share of the usable battery energy that must be left at landing. With a petrol engine the same share of the fuel is kept as well."
);
export const PACK_POWER = field(
  "packPower",
  "Battery power limit",
  "W/kg",
  positive,
  "The most power the pack can give continuously, per kilogram of pack. From the cell maker: rated continuous current times voltage, over pack mass."
);
export const HOVER_TIME_S: NumberField = {
  id: "hoverTimeS",
  kind: "number",
  label: "Hover time",
  unit: "s",
  step: "energy",
  optional: true,
  schema: z.number().nonnegative("Enter 0 or more."),
  hint: "Time spent in hover for each battery charge, takeoff and landing together. Enter 0 or clear it to leave hover out of the energy budget.",
};
export const HOVER_FM: NumberField = {
  id: "hoverFm",
  kind: "number",
  label: "Hover figure of merit",
  unit: "%",
  step: "energy",
  optional: true,
  schema: z
    .number()
    .positive("Enter a figure of merit above 0.")
    .max(100, "Figure of merit cannot pass 100."),
  hint: "Ideal hover power over the power the rotor shaft really takes. Used with Hover time and the chosen lift rotors. Small propellers at full throttle on a bench come out lower than the typical range.",
  typical: "70 to 80%",
  cite: "Gundlach, Designing Unmanned Aircraft Systems, Eq. 8.10",
};

export const ENERGY_FIELDS = [
  CLIMB_RATE,
  AUXILIARY_POWER,
  HEADWIND,
  RESERVE_SHARE,
  PACK_POWER,
];

export const VTOL_ENERGY_FIELDS = [HOVER_TIME_S, HOVER_FM];
