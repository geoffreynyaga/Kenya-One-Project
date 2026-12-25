import {
  COMMERCIAL_AIRCRAFT,
  type CommercialAircraft,
} from "../../model/commercialAircraft";
import { geometryOf } from "../../model/designFields";
import { DESIGNS } from "../../model/designs";
import { flightModel } from "../../model/energy";
import { RESERVE_SHARE } from "../../model/energyFields";
import { evaluate } from "../../model/evaluate";
import { need, needShare } from "../../model/inputs";
import {
  hasLiftRotors,
  LIFT_ID,
  liftMotors,
  LIFT_SYSTEMS,
  thrustToWeight,
} from "../../model/liftSystem";
import {
  AVIONICS_MASS,
  PROPULSION_SHARE,
  SPECIFIC_ENERGY,
  STRUCTURE_SHARE,
  SUBSYSTEMS_SHARE,
  USABLE_SHARE,
} from "../../model/sizingFields";
import { startsOf } from "../../model/starts";
import { createStudy, type Draft } from "../../model/study";
import AIRFRAMES from "./airframes.json";

/** One flight a maker publishes for an aircraft, with what is known about it. */
export interface Flight {
  id: string;
  payloadKg: number;
  minutes: number;
  cruiseMps: number;
  /** Takeoff mass on this flight. */
  takeoffKg?: number;
  rangeKm?: number;
  /** Nominal energy of the packs it carries. */
  batteryWh?: number;
  /** Where the published wording leaves the flight open to reading. */
  note?: string;
  source: string;
}

/** Masses from manuals, for aircraft whose product page leaves them out. */
interface Airframe {
  id: string;
  /** Ready to fly, without battery and payload. */
  emptyKg?: number;
  /** The bare frame, without motors and electronics. */
  frameKg?: number;
  /** Takeoff mass of the version weighed, when it is another one. */
  takeoffKg?: number;
}

interface Row {
  quantity: string;
  unit: string;
  real: number;
  /** One value per run, null where no design closes. */
  ours: (number | null)[];
}

interface Comparison {
  craft: CommercialAircraft;
  flight: Flight;
  sized: Row[];
  /** The maker's airframe, mass and battery in our flight model. */
  flown: Row[];
}

/** The values its complete designs use, which are also its estimates. */
const PACK = { usableShare: "80", packEfficiency: "95" };

/** Diamond packs, which Foxtech sells for the Baby Shark. */
const MODERN_PACK = 275;

const RUNS: { name: string; choices: Record<string, string> }[] = [
  { name: "default battery", choices: {} },
  {
    name: `${MODERN_PACK} Wh/kg battery`,
    choices: { [SPECIFIC_ENERGY.id]: `${MODERN_PACK}` },
  },
];

const airframeOf = (id: string): Airframe | undefined =>
  (AIRFRAMES as Airframe[]).find((item) => item.id === id);

const craftOf = (id: string) => {
  const craft = COMMERCIAL_AIRCRAFT.find((item) => item.id === id);
  if (!craft || craft.engine) throw new Error(`${id} has no battery flight`);
  return craft;
};

/** The flight as a study. Without `airframe` nothing of the real size is given. */
function studyOf(
  { id, payloadKg, minutes, cruiseMps }: Flight,
  extra: Record<string, string>,
  airframe = false
): Draft {
  const { referenceAirframe, ...layout } = DESIGNS.find(
    (design) => design.id === id
  )!.choices;
  return createStudy("Benchmark", {
    ...layout,
    ...(airframe && { referenceAirframe }),
    ...PACK,
    role: "survey",
    profile: "overhead",
    timeMeasure: "endurance",
    requiredTime: `${minutes}`,
    payloadMass: `${payloadKg}`,
    cruiseSpeed: (cruiseMps * 3.6).toFixed(1),
    ...extra,
  }).draft;
}

