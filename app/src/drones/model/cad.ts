import { boomPairs, readBoom } from "./boom";
import { type Geometry, designFields } from "./designFields";
import { setupId, type Part } from "./equipment";
import { selectedHardware } from "./hardware";
import { pointMass } from "./packaging";
import { powerConflict } from "./powerSystem";
import { LAYOUT } from "./layoutFields";
import { meshOf, type Face, type Point } from "./mesh";
import { problemWith } from "./requirements";
import { exportStudy } from "./revisions";
import type { Draft, StudyRecord } from "./study";

/** STEP child geometry is in local mm. Its origin is expressed in aircraft mm. */
export interface CadBody {
  name: string;
  origin: Point;
  faces: Face[];
  /** A round tube in place of the faces, with its middle at the origin. */
  tube?: CadTube;
}

export interface CadTube {
  outerMm: number;
  /** Zero for a solid rod. */
  innerMm: number;
  /** From one end of the tube to the other. */
  along: Point;
}

export interface CadInput {
  draft: Draft;
  geometry: Geometry;
  parts: Part[];
  issues: string[];
}

export const cadMissing = (draft: Draft) =>
  [LAYOUT, ...designFields(draft)].filter((field) => problemWith(draft, field));

const mm = (p: Point): Point => p.map((n) => 1000 * n) as Point;

function box([length, width, height]: Point): Face[] {
  const top: Face = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, y]) => [(x * length) / 2, (y * width) / 2, height / 2]);
  const base: Face = top.map(([x, y, z]) => [x, y, -z]);
  const sides = top.map((a, i) => {
    const next = (i + 1) % top.length;
    return [a, base[i], base[next], top[next]];
  });
  return [top, ...sides, base.reverse()];
}

// The viewer leaves the bottom of the fin open inside the fuselage. Walk its
// free edges in reverse order to close that one loop at the foot of the fin.
function finBase(faces: Face[]): Face {
  const foot = Math.min(...faces.flat().map((p) => p[2]));
  const next = new Map<string, Point>();
  for (const face of faces) {
    face.forEach((p, i) => {
      const q = face[(i + 1) % face.length];
      if (p[2] === foot && q[2] === foot) next.set(q.join(), p);
    });
  }
  const loop: Face = [];
  let point = next.values().next().value;
  while (point && loop.length < next.size) {
    loop.push(point);
    point = next.get(point.join());
  }
  if (!loop.length || point?.join() !== loop[0].join())
    throw Error("Could not close the fin at the body.");
  return loop;
}

function airframe(geometry: Geometry) {
  const { wing, surfaces, body, thickness } = geometry;
  if (!wing || !thickness || geometry.wettedM2 === null)
    throw Error("Complete the airframe dimensions before exporting.");
  const bodies: CadBody[] = [];
  const add = (name: string, faces: Face[]) => {
    bodies.push({
      name,
      origin: [0, 0, 0],
      faces: faces.map((face) => face.map(mm)),
    });
  };
  const empty = { ...geometry, wing: null, surfaces: [] };
  const hull = body ? meshOf(empty, thickness) : [];
  if (body) add("Fuselage", hull);
  for (const surface of [wing, ...surfaces]) {
    // Keep the body when calculating the fin's attachment height. meshOf
    // appends the body last, so remove its faces before exporting this part.
    const faces = meshOf({ ...empty, wing: surface }, thickness);
    faces.length -= hull.length;
    if (surface.vertical) faces.push(finBase(faces));
    add(surface.label, faces);
  }
  return bodies;
}

export function cadOmission(draft: Draft, p: Part): string | null {
  if (pointMass(p)) return "Mass point only";
  if (p.invalid) return "Invalid position";
  if (
    p.provisional ||
    draft.choices.equipmentSetup !== setupId(draft) ||
    powerConflict(draft)
  )
    return "PROVISIONAL layout";
  if (!p.sizeMm) return "No solid dimensions";
  return null;
}

/** The tube under each pair of lift motors, or why it is left out. */
function booms(draft: Draft, parts: Part[]): CadBody[] | string {
  const reading = readBoom(draft);
  if (reading.status === "open") return "Boom size not confirmed";
  if (reading.status === "invalid") return reading.message.replace(/\.$/, "");
  const { outerMm, wallMm } = reading.tube;
  const lifts = parts.filter(({ kind }) => kind === "lift");
  const reason = lifts.map((part) => cadOmission(draft, part)).find(Boolean);
  if (reason) return reason;
  return boomPairs(parts).map((pair) => {
    const [front, rear] = pair.map(({ point, sizeMm }) => {
      const [x, y, z] = mm(point);
      return [x, y, z - (sizeMm![2] + outerMm) / 2];
    });
    return {
      name: `Lift boom, ${front[1] < 0 ? "left" : "right"}`,
      origin: front.map((at, i) => (at + rear[i]) / 2) as Point,
      faces: [],
      tube: {
        outerMm,
        innerMm: outerMm - 2 * wallMm,
        along: front.map((at, i) => rear[i] - at) as Point,
      },
    };
  });
}

export function cadAssembly({ draft, geometry, parts, issues }: CadInput) {
  const missing = cadMissing(draft);
  if (missing.length)
    throw Error("Confirm " + missing.map((f) => f.label).join(", ") + ".");
  const bodies = airframe(geometry);
  const checks = [...issues];
  const components = parts.map((p) => {
    const { id, name, kind, sizeMm, propDiameterMm, kg } = p;
    const centreMm = p.invalid || p.provisional ? null : mm(p.point);
    const reason = cadOmission(draft, p);
    if (!reason && centreMm && sizeMm) {
      bodies.push({
        name:
          p.kind === "motor" ? name.replace(" + propeller", " envelope") : name,
        origin: centreMm,
        faces: box(sizeMm),
      });
    } else if (!pointMass(p)) {
      checks.push(name + " omitted from CAD. " + reason + ".");
    }
    return {
      id,
      name,
      kind,
      centreMm,
      sizeMm,
      propDiameterMm,
      kg,
      omitted: reason,
    };
  });
  if (parts.some(({ kind }) => kind === "lift")) {
    const tubes = booms(draft, parts);
    if (typeof tubes === "string")
      checks.push(`Lift booms omitted from CAD. ${tubes}.`);
    else bodies.push(...tubes);
  }
  return { bodies, components, checks };
}

export type CadAssembly = ReturnType<typeof cadAssembly>;

export const cadManifest = (study: StudyRecord, assembly: CadAssembly) => ({
  ...exportStudy(study),
  cad: {
    status: "DRAFT",
    units: "mm",
    datum: "Wing root leading edge. X aft, Y right, Z up.",
    limitations:
      "Faceted airframe and axis-aligned equipment boxes. Lift booms pass through the wing without a cut-out. Propeller sweeps are shown only in the drawing. Verify fit, structure and flight performance independently.",
    solids: assembly.bodies.map((b) => b.name),
    hardware: selectedHardware(study.draft),
    components: assembly.components,
    openChecks: assembly.checks,
  },
});
