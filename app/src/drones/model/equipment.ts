import { z } from "zod";

import { readBoom } from "./boom";
import {
  FOREPLANE,
  TAILPLANE,
  type Body,
  type Geometry,
  type Surface,
} from "./designFields";
import type { Evaluation } from "./evaluate";
import { readChoice, readText, toText } from "./fields";
import type { Point } from "./mesh";
import { bodyCutAt } from "./geometry";
import { ENVELOPE, envelopeMm, MOUNT, payloadPlan } from "./payloadFields";
import type { Draft } from "./study";

import {
  ENGINE,
  ENGINE_MOUNT,
  FUEL_KG_PER_LITRE,
  isPetrol,
  LIFT_BATTERY,
  pushes,
  selectedEngine,
  selectedLiftBattery,
} from "./engine";
import { selectedHardware } from "./hardware";
import {
  drawnLift,
  hasLiftRotors,
  LIFT_ID,
  LIFT_ROTORS,
  liftMotors,
  selectedLift,
  squaresLift,
  tiltsFront,
} from "./liftSystem";
import {
  AVIONICS_PARTS,
  estimateSize,
  type SizeEstimate,
} from "./referenceParts";
import { motorCount } from "./powerSystem";
import { readSpar, sparBox } from "./spar";
export { motorCount } from "./powerSystem";

export const dimensions = ["length", "width", "height"] as const;
export const positiveMm = z.number().positive();
/** Parts a design can go without, by the ID of the part. */
export const OPTIONAL_PARTS = {
  companion: "Companion computer",
  powerboard: "Power distribution board",
} as const;
export type OptionalPart = keyof typeof OPTIONAL_PARTS;
export const optionalParts = Object.keys(OPTIONAL_PARTS) as OptionalPart[];
export const fittedKey = (id: OptionalPart) => `equipment.${id}.fitted`;
export const isFitted = (draft: Draft, id: OptionalPart) =>
  draft.choices[fittedKey(id)] === "yes" &&
  !draft.provisional.includes(fittedKey(id));
export const setupId = (draft: Draft) =>
  [
    motorCount(draft),
    draft.choices.payloadShape ?? "cargo",
    ...(isPetrol(draft)
      ? [
          "petrol",
          draft.choices[ENGINE.id],
          readChoice(draft, ENGINE_MOUNT),
          draft.choices[LIFT_BATTERY.id],
        ]
      : [draft.choices.hardwareId]),
    tiltsFront(draft) && "tilt",
    squaresLift(draft) && "x",
    hasLiftRotors(draft) && draft.choices[LIFT_ID],
    ...optionalParts.filter((id) => isFitted(draft, id)),
  ]
    .filter(Boolean)
    .join("-");
export type Kind =
  | "battery"
  | "fuel"
  | "motor"
  | "lift"
  | "esc"
  | "computer"
  | "companion"
  | "powerboard"
  | "receiver"
  | "servo"
  | "camera"
  | "cargo"
  | "structure"
  | "systems";
export interface Part {
  id: string;
  name: string;
  kind: Kind;
  group: string;
  point: Point;
  kg: number | null;
  sizeMm: Point | null;
  /** What to draw while `sizeMm` is unknown. Never used in a check. */
  estimate?: SizeEstimate | null;
  propDiameterMm: number | null;
  propPitchMm?: number | null;
  /** Whether the motor lifts in a hover and tilts forward for cruise. */
  tilts?: true;
  /** Whether the propeller turns behind the engine. */
  pusher?: boolean;
  /** Whether its distance out follows from the fore and aft spacing. */
  square?: boolean;
  /** Highest static bench thrust of a motor that lifts, once it is chosen. */
  benchKg?: number | null;
  /** Outside diameter of the tube that carries a lift motor. */
  boomMm?: number;
  /** The material of that tube. */
  boomMaterial?: string;
  provisional: boolean;
  invalid: boolean;
}
export const coordinate = z.number().finite();
export const axisKeys = ["x", "y", "z"] as const;
/** The rear lift motor on the same boom as each front one. */
const BOOM_REAR: Record<string, string> = {
  lift0: "lift1",
  tilt0: "lift1",
  lift2: "lift3",
  tilt1: "lift3",
};
/**
 * The entry that holds one measure of a part. Both motors of a lift boom share
 * the rear one's distance out, so the boom always runs straight fore and aft.
 */