/** Our design for a flight, with the smallest lift motors that hold it up. */
function sizeFor(flight: Flight, extra: Record<string, string>) {
  const sized = (choices: Record<string, string>) => {
    const { preview } = startsOf(studyOf(flight, { ...extra, ...choices }));
    return { draft: preview, result: evaluate(preview) };
  };
  const systems = hasLiftRotors(studyOf(flight, extra)) ? LIFT_SYSTEMS : [];
  let tried: ReturnType<typeof sized> | undefined;
  for (const system of systems) {
    tried = sized({ [LIFT_ID]: system.id });
    const { result } = tried;
    if (
      result.status === "ok" &&
      thrustToWeight(system, result.takeoffKg) > 1
    )
      break;
  }
  const { draft, result } = tried ?? sized({});
  if (result.status !== "ok") return null;
  const { spanM, areaM2, body } = geometryOf(draft);
  return {
    takeoffKg: result.takeoffKg,
    emptyKg: result.takeoffKg - result.batteryKg - flight.payloadKg,
    batteryWh: result.batteryKg * need(draft, SPECIFIC_ENERGY),
    spanM,
    areaM2,
    lengthM: body?.length ?? null,
    stallMps: result.stallKmh / 3.6,
  };
}

/** Minutes our flight model gives the maker's own airframe and battery. */
function minutesFlown(flight: Flight, craft: CommercialAircraft): number {
  const { preview } = startsOf(studyOf(flight, {}, true));
  const fly = flightModel(preview);
  if (typeof fly !== "function") throw new Error(`${flight.id}: ${fly.message}`);
  const takeoffKg = flight.takeoffKg ?? craft.takeoffKg;
  const [phase] = fly(takeoffKg - flight.payloadKg, 1).packs[0].phases;
  const usableWh =
    flight.batteryWh! *
    needShare(preview, USABLE_SHARE) *
    (1 - needShare(preview, RESERVE_SHARE));
  return (
    ((usableWh - phase.climbWh) * phase.minutes) /
    (phase.levelWh + phase.auxiliaryWh)
  );
}

interface Weighed {
  name: string;
  material: string;
  takeoffKg: number;
  real: number;
  ours: number;
}

const MATERIALS = [
  "Carbon fibre",
  "Fibreglass",
  "Kevlar or unnamed composite",
  "Foam with carbon fibre",
  "Foam",
  "Not published",
];

function materialOf({ material = "" }: CommercialAircraft): string {
  const has = (word: RegExp) => word.test(material.toLowerCase());
  const [carbon, glass, composite, mixed, foam, unknown] = MATERIALS;
  if (has(/foam/)) return has(/carbon/) ? mixed : foam;
  if (has(/carbon/)) return carbon;
  if (has(/glass/)) return glass;
  return has(/kevlar|composite/) ? composite : unknown;
}

/**
 * Our empty and frame masses at the published takeoff mass. No flight is
 * involved, so this covers aircraft whose endurance nobody publishes.
 */
export function weigh() {
  const empty: Weighed[] = [];
  const frame: Weighed[] = [];
  COMMERCIAL_AIRCRAFT.forEach((craft) => {
    const known = airframeOf(craft.id);
    const emptyKg = known?.emptyKg ?? craft.emptyKg;
    if (craft.engine || !(emptyKg || known?.frameKg)) return;
    const { choices } = DESIGNS.find(({ id }) => id === craft.id)!;
    const { preview } = startsOf(createStudy("Benchmark", choices).draft);
    const takeoffKg = known?.takeoffKg ?? craft.takeoffKg;
    const lift =
      LIFT_SYSTEMS.find((system) => thrustToWeight(system, takeoffKg) > 1) ??
      LIFT_SYSTEMS[LIFT_SYSTEMS.length - 1];
    const structure = needShare(preview, STRUCTURE_SHARE);
    const about = {
      name: craft.name,
      material: materialOf(craft),
      takeoffKg,
    };
    if (emptyKg)
      empty.push({
        ...about,
        real: emptyKg,
        ours:
          takeoffKg *
            (structure +
              needShare(preview, SUBSYSTEMS_SHARE) +
              needShare(preview, PROPULSION_SHARE)) +
          need(preview, AVIONICS_MASS) +
          (hasLiftRotors(preview) ? liftMotors(preview) * lift.kg : 0),
      });
    if (known?.frameKg)
      frame.push({
        ...about,
        real: known.frameKg,
        ours: takeoffKg * structure,
      });
  });
  return { empty, frame };
}

