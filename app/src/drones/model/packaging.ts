import { sectionDepth } from "./mesh";
import { z } from "zod";
import type { Geometry, Body } from "./designFields";
import {
  balance,
  coordinate,
  drawnSize,
  overlaps,
  setupId,
  type Part,
} from "./equipment";
import { readChoice, readText } from "./fields";
import { MOUNT } from "./payloadFields";
import { stretchesHolding } from "./geometry";
import { airframeHits, turns } from "./propellerClearance";
import type { Draft } from "./study";
import { readSpar, sparBox } from "./spar";

export const pointMass = (p: Part) =>
  p.kind === "structure" || p.kind === "systems";

export interface Clash {
  ids: string[];
  message: string;
}

// The largest absolute y and z occur at a box corner. Intersect that line
// with the body, then inset each usable stretch by half the package length.
export function bodyRails(body: Body, part: Part): [number, number][] {
  if (!part.sizeMm) return [];
  const [length, width, height] = part.sizeMm;
  if (body.sections) {
    return stretchesHolding(
      body,
      [part.point[1], part.point[2]],
      [width / 1000, height / 1000]
    ).flatMap(([start, end]): [number, number][] => {
      const low = (body.noseX + start) * 1000 + length / 2;
      const high = (body.noseX + end) * 1000 - length / 2;
      return low <= high ? [[low, high]] : [];
    });
  }
  const [, y, z] = part.point;
  const cross =
    ((2 * Math.abs(y) + width / 1000) / body.width) ** 2 +
    ((2 * Math.abs(z) + height / 1000) / body.height) ** 2;
  if (cross > 1) return [];
  const travel = body.length * 500 * Math.sqrt(1 - cross) - length / 2;
  const mid = (body.noseX + body.length / 2) * 1000;
  return travel >= 0 ? [[mid - travel, mid + travel]] : [];
}

export function bodyRail(body: Body, part: Part): [number, number] | null {
  const rails = bodyRails(body, part);
  if (!rails.length) return null;
  return rails.reduce((best, rail) =>
    rail[1] - rail[0] > best[1] - best[0] ? rail : best
  );
}

const inRails = (rails: [number, number][], xMm: number) =>
  rails.some(([low, high]) => xMm >= low && xMm <= high);

// Test both chordwise ends at each panel boundary and both spanwise
// ends of the box. In a straight tapered panel each section facet is planar.
// This is an outer-envelope test, before skin, spar and wiring allowances.
export function insideWing({ wing, thickness }: Geometry, part: Part) {
  if (!wing || !thickness || !part.sizeMm) return null;
  const [x, y, z] = part.point;
  const [dx, dy, dz] = part.sizeMm.map((n) => n / 2000);
  const { stations, dihedralDeg } = wing;
  const inner = Math.max(0, Math.abs(y) - dy);
  const outer = Math.abs(y) + dy;
  const cuts = stations
    .map((s) => s.y)
    .filter((at) => at > inner && at < outer);
  return [inner, ...cuts, outer].every((at) => {
    const index = stations.findIndex((s, i) => i > 0 && s.y >= at);
    if (index < 1) return false;
    const a = stations[index - 1],
      b = stations[index];
    const t = (at - a.y) / (b.y - a.y);
    const chord = a.chord + t * (b.chord - a.chord);
    const edge = a.x + t * (b.x - a.x);
    const need =
      2 * (Math.abs(z - at * Math.tan((dihedralDeg * Math.PI) / 180)) + dz);
    return [x - dx, x + dx].every(
      (end) => sectionDepth((end - edge) / chord) * chord * thickness >= need
    );
  });
}

/** Where the swept discs of two propellers meet, as the end of a sentence. */
function discsMeet(a: Part, b: Part): string | null {
  if (!a.propDiameterMm || !b.propDiameterMm) return null;
  const reach = (a.propDiameterMm + b.propDiameterMm) / 2000;
  const [x, y, z] = a.point.map((at, i) => Math.abs(at - b.point[i]));
  for (const one of turns(a))
    for (const other of turns(b)) {
      if (one === "level" && other === "level") {
        if (Math.hypot(x, y) <= reach) return " from above";
      } else if (one === other) {
        if (Math.hypot(y, z) <= reach) return " in front view";
      } else {
        // One disc lies flat and the other stands up, so compare the boxes they fill.
        const [flat, upright] = one === "level" ? [a, b] : [b, a];
        if (
          y <= reach &&
          x <= flat.propDiameterMm! / 2000 &&
          z <= upright.propDiameterMm! / 2000
        )
          return "";
      }
    }
  return null;
}

/** Pairs of propellers that meet as drawn, with estimated sizes included. */
export const drawnDiscClashes = (parts: Part[]): Clash[] => {
  const drawn = parts
    .filter(({ invalid }) => !invalid)
    .map((part) => ({
      ...part,
      sizeMm: drawnSize(part),
      propDiameterMm: part.propDiameterMm ?? part.estimate?.propDiameterMm,
    })) as Part[];
  return drawn.flatMap((a, i) =>
    drawn.slice(i + 1).flatMap((b) => discClash(a, b))
  );
};

