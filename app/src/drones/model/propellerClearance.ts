import type { Geometry } from "./designFields";
import type { Part } from "./equipment";
import { partFaces, SMOOTH, type Point } from "./mesh";

const NAMES: Record<string, string> = { body: "fuselage" };

/** The flat disc that the blades of a part sweep, in metres. */
function discOf({ kind, point, sizeMm, propDiameterMm }: Part) {
  if (!sizeMm || !propDiameterMm) return null;
  // A lift rotor turns on top of its motor, any other ahead of its motor.
  const upright = kind === "lift";
  const axis = upright ? 2 : 0;
  const level = point[axis] + ((upright ? 1 : -1) * sizeMm[axis]) / 2000;
  return { axis, level, centre: point, radius: propDiameterMm / 2000 };
}

/** Whether a flat face passes through a disc. */
function crosses(face: Point[], disc: NonNullable<ReturnType<typeof discOf>>) {
  const { axis, level, centre, radius } = disc;
  let hasBelow = false;
  let hasAbove = false;
  for (let i = 0; i < face.length; i++) {
    const delta = face[i][axis] - level;
    if (delta < 0) hasBelow = true;
    else hasAbove = true;
  }
  if (!hasBelow || !hasAbove) return false;
  const [u, v] = [0, 1, 2].filter((i) => i !== axis);
  const cut: [number, number][] = [];
  for (let i = 0; i < face.length; i++) {
    const a = face[i];
    const b = face[(i + 1) % face.length];
    const [below, above] = [a[axis] - level, b[axis] - level];
    if (below < 0 === above < 0) continue;
    const t = below / (below - above);
    cut.push([
      a[u] + t * (b[u] - a[u]) - centre[u],
      a[v] + t * (b[v] - a[v]) - centre[v],
    ]);
  }
  if (cut.length < 2) return false;
  const [[x, y], [endX, endY]] = cut;
  const [dx, dy] = [endX - x, endY - y];
  const along = -(x * dx + y * dy) / (dx * dx + dy * dy || 1);
  const t = Math.min(1, Math.max(0, along));
  return Math.hypot(x + t * dx, y + t * dy) < radius;
}

/** Whether any of a flat face lies inside the box of a part. */
function enters(face: Point[], { point, sizeMm }: Part) {
  for (let axis = 0; axis < 3; axis++) {
    const half = sizeMm![axis] / 2000;
    const low = point[axis] - half;
    const high = point[axis] + half;
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < face.length; i++) {
      const value = face[i][axis];
      if (value < min) min = value;
      if (value > max) max = value;
    }
    if (max <= low || min >= high) return false;
  }
  let left = face;
  for (const axis of [0, 1, 2])
    for (const side of [1, -1]) {
      const room = (at: Point) =>
        sizeMm![axis] / 2000 - side * (at[axis] - point[axis]);
      left = left.flatMap((a, i) => {
        const b = left[(i + 1) % left.length];
        const [from, to] = [room(a), room(b)];
        const kept = from > 0 ? [a] : [];
        if (from > 0 === to > 0) return kept;
        const t = from / (from - to);
        return [...kept, a.map((n, k) => n + t * (b[k] - n)) as Point];
      });
    }
  return left.length > 0;
}

/**
 * The parts of the airframe that each propeller, or the motor of a lift rotor,
 * runs into. Uses the same smooth mesh displayed on screen. Any other motor is
 * mounted on the airframe, so it may touch it.
 */
export function airframeHits(geometry: Geometry, parts: Part[]) {
  const swept = parts.flatMap((part) => {
    const disc = discOf(part);
    return disc ? [{ part, disc }] : [];
  });
  if (!swept.length || !geometry.thickness) return [];
  const airframe = partFaces(geometry, geometry.thickness, SMOOTH);
  return swept.flatMap(({ part, disc }) =>
    airframe.flatMap(({ id, faces }) => {
      const name = NAMES[id] ?? id;
      const message = faces.some((face) => crosses(face, disc))
        ? `${part.name} has a propeller that hits the ${name}.`
        : part.kind === "lift" && faces.some((face) => enters(face, part))
          ? `${part.name} touches the ${name}.`
          : null;
      return message ? [{ ids: [part.id], message }] : [];
    })
  );
}
