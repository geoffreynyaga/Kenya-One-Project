import { z } from "zod";
import type { Geometry } from "./designFields";
import type { Evaluation } from "./evaluate";
import { readText, toText } from "./fields";
import type { Point } from "./mesh";
import { envelopeMm, payloadPlan } from "./payloadFields";
import type { Draft } from "./study";

import { selectedHardware } from "./hardware";
import { motorCount } from "./powerSystem";
export { motorCount } from "./powerSystem";

export const dimensions = ["length", "width", "height"] as const;
export const positiveMm = z.number().positive();
export const setupId = (draft: Draft) =>
  [
    motorCount(draft),
    draft.choices.payloadShape ?? "cargo",
    draft.choices.hardwareId,
  ]
    .filter(Boolean)
    .join("-");
export type Kind =
  | "battery"
  | "motor"
  | "esc"
  | "computer"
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
  propDiameterMm: number | null;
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

// Keane et al., Small Unmanned Fixed-wing Aircraft Design, Table 15.1.
// Reference grams are ratios within each budget, never additional aircraft mass.
// Component centres are editable layout suggestions, not installation clearances.
export function equipment(
  draft: Draft,
  geometry: Geometry,
  result: Evaluation | null,
  landing = false
) {
  const { wing, body } = geometry;
  const parts: Part[] = [];
  if (!wing) return parts;
  const root = wing.stations[0].chord;
  const half = wing.stations[wing.stations.length - 1].y;
  const nose = body?.noseX ?? 0;
  const bay = body ? body.length : root;
  const plan = payloadPlan(draft);
  const motors = motorCount(draft);
  const kit = selectedHardware(draft);
  const budgets = new Map(result?.items.map((item) => [item.label, item.kg]));
  const payload = landing ? plan.landingKg : plan.phases[0]?.massKg;
  if (result && payload != null) budgets.set("Payload", payload);
  const add = (
    id: string,
    name: string,
    kind: Kind,
    group: string,
    preview: Point,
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
      return preview[i];
    }) as Point;
    const mass = budgets.get(group);
    const hardware =
      kind === "motor" || kind === "esc" || kind === "battery"
        ? kit?.[kind]
        : null;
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
    parts.push({
      id,
      name,
      kind,
      group,
      point,
      kg: mass === undefined ? null : (hardware?.kg ?? mass * share),
      sizeMm,
      propDiameterMm: kind === "motor" ? (kit?.propDiameterMm ?? null) : null,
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
  add(
    "computer",
    "Flight computer + GPS",
    "computer",
    "Avionics",
    centre(0.68),
    414 / (414 + 35)
  );
  add(
    "receiver",
    "Radio receiver",
    "receiver",
    "Avionics",
    centre(0.81),
    35 / (414 + 35)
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
  for (let i = 0; i < motors; i++) {
    const centreline = motors === 1 || (motors === 3 && i === 2);
    const y = centreline ? 0 : (i % 2 ? 1 : -1) * half * (i < 2 ? 0.32 : 0.68);
    const suffix = motors === 1 ? "" : " " + (i + 1);
    const mount: Point = centreline ? [nose, 0, 0] : wingAt(y, 0);
    if (kit) mount[0] -= kit.motor.sizeMm[0] / 2000;
    add(
      "motor" + i,
      "Motor + propeller" + suffix,
      "motor",
      "Propulsion",
      mount,
      (690 + 152) / 1201 / motors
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
  add(
    "systems",
    "Wiring + other systems",
    "systems",
    "Subsystems",
    centre(0.94),
    (300 + 42) / (116 + 300 + 42)
  );
  add("structure", "Airframe mass centre", "structure", "Structure", [
    root / 4,
    0,
    0,
  ]);
  return parts;
}