export const keyFor = (id: string, axis: string) =>
  `equipment.${(axis === "y" && BOOM_REAR[id]) || id}.${axis}`;
/** The axes of a part that are entered rather than worked out. */
export const enteredAxes = ({ square }: Pick<Part, "square">) =>
  axisKeys.filter((axis) => !(square && axis === "y"));
export const placement = (
  id: string,
  point: Point,
  axes: readonly (typeof axisKeys)[number][] = axisKeys
) =>
  Object.fromEntries(
    axes.map((axis) => [
      keyFor(id, axis),
      toText(point[axisKeys.indexOf(axis)] * 1000, 2),
    ])
  );

export function balance(parts: Part[]): Point | null {
  if (
    !parts.length ||
    parts.some((p) => p.provisional || p.invalid || p.kg === null)
  )
    return null;
  const total = parts.reduce((s, p) => s + p.kg!, 0);
  if (!(total > 0)) return null;
  return axisKeys.map(
    (_, i) => parts.reduce((s, p) => s + p.point[i] * p.kg!, 0) / total
  ) as Point;
}

/** The size to draw in mm, whether or not a person has settled it. */
export const drawnSize = (part: Part) =>
  part.sizeMm ?? part.estimate?.sizeMm ?? null;

/** Height of a motor above its boom in mm. A tilting one sits on the tube's end. */
export const aboveBoom = (part: Part, boomMm: number) =>
  part.tilts ? 0 : ((drawnSize(part)?.[2] ?? 0) + boomMm) / 2;

type Solid = Pick<Part, "point" | "sizeMm">;

export function overlaps(a: Solid, b: Solid) {
  if (!a.sizeMm || !b.sizeMm) return false;
  return a.point.every(
    (x, i) =>
      Math.abs(x - b.point[i]) * 2000 + 1e-7 < a.sizeMm![i] + b.sizeMm![i]
  );
}

/** Furthest aft point of a surface. */
const behind = ({ stations }: Surface) =>
  Math.max(...stations.map(({ x, chord }) => x + chord));

/** Space from a lift rotor tip to the wing, as a share of its radius. */
const ROTOR_GAP = 0.1;

/** Half an inch between blades and airframe, as 14 CFR 23.925(d) asked for. */
const BLADE_GAP_M = 0.0127;

const SPREAD_STEP = 0.005;
const SPREAD_TRIES = 200;

/**
 * Moves each suggested centreline position clear of the parts before it, along
 * a body or across a wing without one. Positions a person set never move.
 */
function spread(
  parts: Part[],
  axis: 0 | 1,
  /** What else is in the way of a part. */
  obstacle: (part: Solid) => Solid | null
) {
  const drawn = (part: Part) => ({ ...part, sizeMm: drawnSize(part) });
  const settled = parts.filter((part) => !part.provisional).map(drawn);
  for (const part of parts) {
    if (!part.provisional || part.kind === "systems") continue;
    if (part.kind === "structure") continue;
    const trial = drawn(part);
    if (part.point[1] === 0)
      for (let i = 0; i < SPREAD_TRIES; i++) {
        trial.point = [...part.point];
        trial.point[axis] += (i % 2 ? 1 : -1) * Math.ceil(i / 2) * SPREAD_STEP;
        const fixed = obstacle(trial);
        if (
          !(fixed && overlaps(trial, fixed)) &&
          !settled.some((other) => overlaps(trial, other))
        ) {
          part.point = trial.point;
          break;
        }
      }
    settled.push({ ...trial, point: part.point });
  }
}

const halfWide = ([length, width, height]: Point): Point => [
  length,
  width / 2,
  height,
];

/** Lowest point of the body above a box of `length` centred at `x`. */
function underside(body: Body, x: number, length: number) {
  const SAMPLES = 8;
  return Math.min(
    ...Array.from({ length: SAMPLES + 1 }, (_, i) => {
      const at = x - body.noseX + (i / SAMPLES - 0.5) * length;
      const { centre, height } = bodyCutAt(body, at);
      return centre - height / 2;
    })
  );
}

/** Radius of the propeller to draw in metres. */
const drawnRadius = ({ propDiameterMm, estimate }: Part) =>
  (propDiameterMm ?? estimate?.propDiameterMm ?? 0) / 2000;

