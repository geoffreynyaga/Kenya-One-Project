import { z } from "zod";

import type { ChoiceField, FieldSpec, NumberField } from "./fields";
import { readChoice } from "./fields";
import type { Draft } from "./study";

const share = z
  .number()
  .nonnegative("Enter a share from 0 up to 100.")
  .lt(100, "Keep the share under 100.");
const efficiency = z
  .number()
  .positive("Efficiency is above 0.")
  .max(100, "Efficiency cannot pass 100.");
const positive = z.number().positive("Enter a value above zero.");
const atLeastOne = z.number().min(1, "Enter 1 or more.");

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

export const PROPULSION_TYPE: ChoiceField = {
  id: "propulsionType",
  kind: "choice",
  step: "sizing",
  label: "Propulsion type",
  fallback: "battery",
  hint: "What turns the cruise propeller. A petrol engine is chosen on Equipment, and lift rotors stay electric. Jets are sized here only, and Energy does not cover them.",
  options: [
    {
      value: "battery",
      label: "Battery electric",
      note: "Constant-mass electric sizing (Eqs. 3.52, 3.54)",
    },
    {
      value: "reciprocating",
      label: "Piston or turboprop",
      note: "Fuel-burning propeller Breguet sizing (Eqs. 3.25, 3.27)",
    },
    {
      value: "jet",
      label: "Jet",
      note: "Fuel-burning jet Breguet sizing (Eqs. 3.33, 3.35)",
    },
  ],
};

export const PROPULSION_SIZING: ChoiceField = {
  id: "propulsionSizing",
  kind: "choice",
  step: "sizing",
  label: "Propulsion mass",
  fallback: "share",
  hint: "Enter propulsion as a direct share of takeoff mass, or derive it from aircraft and component power-to-weight ratios (Gundlach Eqs. 3.6–3.9).",
  options: [
    {
      value: "share",
      label: "Mass share",
      note: "Direct percentage of loaded mass",
    },
    {
      value: "ratio",
      label: "From P/W or T/W",
      note: "Sized from aircraft and component specific power",
    },
  ],
};

export const RAYMER_UAS_CLASS: ChoiceField = {
  id: "raymerUasClass",
  kind: "choice",
  step: "sizing",
  label: "Reference class",
  fallback: "UAV_Small",
  hint: "Raymer Table 3.1 statistical empty-weight curve used as a non-blocking sanity check beside the solved empty mass share.",
  options: [
    {
      value: "UAV_Small",
      label: "Small UAV",
      note: "A = 0.97, C = −0.06",
    },
    {
      value: "UAV_Tac_Recce_or_UCAV",
      label: "Tactical / UCAV",
      note: "A = 1.67, C = −0.16",
    },
    {
      value: "UAV_High_Altitude",
      label: "High altitude",
      note: "A = 2.75, C = −0.18",
    },
  ],
};

export type SizingPropulsionType = "battery" | "reciprocating" | "jet";
export type SizingPropulsionMode = "share" | "ratio";

export function propulsionTypeOf(draft: Draft): SizingPropulsionType {
  const value = readChoice(draft, PROPULSION_TYPE);
  if (value === "reciprocating" || value === "jet") return value;
  return "battery";
}

export function propulsionSizingOf(draft: Draft): SizingPropulsionMode {
  return readChoice(draft, PROPULSION_SIZING) === "ratio" ? "ratio" : "share";
}

export function raymerClassOf(draft: Draft): string {
  return readChoice(draft, RAYMER_UAS_CLASS) || "UAV_Small";
}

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
  "Airframe mass as a share of loaded mass. It is held fixed, so a longer wing does not get heavier here.",
  { start: "25", cite: `${GUNDLACH}, Example 3.1` }
);
export const SUBSYSTEMS_SHARE = field(
  "subsystemsShare",
  "Subsystems",
  "%",
  share,
  "Actuators, landing gear and similar parts that grow with the aircraft, as a share of loaded mass.",
  { start: "5", cite: `${GUNDLACH}, Example 3.1` }
);
export const PROPULSION_SHARE = field(
  "propulsionShare",
  "Propulsion",
  "%",
  share,
  "Motor, controller and propeller as a share of loaded mass, without the battery.",
  { start: "10", cite: `${GUNDLACH}, Example 3.2` }
);

export const AIRCRAFT_POWER_TO_WEIGHT = field(
  "aircraftPowerToWeight",
  "Aircraft P/W",
  "W/kg",
  positive,
  "Installed shaft power per kilogram of takeoff mass. Multiplied by solved takeoff mass to find required power.",
  {
    typical: "80 to 250 W/kg for fixed-wing propeller drones",
    cite: `${GUNDLACH}, Eqs. 3.6 and 3.7`,
  }
);
export const AIRCRAFT_THRUST_TO_WEIGHT = field(
  "aircraftThrustToWeight",
  "Aircraft T/W",
  "",
  positive,
  "Installed static thrust divided by takeoff weight.",
  {
    typical: "0.25 to 0.50 for small jet drones",
    cite: `${GUNDLACH}, Eq. 3.9`,
  }
);
export const INSTALL_FACTOR = field(
  "installFactor",
  "Install factor",
  "",
  atLeastOne,
  "Multiplier for mounts, exhaust, cowling and wiring around the bare engine or motor. Leave blank for 1.0.",
  { optional: true, typical: "1.0 to 1.3", cite: `${GUNDLACH}, Eqs. 3.6–3.9` }
);
export const POWERPLANT_SPECIFIC_POWER = field(
  "powerplantSpecificPower",
  "Engine or motor P/W",
  "W/kg",
  positive,
  "Rated power per kilogram of bare engine or electric motor.",
  {
    typical: "1,000 to 2,000 W/kg piston; 2,500 to 5,000 W/kg brushless motor",
    cite: `${GUNDLACH}, Eqs. 3.6 and 3.7`,
  }
);
export const CONTROLLER_SPECIFIC_POWER = field(
  "controllerSpecificPower",
  "Controller P/W",
  "W/kg",
  positive,
  "Rated power per kilogram of speed controller. Optional.",
  {
    optional: true,
    typical: "10,000 to 20,000 W/kg for brushless ESCs",
    cite: `${GUNDLACH}, Eq. 3.7`,
  }
);
export const PROPELLER_SPECIFIC_POWER = field(
  "propellerSpecificPower",
  "Propeller P/W",
  "W/kg",
  positive,
  "Rated power per kilogram of propeller assembly. Optional.",
  {
    optional: true,
    typical: "2,000 to 10,000 W/kg",
    cite: `${GUNDLACH}, Eqs. 3.6 and 3.7`,
  }
);
export const POWERPLANT_THRUST_TO_WEIGHT = field(
  "powerplantThrustToWeight",
  "Engine T/W",
  "",
  positive,
  "Bare jet engine static thrust divided by bare engine weight.",
  { typical: "4 to 8 for micro turbojets", cite: `${GUNDLACH}, Eq. 3.9` }
);