function discClash(a: Part, b: Part): Clash[] {
  const view = discsMeet(a, b);
  return view === null
    ? []
    : [
        {
          ids: [a.id, b.id],
          message: `${a.name} and ${b.name} have overlapping propeller discs${view}.`,
        },
      ];
}

// Screen projected swept discs conservatively. Axial staggering requires a
// separate clearance review, even if ideal zero-thickness discs do not touch.
export function clashes(
  draft: Draft,
  geometry: Geometry,
  parts: Part[]
): Clash[] {
  const issues: Clash[] = [];
  const known = parts.filter(
    (p) => !p.invalid && !p.provisional && p.sizeMm && !pointMass(p)
  );
  const spar = readSpar(draft);
  for (const [i, a] of known.entries()) {
    const tube =
      geometry.wing && spar.status === "ok"
        ? sparBox(geometry.wing, spar.tube.outerMm, a)
        : null;
    if (tube && overlaps(a, tube))
      issues.push({
        ids: [a.id],
        message: a.name + " is in the way of the wing spar.",
      });
    const internal =
      [
        "computer",
        "companion",
        "powerboard",
        "receiver",
        "battery",
        "fuel",
      ].includes(a.kind) ||
      (a.group === "Payload" && readChoice(draft, MOUNT) === "internal");
    const bodyFits = Boolean(
      geometry.body && inRails(bodyRails(geometry.body, a), a.point[0] * 1000)
    );
    if (internal && geometry.body && !bodyFits) {
      issues.push({
        ids: [a.id],
        message: a.name + " extends outside the body.",
      });
    }
    if (
      (a.kind === "servo" ||
        a.kind === "esc" ||
        (!geometry.body && internal)) &&
      !bodyFits &&
      insideWing(geometry, a) === false
    ) {
      issues.push({
        ids: [a.id],
        message: a.name + " extends outside the wing section.",
      });
    }
    for (const b of known.slice(i + 1)) {
      if (overlaps(a, b))
        issues.push({
          ids: [a.id, b.id],
          message: a.name + " overlaps " + b.name + ".",
        });
      issues.push(...discClash(a, b));
    }
  }
  issues.push(...airframeHits(geometry, known));
  return issues;
}

export const cgKeys = ["cgForwardMm", "cgAftMm"] as const;
const limits = z
  .tuple([coordinate, coordinate])
  .refine(([forward, aft]) => forward <= aft);
export function cgLimits(draft: Draft) {
  const range = limits.safeParse(
    cgKeys.map((key) => {
      const value = readText(draft.choices[key] ?? "", coordinate);
      return value.status === "ok" && !draft.provisional.includes(key)
        ? value.value
        : null;
    })
  );
  return range.success ? range.data : null;
}

type Interval = [number, number];
// Intersect the physical rail with both linear CG inequalities. Remove any
// open segment that collides with another known axis-aligned box.
export function batteryTravel(
  draft: Draft,
  geometry: Geometry,
  loads: Part[][]
): Interval[] | null {
  const [launch] = loads;
  const battery = launch.find((p) => p.kind === "battery");
  const range = cgLimits(draft);
  if (
    !battery?.sizeMm ||
    !battery.kg ||
    !geometry.body ||
    !range ||
    draft.choices.equipmentSetup !== setupId(draft)
  )
    return null;
  if (loads.some((parts) => !balance(parts))) return null;
  const rails = bodyRails(geometry.body, battery);
  if (!rails.length) return [];
  let cgLow = -Infinity;
  let cgHigh = Infinity;
  for (const parts of loads) {
    const mass = parts.reduce((sum, p) => sum + p.kg!, 0);
    const otherMoment = parts.reduce(
      (sum, p) => sum + (p.id === battery.id ? 0 : p.kg! * p.point[0] * 1000),
      0
    );
    cgLow = Math.max(cgLow, (range[0] * mass - otherMoment) / battery.kg);
    cgHigh = Math.min(cgHigh, (range[1] * mass - otherMoment) / battery.kg);
  }
  let segments: Interval[] = rails.flatMap(([low, high]): Interval[] => {
    const start = Math.max(low, cgLow);
    const end = Math.min(high, cgHigh);
    return start <= end ? [[start, end]] : [];
  });
  const spar = readSpar(draft);
  const tube =
    geometry.wing &&
    spar.status === "ok" &&
    sparBox(geometry.wing, spar.tube.outerMm, battery);
  for (const other of [...launch, ...(tube ? [tube] : [])]) {
    if (
      other === battery ||
      !other.sizeMm ||
      !overlaps(
        {
          ...battery,
          point: [other.point[0], battery.point[1], battery.point[2]],
        },
        other
      )
    )
      continue;
    const gap = (battery.sizeMm[0] + other.sizeMm[0]) / 2;
    const x = other.point[0] * 1000;
    segments = segments.flatMap(([l, h]): Interval[] => [
      ...(l <= x - gap ? [[l, Math.min(h, x - gap)] as Interval] : []),
      ...(h >= x + gap ? [[Math.max(l, x + gap), h] as Interval] : []),
    ]);
  }
  return segments;
}