/** Whether a lift rotor `at` metres out stays clear of every cruise propeller. */
const isClear = (drives: Part[], at: number, reach: number) =>
  drives.every(
    (part) =>
      Math.abs(at - Math.abs(part.point[1])) >= reach + drawnRadius(part) - 1e-9
  );

const OUT_STEPS = 200;

/**
 * Least distance out for the lift rotors within `range` that meets each rule,
 * the most important first. A rule that leaves no place is dropped.
 */
function leastOut(
  [inner, outer]: [number, number],
  rules: ((at: number) => boolean)[]
) {
  const places = Array.from(
    { length: OUT_STEPS + 1 },
    (_, i) => inner + (i / OUT_STEPS) * (outer - inner)
  );
  return rules.reduce((left, rule) => {
    const kept = left.filter(rule);
    return kept.length ? kept : left;
  }, places)[0];
}

/** A box that holds the fuel, twice as long as it is wide. */
function fuelSize(kg: number | null): SizeEstimate | null {
  if (!kg) return null;
  const side = Math.cbrt((kg / FUEL_KG_PER_LITRE / 2) * 1e6);
  return {
    name: "Fuel volume alone",
    sizeMm: [2 * side, side, side],
    source: "",
    propDiameterMm: null,
    confirmable: false,
    note: "Enter the outside of the tank you choose",
  };
}

function startingEnvelope(preview: Draft): SizeEstimate | null {
  const sides = Object.values(ENVELOPE).map(({ id, schema }) => {
    const reading = readText(preview.choices[id] ?? "", schema);
    return reading.status === "ok" ? reading.value : null;
  });
  return sides.includes(null)
    ? null
    : {
        name: "Starting payload size",
        sizeMm: sides as Point,
        source: "",
        propDiameterMm: null,
        confirmable: false,
      };
}

