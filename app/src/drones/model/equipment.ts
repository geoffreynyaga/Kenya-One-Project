import { z } from "zod";

import { readBoom } from "./boom";
import { FOREPLANE, type Geometry, type Surface } from "./designFields";
import type { Evaluation } from "./evaluate";
import { readText, toText } from "./fields";
import type { Point } from "./mesh";
import { ENVELOPE, envelopeMm, payloadPlan } from "./payloadFields";
import type { Draft } from "./study";

import { selectedHardware } from "./hardware";
import {
  drawnLift,
  hasLiftRotors,
  LIFT_ID,
  LIFT_ROTORS,
  selectedLift,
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
    draft.choices.hardwareId,
    hasLiftRotors(draft) && draft.choices[LIFT_ID],
    ...optionalParts.filter((id) => isFitted(draft, id)),
  ]
    .filter(Boolean)
    .join("-");
export type Kind =
  | "battery"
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
  /** Outside diameter of the tube below a lift motor. */
  boomMm?: number;
  /** The material of that tube. */
  boomMaterial?: string;
  provisional: boolean;
  invalid: boolean;
}
export const coordinate = z.number().finite();
export const axisKeys = ["x", "y", "z"] as const;
export const keyFor = (id: string, axis: string) => `equipment.${id}.${axis}`;
export const placement = (id: string, point: Point) =>
  Object.fromEntries(
    axisKeys.map((axis, i) => [keyFor(id, axis), toText(point[i] * 1000, 2)])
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
  const lift = selectedLift(draft);
  const liftShown =
    lift ?? drawnLift(kit, result?.loadedKg ?? roughKg.Loaded ?? null);
  const products: Partial<
    Record<Kind, { kg: number; sizeMm: Point } | null>
  > = { ...(kit && { motor: kit.motor, esc: kit.esc, battery: kit.battery }), lift };
  const drives: Partial<
    Record<Kind, { propDiameterMm: number; propPitchMm: number } | null>
  > = { motor: kit, lift };
  const budgets = new Map(result?.items.map((item) => [item.label, item.kg]));
  const payload = landing ? plan.landingKg : plan.phases[0]?.massKg;
  if (result && payload != null) budgets.set("Payload", payload);
  const boom = readBoom(preview);
  const boomMm = boom.status === "ok" ? boom.tube.outerMm : undefined;
  const boomMaterial =
    boom.status === "ok" ? boom.tube.material.id : undefined;
  const estimate = (
    kind: Kind,
    group: string,
    kg: number | null
  ): SizeEstimate | null => {
    if (group === "Payload") return startingEnvelope(preview);
    if (kind === "lift")
      return { ...liftShown, source: "", confirmable: false };
    return estimateSize(kind, kg);
  };
  const add = (
    id: string,
    name: string,
    kind: Kind,
    group: string,
    suggested: Point,
    share = 1
  ) => {
    let provisional = false;
    let invalid = false;
    const point = axisKeys.map((axis, i) => {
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
      ...(kind === "lift" && { boomMm, boomMaterial }),
      provisional,
      invalid,
    });
  };
  const centre = (fraction: number): Point => [nose + fraction * bay, 0, 0];
  add("battery", "Main battery", "battery", "Battery", centre(0.49));
  const camera = draft.choices.payloadShape === "camera";
  if (plan.carriesLoad)
    add(
      "payload",
      camera ? "Camera payload" : "Payload",
      camera ? "camera" : "cargo",
      "Payload",
      centre(0.22)
    );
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
  const driveShare = (690 + 152) / 1201 / motors;
  const driveKg = budgets.get("Propulsion") ?? roughKg.Propulsion ?? null;
  const driveShown = kit
    ? { propDiameterMm: kit.propDiameterMm, sizeMm: kit.motor.sizeMm }
    : estimateSize("motor", driveKg === null ? null : driveKg * driveShare);
  const sweptM = (driveShown?.propDiameterMm ?? 0) / 2000;
  for (let i = 0; i < motors; i++) {
    const centreline = motors === 1 || (motors === 3 && i === 2);
    const clear = body ? body.width / 2 + sweptM * (1 + ROTOR_GAP) : 0;
    const out = Math.min(half, Math.max(half * (i < 2 ? 0.32 : 0.68), clear));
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
  if (hasLiftRotors(draft)) {
    const radius = liftShown.propDiameterMm / 2000;
    const reach = radius * (1 + ROTOR_GAP);
    // Clear of the drives, which take the first station out along the wing.
    const out = Math.min(
      half,
      Math.max(half * (motors === 1 ? 0.32 : 0.5), (body?.width ?? 0) / 2 + reach)
    );
    for (let i = 0; i < LIFT_ROTORS; i++) {
      const side = i < 2 ? -1 : 1;
      const ahead = i % 2 === 0;
      const edges = [out - radius, out + radius].map(
        (y) => wingAt(Math.min(half, Math.max(0, y)), ahead ? 0 : 1)[0]
      );
      add(
        "lift" + i,
        `Lift motor, ${ahead ? "front" : "rear"} ${side < 0 ? "left" : "right"}`,
        "lift",
        "Lift rotors",
        [
          ahead
            ? Math.min(
                Math.min(...edges) - reach,
                // Balances the hover, as the centre of gravity is ahead of the wing.
                foreplane ? behind(foreplane) + reach : Infinity
              )
            : Math.max(...edges) + reach,
          side * out,
          wingAt(out, 0)[2] + ((boomMm ?? 0) + liftShown.sizeMm[2]) / 2000,
        ],
        1 / LIFT_ROTORS
      );
    }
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
  return parts;
}