export const BSFC_G_KWH = field(
  "bsfcGKwh",
  "BSFC",
  "g/(kW·h)",
  positive,
  "Brake specific fuel consumption: grams of fuel burned per kilowatt-hour of shaft work (1 lb/(hp·h) = 608.3 g/(kW·h)).",
  {
    typical:
      "426 to 608 g/(kW·h) for petrol two-stroke model engines, about 304 for four-strokes",
    cite: `${GUNDLACH}, Table 8.1 and section 8.3.4`,
  }
);
export const TSFC_PER_H = field(
  "tsfcPerH",
  "TSFC",
  "1/h",
  positive,
  "Thrust specific fuel consumption: weight of fuel burned per hour per unit of thrust.",
  {
    typical: "1.0 to 1.6 /h for small turbojets",
    cite: `${GUNDLACH}, Eqs. 3.33 and 3.35`,
  }
);
export const MISSION_LOAD_FACTOR = field(
  "sizingLoadFactor",
  "Sustained turn n",
  "g",
  atLeastOne,
  "Average load factor during loiter or banked cruise. Leave blank for 1 g level flight.",
  { optional: true, typical: "1.0 level; 1.15 to 1.4 loiter", cite: `${GUNDLACH}, p. 70` }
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

/** Default electric sizing number fields (kept stable for starts and agent guide). */
export const SIZING_FIELDS = SIZING_GROUPS.flatMap(({ fields }) => fields);

/** Active sizing groups for the current propulsion type and sizing mode. */
export function sizingGroupsFor(
  draft: Draft,
  hasInstalledKit: boolean,
  hasEngine = false
): { title: string; fields: FieldSpec[] }[] {
  const propulsionType = hasInstalledKit ? "battery" : propulsionTypeOf(draft);
  const propulsionMode = hasInstalledKit ? "share" : propulsionSizingOf(draft);

  let propulsionRatioFields: NumberField[] = [];
  if (propulsionMode === "ratio") {
    propulsionRatioFields =
      propulsionType === "jet"
        ? [
            AIRCRAFT_THRUST_TO_WEIGHT,
            POWERPLANT_THRUST_TO_WEIGHT,
            INSTALL_FACTOR,
          ]
        : [
            AIRCRAFT_POWER_TO_WEIGHT,
            POWERPLANT_SPECIFIC_POWER,
            ...(propulsionType === "battery"
              ? [CONTROLLER_SPECIFIC_POWER]
              : []),
            PROPELLER_SPECIFIC_POWER,
            INSTALL_FACTOR,
          ];
  }

  let energyFields: NumberField[];
  if (propulsionType === "reciprocating") {
    energyFields = [BSFC_G_KWH, PROPELLER_EFFICIENCY, MISSION_LOAD_FACTOR];
  } else if (propulsionType === "jet") {
    energyFields = [TSFC_PER_H, MISSION_LOAD_FACTOR];
  } else {
    energyFields = [
      SPECIFIC_ENERGY,
      USABLE_SHARE,
      PACK_EFFICIENCY,
      CONTROLLER_EFFICIENCY,
      MOTOR_EFFICIENCY,
      PROPELLER_EFFICIENCY,
    ];
  }

  return [
    { title: "Flight", fields: [CRUISE_SPEED] },
    {
      title: "Mass",
      fields: [
        AVIONICS_MASS,
        STRUCTURE_SHARE,
        SUBSYSTEMS_SHARE,
        ...(hasInstalledKit || hasEngine
          ? []
          : [
              PROPULSION_SIZING,
              ...(propulsionMode === "share"
                ? [PROPULSION_SHARE]
                : propulsionRatioFields),
            ]),
      ],
    },
    { title: "Drag", fields: [FRICTION, SPAN_EFFICIENCY] },
    {
      title:
        propulsionType === "battery"
          ? "Battery and propulsion"
          : "Fuel and propulsion",
      fields: [
        ...(hasInstalledKit ? [] : [PROPULSION_TYPE]),
        ...energyFields,
      ],
    },
    { title: "Class check", fields: [RAYMER_UAS_CLASS] },
  ];
}

/** Required numeric sizing fields for the active propulsion mode. */
export function sizingFieldsFor(
  draft: Draft,
  hasInstalledKit = false,
  hasEngine = false
): NumberField[] {
  return sizingGroupsFor(draft, hasInstalledKit, hasEngine)
    .flatMap(({ fields }) => fields)
    .filter((item): item is NumberField => item.kind === "number");
}