// Keane et al., Small Unmanned Fixed-wing Aircraft Design, Table 15.1.
// Reference grams are ratios within each budget, never additional aircraft mass.
// Component centres are editable layout suggestions, not installation clearances.
export function equipment(
  draft: Draft,
  geometry: Geometry,
  result: Evaluation | null,
  landing = false,
  /** The draft with its starting values filled in, for drawing only. */
  preview = draft,
  /** Mass of the sized power parts, for drawing only, until it is worked out. */
  roughKg: Partial<Record<string, number>> = {}
) {
  const { wing, body } = geometry;
  const parts: Part[] = [];
  if (!wing) return parts;
  const root = wing.stations[0].chord;
  const half = wing.stations[wing.stations.length - 1].y;
  const foreplane = geometry.surfaces.find(({ id }) => id === FOREPLANE.id);
  const nose = body?.noseX ?? 0;
  const bay = body ? body.length : root;
  const plan = payloadPlan(draft);
  const motors = motorCount(draft);
  const kit = selectedHardware(draft);
  const petrol = isPetrol(draft) && !tiltsFront(draft);
  const engine = selectedEngine(draft);
  const lift = selectedLift(draft);
  const liftShown =
    lift ?? drawnLift(kit, result?.loadedKg ?? roughKg.Loaded ?? null);
  const products: Partial<
    Record<Kind, { kg: number; sizeMm: Point } | null>
  > = { ...(kit && { motor: kit.motor, esc: kit.esc, battery: kit.battery }), lift };
  const liftBattery = selectedLiftBattery(draft);
  if (liftBattery) products.battery = liftBattery;
  const drives: Partial<
    Record<Kind, { propDiameterMm: number; propPitchMm: number } | null>
  > = { motor: petrol ? engine : kit, lift };
  const budgets = new Map(result?.items.map((item) => [item.label, item.kg]));
  const payload = landing ? plan.landingKg : plan.phases[0]?.massKg;
  if (result && payload != null) budgets.set("Payload", payload);
  if (landing && result?.energy.fuel)
    budgets.set("Fuel", result.energy.fuel.reserveKg);
  const boom = readBoom(preview);
  const boomMm = boom.status === "ok" ? boom.tube.outerMm : undefined;
  const boomMaterial =
    boom.status === "ok" ? boom.tube.material.id : undefined;
  const engineShown: SizeEstimate | null = engine && {
    name: `${engine.name} drawing`,
    sizeMm: engine.boxMm,
    source: engine.source,
    propDiameterMm: engine.propDiameterMm,
    confirmable: true,
  };
  const estimate = (
    kind: Kind,
    group: string,
    kg: number | null
  ): SizeEstimate | null => {
    if (group === "Payload") return startingEnvelope(preview);
    if (kind === "lift")
      return { ...liftShown, source: "", confirmable: false };
    if (kind === "fuel") return fuelSize(result?.energy.fuel?.loadedKg ?? kg);
    if (kind === "motor" && petrol) return engineShown;
    return estimateSize(kind, kg);
  };
  const add = (
    id: string,
    name: string,
    kind: Kind,
    group: string,
    suggested: Point,
    share = 1,
    extra: Partial<Part> = {}
  ) => {
    let provisional = false;
    let invalid = false;
    const point = axisKeys.map((axis, i) => {
      if (!enteredAxes(extra).includes(axis)) return suggested[i];
      const key = keyFor(id, axis);
      const text = draft.choices[key];
      if (text === undefined || draft.provisional.includes(key))
        provisional = true;
      const reading = readText(text ?? "", coordinate);
      if (reading.status === "ok") return reading.value / 1000;
      if (text !== undefined) invalid = true;
      return suggested[i];
    }) as Point;
    const mass = budgets.get(group);
    const drive = drives[kind];
    const hardware = products[kind];
    const size = dimensions.map((dim) => {
      const key = keyFor(id, dim);
      const reading = readText(draft.choices[key] ?? "", positiveMm);
      return reading.status === "ok" && !draft.provisional.includes(key)
        ? reading.value
        : null;
    });
    const sizeMm =
      group === "Payload"
        ? envelopeMm(draft)
        : (hardware?.sizeMm ?? (size.includes(null) ? null : (size as Point)));
    const kg = mass === undefined ? null : (hardware?.kg ?? mass * share);
    parts.push({
      id,
      name,
      kind,
      group,
      point,
      kg,
      sizeMm,
      estimate: sizeMm
        ? null
        : estimate(
            kind,
            group,
            kg ?? (group in roughKg ? roughKg[group]! * share : null)
          ),
      propDiameterMm: drive?.propDiameterMm ?? null,
      propPitchMm: drive?.propPitchMm ?? null,
      provisional,
      invalid,
      ...extra,
    });
  };
  const centre = (fraction: number): Point => [nose + fraction * bay, 0, 0];
  add(
    "battery",
    petrol ? "Lift and electronics battery" : "Main battery",
    "battery",
    "Battery",
    centre(0.49)
  );
  if (petrol) add("fuel", "Fuel tank", "fuel", "Fuel", centre(0.36));
  const wingAt = (y: number, fraction: number): Point => {
    const out =
      wing.stations.find((s) => s.y >= Math.abs(y) && s.y > 0) ??
      wing.stations[wing.stations.length - 1];
    const inner = wing.stations[wing.stations.indexOf(out) - 1];
    const t = (Math.abs(y) - inner.y) / (out.y - inner.y);
    return [
      inner.x +
        t * (out.x - inner.x) +
        fraction * (inner.chord + t * (out.chord - inner.chord)),
      y,
      Math.abs(y) * Math.tan((wing.dihedralDeg * Math.PI) / 180),
    ];
  };
  if (plan.carriesLoad) {
    const camera = draft.choices.payloadShape === "camera";
    const name = camera ? "Camera payload" : "Payload";
    const kind = camera ? "camera" : "cargo";
    const mount = readChoice(draft, MOUNT);
    const rough = startingEnvelope(preview);
    const [length, width, height] = (
      envelopeMm(draft) ??
      rough?.sizeMm ?? [0, 0, 0]
    ).map((mm) => mm / 1000);
    const deep = geometry.thickness ?? 0;
    // Each mount has its own ID, so a position never carries over to another.
    if (mount === "wing")
      for (const side of [-1, 1]) {
        const y = Math.min(
          half,
          Math.max(half * 0.25, ((body?.width ?? 0) + width) / 2)
        );
        const [edge] = wingAt(y, 0);
        const chord = wingAt(y, 1)[0] - edge;
        const size = envelopeMm(draft);
        add(
          side < 0 ? "payloadLeft" : "payloadRight",
          `${name}, ${side < 0 ? "left" : "right"}`,
          kind,
          "Payload",
          [
            edge + Math.max(length / 2, chord / 4),
            side * y,
            wingAt(Math.max(0, y - width / 4), 0)[2] -
              (deep * chord + height) / 2,
          ],
          1 / 2,
          {
            sizeMm: size && halfWide(size),
            estimate:
              size || !rough
                ? null
                : { ...rough, sizeMm: halfWide(rough.sizeMm) },
          }
        );
      }
    else {
      const [x] = centre(0.22);
      const under = body ? underside(body, x, length) : (-deep * root) / 2;
      add(
        mount === "belly" ? "payloadBelly" : "payload",
        name,
        kind,
        "Payload",
        mount === "belly" ? [x, 0, under - height / 2] : centre(0.22)
      );
    }
  }
  const companion = isFitted(draft, "companion");
  const companionG = companion ? 1000 * AVIONICS_PARTS.companion.kg : 0;
  const avionicsG = 414 + 35 + companionG;
  add(
    "computer",
    "Flight controller + GPS",
    "computer",
    "Avionics",
    // A foreplane moves the neutral point ahead of the wing, so balance needs weight in the nose.
    centre(foreplane ? 0.13 : 0.68),
    414 / avionicsG
  );
  if (companion)
    add(
      "companion",
      OPTIONAL_PARTS.companion,
      "companion",
      "Avionics",
      centre(0.585),
      companionG / avionicsG
    );
  add(
    "receiver",
    "Radio receiver",
    "receiver",
    "Avionics",
    centre(0.81),
    35 / avionicsG
  );
  const tilts = tiltsFront(draft);
  const square = squaresLift(draft);
  const driveShare = (690 + 152) / 1201 / motors;
  const driveKg = budgets.get("Propulsion") ?? roughKg.Propulsion ?? null;
  const electricShown = kit
    ? { propDiameterMm: kit.propDiameterMm, sizeMm: kit.motor.sizeMm }
    : estimateSize("motor", driveKg === null ? null : driveKg * driveShare);
  const driveShown = petrol ? engineShown : electricShown;
  const sweptM = (driveShown?.propDiameterMm ?? 0) / 2000;
  if (petrol) {
    const pusher = pushes(draft);
    const reach = (engineShown?.sizeMm[0] ?? 0) / 2000;
    add(
      "engine",
      "Engine + propeller",
      "motor",
      "Propulsion",
      [pusher ? nose + bay + reach : nose - reach, 0, 0],
      1,
      { pusher }
    );
  }
  for (let i = 0; i < motors && !tilts && !petrol; i++) {
    const centreline = motors === 1 || (motors === 3 && i === 2);
    const clear = body ? body.width / 2 + sweptM * (1 + ROTOR_GAP) : 0;
    // The lift motors take the inner wing, so a pair starts outside them.
    const near = i < 2 && !(hasLiftRotors(draft) && motors < 4);
    const out = Math.min(half, Math.max(half * (near ? 0.32 : 0.68), clear));
    const y = centreline ? 0 : (i % 2 ? 1 : -1) * out;
    const suffix = motors === 1 ? "" : " " + (i + 1);
    const mount: Point = centreline ? [nose, 0, 0] : wingAt(y, 0);
    if (kit) mount[0] -= kit.motor.sizeMm[0] / 2000;
    if (!centreline && driveShown) {
      // The blades turn ahead of the wing over the whole width they sweep.
      const edges = [out - sweptM, out + sweptM].map(
        (at) => wingAt(Math.min(half, Math.max(0, at)), 0)[0]
      );
      const front = Math.min(...edges) - BLADE_GAP_M;
      mount[0] = Math.min(mount[0], front + driveShown.sizeMm[0] / 2000);
    }
    add(
      "motor" + i,
      "Motor + propeller" + suffix,
      "motor",
      "Propulsion",
      mount,
      driveShare
    );
    add(
      "esc" + i,
      "ESC" + suffix,
      "esc",
      "Propulsion",
      centreline ? centre(0.35) : wingAt(y, 0.4),
      359 / 1201 / motors
    );
  }
  for (const side of [-1, 1]) {
    add(
      side < 0 ? "left" : "right",
      side < 0 ? "Left servo" : "Right servo",
      "servo",
      "Subsystems",
      wingAt(side * half * 0.7, 0.73),
      58 / (116 + 300 + 42)
    );
  }
  const powerboard = isFitted(draft, "powerboard");
  const powerboardG = powerboard ? 1000 * AVIONICS_PARTS.powerboard.kg : 0;
  if (powerboard)
    add(
      "powerboard",
      OPTIONAL_PARTS.powerboard,
      "powerboard",
      "Subsystems",
      centre(0.42),
      powerboardG / (116 + 300 + 42)
    );
  add(
    "systems",
    "Wiring + other systems",
    "systems",
    "Subsystems",
    centre(0.94),
    (300 + 42 - powerboardG) / (116 + 300 + 42)
  );
  add("structure", "Airframe mass centre", "structure", "Structure", [
    root / 4,
    0,
    0,
  ]);
  const spar = readSpar(preview);
  spread(parts, body ? 0 : 1, (part) =>
    spar.status === "ok" ? sparBox(wing, spar.tube.outerMm, part) : null
  );
  if (hasLiftRotors(draft)) {
    const launchPayloadKg = plan.phases[0]?.massKg;
    const structurePart = parts.find(({ kind }) => kind === "structure");
    // Anchor the booms on the longitudinal CG of the rest of the aircraft at
    // launch so launch and landing share one fixed boom position and front and
    // rear lift motors share hover load evenly.
    let cgX = structurePart?.point[0] ?? root / 4;
    let momentX = 0;
    let totalMass = 0;
    const payloadParts = parts.filter(({ group }) => group === "Payload");
    for (const part of parts) {
      const kg =
        part.group === "Payload" &&
        result &&
        launchPayloadKg != null &&
        payloadParts.length > 0
          ? launchPayloadKg / payloadParts.length
          : part.kg;
      if (kg !== null && kg > 0) {
        momentX += part.point[0] * kg;
        totalMass += kg;
      }
    }
    if (totalMass > 0) cgX = momentX / totalMass;

    const radius = Math.max(
      liftShown.propDiameterMm / 2000,
      tilts ? sweptM : 0
    );
    const reach = radius * (1 + ROTOR_GAP);
    const inner = Math.min(half, (body?.width ?? 0) / 2 + reach);
    const edgesAt = (y: number, fraction: number) => {
      const beside = Math.min(half, Math.abs(y));
      return [beside - radius, beside + radius].map(
        (at) => wingAt(Math.min(half, Math.max(0, at)), fraction)[0]
      );
    };
    const tail = geometry.surfaces.find(({ id }) => id === TAILPLANE.id);
    const tailTip = tail ? tail.stations[tail.stations.length - 1].y : 0;
    const tailFront = tail ? Math.min(...tail.stations.map(({ x }) => x)) : Infinity;
    const foreTip = foreplane
      ? foreplane.stations[foreplane.stations.length - 1].y
      : 0;
    const foreRear = foreplane ? behind(foreplane) : -Infinity;
    const wingMotors = parts.filter(({ kind }) => kind === "motor");
    const aftAt = (y: number, inFront: boolean) => {
      if (!inFront) return Math.max(...edgesAt(y, 1)) + reach;
      // Without a clear place along the wing, the front pair goes further ahead.
      const foremost =
        Math.min(
          ...wingMotors
            .filter(
              (part) =>
                part.point[0] > Math.min(...edgesAt(part.point[1], 0)) - 2 * reach &&
                Math.abs(part.point[1] - y) < reach + drawnRadius(part) - 1e-9
            )
            .map((part) => part.point[0] - (drawnSize(part)?.[0] ?? 0) / 2000)
        ) - reach;
      return Math.min(
        foremost,
        Math.min(...edgesAt(y, 0)) - reach,
        // Balances the hover, as the centre of gravity is ahead of the wing.
        foreplane ? foreRear + reach : Infinity
      );
    };
    const H_ASPECT = 1.25;
    const boomSpanAt = (y: number): [number, number] => {
      const frontMax = aftAt(y, true);
      const rearMin = aftAt(y, false);
      const minHalf = Math.max(
        (rearMin - frontMax) / 2,
        cgX - frontMax,
        rearMin - cgX
      );
      if (square) {
        const arm = Math.max(minHalf, y);
        return [cgX - arm, cgX + arm];
      }
      const wantArm = Math.max(minHalf, H_ASPECT * y);
      const tailCap =
        tail && y - reach < tailTip
          ? Math.max(minHalf, tailFront - reach - cgX)
          : Infinity;
      const foreCap =
        foreplane && y - reach < foreTip
          ? Math.max(minHalf, cgX - (foreRear + reach))
          : Infinity;
      const arm = Math.min(wantArm, tailCap, foreCap);
      let frontX = cgX - arm;
      let rearX = cgX + arm;
      // Never push the front rotor into a foreplane; keep clearance over symmetry.
      if (foreplane && y - reach < foreTip && frontX < foreRear + reach) {
        frontX = Math.min(frontMax, foreRear + reach);
        rearX = Math.max(rearMin, 2 * cgX - frontX);
      }
      return [frontX, rearX];
    };
    const drives = wingMotors.filter(
      ({ point: [x, y] }) =>
        x > boomSpanAt(Math.max(inner, Math.abs(y)))[0] - reach
    );
    const out = leastOut(
      [inner, half],
      [
        (y) => {
          if (!square) return true;
          const [frontX, rearX] = boomSpanAt(y);
          return 2 * y >= rearX - frontX - 1e-9;
        },
        (y) => isClear(drives, y, reach),
        // The rear pair stays ahead of the tailplane, or outside its tips.
        (y) =>
          !tail ||
          y - reach >= tailTip ||
          boomSpanAt(y)[1] + reach <= tailFront,
        // The front pair stays behind the foreplane, or outside its tips.
        (y) =>
          !foreplane ||
          y - reach >= foreTip ||
          boomSpanAt(y)[0] - reach >= foreRear,
      ]
    );
    const [suggestedFront, suggestedRear] = boomSpanAt(out);
    const entered = (id: string, axis: "x" | "y", suggested: number) => {
      const entry = readText(draft.choices[keyFor(id, axis)] ?? "", coordinate);
      return entry.status === "ok" ? entry.value / 1000 : suggested;
    };
    const frontId = (i: number) => (tilts ? "tilt" + i / 2 : "lift" + i);
    const rearward = [1, 3].map((i) => entered("lift" + i, "x", suggestedRear));
    const forward = [0, 2].map((i) => entered(frontId(i), "x", suggestedFront));
    const squareY =
      Math.abs(rearward[0] + rearward[1] - forward[0] - forward[1]) / 4;
    const carried = { boomMm, boomMaterial, square };
    for (let i = 0; i < LIFT_ROTORS; i++) {
      const side = i < 2 ? -1 : 1;
      const inFront = i % 2 === 0;
      const sideName = side < 0 ? "left" : "right";
      const y = square
        ? side * squareY
        : entered(side < 0 ? "lift1" : "lift3", "y", side * out);
      const beside = Math.min(half, Math.abs(y));
      const [frontX, rearX] = square
        ? [suggestedFront, suggestedRear]
        : boomSpanAt(beside);
      const x = inFront ? frontX : rearX;
      const boomZ = wingAt(beside, 0)[2];
      if (tilts && inFront) {
        add(
          frontId(i),
          `Tilting motor, front ${sideName}`,
          "motor",
          "Propulsion",
          [x, y, boomZ],
          driveShare,
          {
            ...carried,
            tilts: true,
            benchKg: kit && kit.motor.testThrustG / 1000,
          }
        );
        add(
          "tiltEsc" + (i < 2 ? 0 : 1),
          `ESC, front ${sideName}`,
          "esc",
          "Propulsion",
          // Beside the boom, which runs through the wing.
          wingAt(side * Math.min(half, beside + 0.05), 0.4),
          359 / 1201 / motors
        );
        continue;
      }
      add(
        "lift" + i,
        `Lift motor, ${inFront ? "front" : "rear"} ${sideName}`,
        "lift",
        "Lift rotors",
        [
          x,
          y,
          boomZ + ((boomMm ?? 0) + liftShown.sizeMm[2]) / 2000,
        ],
        1 / liftMotors(draft),
        { ...carried, benchKg: lift?.test.thrustKg ?? null }
      );
    }
  }
  return parts;
}