export function compare(flight: Flight): Comparison {
  const craft = craftOf(flight.id);
  const emptyKg = airframeOf(flight.id)?.emptyKg ?? craft.emptyKg;
  const designs = RUNS.map(({ choices }) => sizeFor(flight, choices));
  type Design = NonNullable<(typeof designs)[number]>;
  const row = (
    quantity: string,
    unit: string,
    real: number | undefined,
    read: (design: Design) => number | null
  ): Row[] =>
    real === undefined
      ? []
      : [{ quantity, unit, real, ours: designs.map((d) => d && read(d)) }];

  const flown: Row[] = [];
  if (flight.batteryWh) {
    const minutes = minutesFlown(flight, craft);
    flown.push({
      quantity: "Endurance",
      unit: "min",
      real: flight.minutes,
      ours: [minutes],
    });
    if (flight.rangeKm)
      flown.push({
        quantity: "Range",
        unit: "km",
        real: flight.rangeKm,
        ours: [(minutes * 60 * flight.cruiseMps) / 1000],
      });
  }
  return {
    craft,
    flight,
    sized: [
      ...row("Empty mass", "kg", emptyKg, (d) => d.emptyKg),
      ...row("Takeoff mass", "kg", flight.takeoffKg, (d) => d.takeoffKg),
      ...row("Battery", "Wh", flight.batteryWh, (d) => d.batteryWh),
      ...row("Span", "m", craft.spanM, (d) => d.spanM),
      ...row("Wing area", "m²", craft.wingAreaM2, (d) => d.areaM2),
      ...row("Length", "m", craft.lengthM, (d) => d.lengthM),
      ...row("Stall speed", "m/s", craft.stallMps, (d) => d.stallMps),
    ],
    flown,
  };
}

const shown = (value: number) =>
  value >= 100 ? value.toFixed(0) : value.toFixed(value >= 10 ? 1 : 2);
const percent = (share: number) => {
  const whole = Math.round(share * 100);
  return whole > 0 ? `+${whole}%` : `${whole}%`;
};
const table = (head: string[], rows: string[][]) =>
  [head, head.map(() => "---"), ...rows]
    .map((cells) => `| ${cells.join(" | ")} |`)
    .join("\n");

const cells = ({ real, ours }: Row) =>
  ours.flatMap((value) =>
    value === null
      ? ["none", ""]
      : [shown(value), percent(value / real - 1)]
  );

/** How many there are, their mean and the mean of their sizes. */
function spread(deltas: number[]): string[] {
  const mean = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;
  return deltas.length
    ? [
        `${deltas.length}`,
        percent(mean(deltas)),
        `${Math.round(100 * mean(deltas.map(Math.abs)))}%`,
      ]
    : ["0", "", ""];
}

function summary(rows: Row[], run: number) {
  const names = [...new Set(rows.map(({ quantity }) => quantity))];
  return table(
    ["Quantity", "Aircraft compared", "Average delta", "Average size of delta"],
    names.map((name) => [
      name,
      ...spread(
        rows.flatMap(({ quantity, real, ours }) => {
          const value = ours[run];
          return quantity !== name || value === null ? [] : [value / real - 1];
        })
      ),
    ])
  );
}

const weighedDelta = ({ real, ours }: Weighed) => ours / real - 1;

function byMaterial(rows: Weighed[]) {
  const share = (kg: number, { takeoffKg }: Weighed) =>
    `${shown(kg)} (${Math.round((100 * kg) / takeoffKg)}%)`;
  return table(
    ["Material", "Aircraft", "Takeoff (kg)", "Real (kg)", "Ours (kg)", "Delta"],
    MATERIALS.flatMap((material) =>
      rows
        .filter((row) => row.material === material)
        .map((row) => [
          material,
          row.name,
          shown(row.takeoffKg),
          share(row.real, row),
          share(row.ours, row),
          percent(weighedDelta(row)),
        ])
    )
  );
}

const materialSummary = (rows: Weighed[]) =>
  table(
    ["Material", "Aircraft compared", "Average delta", "Average size of delta"],
    [...MATERIALS, "All"].map((material) => [
      material,
      ...spread(
        rows
          .filter((row) => material === "All" || row.material === material)
          .map(weighedDelta)
      ),
    ])
  );

/** The headline figure for the README badge, in the form shields.io reads. */
export function badge(): string {
  const [aircraft, average] = spread(weigh().empty.map(weighedDelta));
  return `${JSON.stringify(
    {
      schemaVersion: 1,
      label: "drone empty mass against real aircraft",
      message: `${average} average, ${aircraft} aircraft`,
      color: "blue",
    },
    null,
    2
  )}\n`;
}

const list = (items: string[]) => items.join(", ") || "none";

function section({ craft, flight, sized, flown }: Comparison): string {
  const { payloadKg, minutes, cruiseMps, note, source } = flight;
  return [
    `### ${craft.name}`,
    `Material: ${craft.material ?? "not published"}.`,
    `Flight: ${payloadKg} kg payload for ${minutes} min at ${cruiseMps} m/s. [Source](${source})`,
    note,
    table(
      [
        "Our design",
        "Real",
        ...RUNS.flatMap(({ name }) => [`Ours, ${name}`, "Delta"]),
      ],
      sized.map((row) => [
        `${row.quantity} (${row.unit})`,
        shown(row.real),
        ...cells(row),
      ])
    ),
    flown.length &&
      table(
        ["Real aircraft in our flight model", "Published", "Ours", "Delta"],
        flown.map((row) => [
          `${row.quantity} (${row.unit})`,
          shown(row.real),
          ...cells(row),
        ])
      ),
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** The whole report. It holds no dates, so it changes only with the results. */
export function report(comparisons: Comparison[]): string {
  const { empty, frame } = weigh();
  const sized = comparisons.flatMap((item) => item.sized);
  const flown = comparisons.flatMap((item) => item.flown);
  const without = (run: number) =>
    list(
      comparisons
        .filter((item) => item.sized.some(({ ours }) => ours[run] === null))
        .map(({ craft }) => craft.name)
    );
  return `${[
    "# Drone sizing compared with real aircraft",
    "Written by `benchmark.test.ts`. Do not edit it by hand.",
    "Each aircraft is designed from nothing but its layout, payload, flight time and cruise speed, with the app's own estimates for the rest. The result is set beside the published figures. A delta is ours less the real one, as a share of the real one. A real aircraft is not a correct answer, so a delta is a thing to watch and not an error.",
    `Each design is made twice: with the app's default battery, and with one of ${MODERN_PACK} Wh/kg, the pack Foxtech lists for its Baby Shark. "None" means that no mass closes from the app's estimates. Figures nobody publishes are left out. Hover energy is not calculated.`,
    "## Empty mass by material",
    "Empty mass is the aircraft ready to fly, without battery and payload. Ours is worked out at the published takeoff mass, so neither the flight nor the battery affects it. The app has one structure share for every material, so the deltas show what that leaves out. Percentages in brackets are shares of the takeoff mass.",
    materialSummary(empty),
    byMaterial(empty),
    "The bare frame, without motors and electronics, beside our structure:",
    byMaterial(frame),
    "## Our designs",
    ...RUNS.flatMap(({ name }, run) => [
      `With the ${name}. No design closes for: ${without(run)}.`,
      summary(sized, run),
    ]),
    "## Real aircraft in our flight model",
    "This takes the published size, mass and battery and works out only how long it flies, so it tests drag and efficiency apart from the mass estimate.",
    summary(flown, 0),
    "## Each aircraft",
    ...comparisons.map(section),
  ].join("\n\n")}\n`;
}
