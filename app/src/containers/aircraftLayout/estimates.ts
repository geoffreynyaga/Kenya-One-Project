import { M_PER_FT } from "../../domain/constants";
import { thickness } from "../../domain/naca";
import { estimatePropellerDiameter } from "../../domain/propellerSizing";
import {
  armFraction,
  TAIL_VOLUMES,
  raymerTailArm,
} from "../../domain/tailSizing";
import { uprightSeating } from "./fuselage";
import {
  checks,
  frame,
  rad,
  type Body,
  type Person,
  type SceneData,
  type Surface,
} from "./model";

/** A starting value worked out from the design, with the rule behind it. */
export interface Estimate {
  value: number;
  basis: string;
  cite?: string;
}
export type Estimates<K extends string = string> = Partial<Record<K, Estimate>>;

const inch = M_PER_FT / 12;
const RAYMER = "Raymer, Aircraft Design, 6th ed. (2018), ";
const GUDMUNDSSON = "Gudmundsson, General Aviation Aircraft Design (2013), ";

function estimate(
  value: number | null | undefined,
  basis: string,
  cite?: string
): Estimate | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? { value, basis, cite }
    : undefined;
}

const isJet = (type: string) =>
  type.startsWith("Jet_") || type === "Military_cargo_or_bomber";
const tan = (degrees: number) => Math.tan(rad(degrees));

/** Spanwise station of the mean chord of a straight tapered surface. */
const meanStation = (reach: number, taper: number) =>
  (reach * (1 + 2 * taper)) / (3 * (1 + taper));

/** Quarter chord of the mean chord, where the tail arm and CG are measured. */
const quarterChord = (s: Surface) =>
  s.x + s.root / 4 + meanStation(s.reach, s.taper) * tan(s.sweep);

function armLayout(type: string, engines: number | null) {
  if (type.startsWith("SailPlane")) return "sailplane";
  if (type === "Jet_Fighter" || type === "Jet_Trainer") return "aftEngines";
  if (engines === 1) return "frontProp";
  if (engines === null && !/Twin|Jet|Military/.test(type)) return "frontProp";
  return "wingEngines";
}

// Midpoints of Raymer Table 4.3: aspect ratio, then taper.
const TAIL_SHAPES = {
  fighter: { tail: [3.5, 0.3], fin: [1, 0.3] },
  sailplane: { tail: [8, 0.4], fin: [1.75, 0.5] },
  other: { tail: [4, 0.45], fin: [1.65, 0.45] },
} as const;

function tailRow(type: string) {
  if (type === "Jet_Fighter") return TAIL_SHAPES.fighter;
  if (type.startsWith("SailPlane")) return TAIL_SHAPES.sailplane;
  return TAIL_SHAPES.other;
}

/**
 * Leading edge sweep less quarter chord sweep, as tangents, for a straight
 * tapered surface with two halves.
 */
const edgeOffset = (aspect: number, taper: number) =>
  (1 - taper) / (aspect * (1 + taper));
const degrees = (tangent: number) => (Math.atan(tangent) * 180) / Math.PI;

function tailSweep(t: TailInputs, aspect: number, taper: number) {
  if (t.vertical) return isJet(t.type) ? 45 : 20;
  if (!t.wing || !t.plan) return null;
  const wingEdge = degrees(
    tan(t.wing.sweep) +
      edgeOffset(t.plan.span ** 2 / t.plan.area, t.wing.taper)
  );
  return degrees(tan(wingEdge + 5) - edgeOffset(aspect, taper));
}

export interface TailInputs {
  vertical: boolean;
  type: string;
  engines: number | null;
  plan: { area: number; mean: number; span: number } | null;
  length: number | null;
  /** The tail arm confirmed on the tail sizing sheet, m. */
  arm: number | null;
  wing?: Surface;
  sweep: number | null;
  ratio: number | null;
}

/** Size and shape of a tail surface before the control sheets settle it. */
export function tailShape(t: TailInputs) {
  const fraction = armFraction(armLayout(t.type, t.engines));
  const arm =
    t.arm ??
    (t.length && fraction ? raymerTailArm(t.length, fraction).arm : null);
  const volumes = TAIL_VOLUMES[t.type];
  const volume = t.vertical ? volumes?.vt : volumes?.ht;
  const reference = t.vertical ? t.plan?.span : t.plan?.mean;
  const area =
    arm && t.plan && volume && reference
      ? (volume * t.plan.area * reference) / arm
      : null;
  const [aspect, taper] = tailRow(t.type)[t.vertical ? "fin" : "tail"];
  const { wing } = t;
  const thinner = isJet(t.type) && !t.vertical ? 0.9 : 1;
  const carried = "Carried from the value confirmed on another sheet.";
  return {
    arm,
    area: estimate(
      area,
      "Typical tail volume for this class over the tail arm.",
      RAYMER + "Eqs. 6.28 and 6.29, Table 6.4, pp. 159–160."
    ),
    aspect: estimate(
      aspect,
      "Middle of the usual range for this class.",
      RAYMER + "Table 4.3, p. 111."
    ),
    taper: estimate(
      taper,
      "Middle of the usual range for this class.",
      RAYMER + "Table 4.3, p. 111."
    ),
    sweep:
      estimate(t.sweep, carried) ??
      estimate(
        tailSweep(t, aspect, taper),
        t.vertical
          ? "About 20° at low speed. 45° for jets, the middle of the usual 35° to 55°."
          : "Leading edge swept 5° more than the wing, so the tail stalls after it.",
        RAYMER + "§4.5.4, pp. 111–112."
      ),
    ratio:
      estimate(t.ratio, carried) ??
      estimate(
        wing && wing.ratio * thinner,
        "Same as the wing. A tailplane on a jet is 10% thinner.",
        RAYMER + "§4.5.4, p. 112."
      ),
  };
}

/** Where the tail surface sits, from the tail arm and the fuselage shape. */
export function tailPosition(
  s: Pick<Surface, "root" | "reach" | "taper" | "sweep" | "vertical">,
  arm: number | null,
  wing: Surface | undefined,
  body: Body | undefined
): Estimates<"x" | "y"> {
  if (!wing || !arm) return {};
  const x =
    quarterChord(wing) +
    arm -
    s.root / 4 -
    meanStation(s.reach, s.taper) * tan(s.sweep);
  const at = (station: number) =>
    body && frame(body, Math.min(1, Math.max(0, station / body.length)));
  const middle = at(x + s.root / 2),
    end = at(x + s.root);
  return {
    x: estimate(
      x,
      "Puts the tail quarter chord one tail arm behind the wing quarter chord.",
      RAYMER + "Fig. 6.2 and pp. 159–160."
    ),
    y: s.vertical
      ? estimate(
          end && end.y + end.ry,
          "Top of the fuselage where the fin ends, so the root joins the body."
        )
      : estimate(
          middle?.y,
          "Middle of the fuselage at this station, so the root joins the body."
        ),
  };
}

/** Clear space inside the fuselage once its structure is taken off. */
export function cabinEstimates(
  body: Body | undefined
): Estimates<"width" | "height" | "floor"> {
  if (!body) return {};
  const cite = RAYMER + "§9.3, p. 267.";
  const basis =
    "Takes 1 in of structure off each side of the fuselage. A jumbo jet needs about 4 in.";
  return {
    width: estimate(body.width - 2 * inch, basis, cite),
    height: estimate(body.depth - 2 * inch, basis, cite),
    floor: estimate(
      inch - body.depth / 2,
      "1 in of structure above the bottom of the fuselage.",
      cite
    ),
  };
}

// Feet of the drawn occupant sit this fraction of seated height below the seat.
const FEET = 0.416;
const LEGS = 0.71;

function abreast(widthIn: number) {
  const seats = Math.floor(widthIn / uprightSeating.perSeat);
  return seats > 2
    ? Math.max(2, Math.floor((widthIn - 12) / uprightSeating.perSeat))
    : Math.max(1, seats);
}

/** Largest occupant and closest rows the small-aircraft tables allow for. */
export function seatEstimates(
  total: number,
  cabin: SceneData["cabin"]
): Estimates<"height" | "across" | "pitch" | "spacing"> {
  return {
    height: estimate(
      38 * inch,
      "A 95th percentile pilot, 40 in seated with a helmet, less 2 in for the helmet.",
      RAYMER + "Fig. 9.1, p. 263, measured on its 4 in grid."
    ),
    across: estimate(
      cabin && Math.min(total, abreast(cabin.width / inch)),
      "As many 20 in seats as the clear cabin width holds, with a 12 in aisle once there are more than two.",
      GUDMUNDSSON + "§12.3.4, p. 533; " + RAYMER + "Table 9.1, p. 267."
    ),
    pitch: estimate(
      31 * inch,
      "Middle of the 30 to 32 in range for small aircraft.",
      RAYMER + "Table 9.1, p. 267."
    ),
    spacing: estimate(
      uprightSeating.perSeat * inch,
      "20 in of cabin width for each person.",
      GUDMUNDSSON + "§12.3.4, p. 533."
    ),
  };
}

// The mount holds the engine about half its own length ahead of the firewall.
const MOUNT = 1.5;
const firewall = (plane: number, length: number) => plane + MOUNT * length;

const STEPS = 160;

/**
 * The station of the first row and the seat height that cause the fewest
 * layout warnings, preferring a low seat and then a forward row. A typed x or
 * y is kept and only the other one is searched.
 */
export function rowEstimates(
  scene: SceneData,
  height: number,
  outermost: number,
  typed: { x?: number; y?: number },
  seats: (x: number, y: number) => Person[]
): Estimates<"x" | "y"> {
  const { body, cabin, engines } = scene;
  if (!body || !cabin) return {};
  const nose = engines?.length === 1 ? engines[0] : undefined;
  const from = (nose ? firewall(nose.at[0], nose.size[0]) : 0) + LEGS * height;
  const across = Math.min(1, outermost / (body.width / 2));
  const curve = (body.depth / 2) * Math.sqrt(1 - across ** 2);
  const low = Math.max(cabin.floor, -curve) + FEET * height;
  const high = Math.min(cabin.floor + cabin.height, curve) - height;
  if (![from, low, high].every(Number.isFinite)) return {};
  // Rounding down would put the feet through the floor.
  const lowest = Math.ceil(low * 1000) / 1000;
  const ys =
    typed.y === undefined
      ? [lowest, ...(high > low ? [(low + high) / 2] : [])]
      : [typed.y];
  const xs =
    typed.x === undefined
      ? Array.from(
          { length: STEPS },
          (_, i) => from + ((body.length - from) * i) / STEPS
        )
      : [typed.x];
  let best: { x: number; y: number; faults: number } | undefined;
  for (const y of ys)
    for (const x of xs) {
      if (best?.faults === 0) break;
      const people = seats(x, y);
      if (!people.every(({ at }) => at.every(Number.isFinite))) return {};
      const faults = checks({
        finish: null,
        body,
        cabin,
        engines,
        people,
      }).length;
      if (!best || faults < best.faults) best = { x, y, faults };
    }
  return {
    x: estimate(
      best?.x,
      "Furthest forward station where the people fit inside the fuselage, clear of the engine and the plane of any propeller."
    ),
    y: estimate(
      best?.y,
      "Feet just above the floor, or raised to the middle of the cabin when the fuselage narrows around the rows."
    ),
  };
}

/** Outside size of an engine from its power, m. */
export function engineSize(
  bhp: number
): Estimates<"Length" | "Height" | "Width"> {
  // Table 10.4 covers opposed pistons from 60 to 500 bhp, turboprops to 5000.
  if (!(bhp >= 60 && bhp <= 5000)) return {};
  const cite = RAYMER + "Table 10.4, p. 321.";
  if (bhp <= 500) {
    const basis = "Typical horizontally opposed piston engine of this power.";
    return {
      Length: estimate(0.32 * bhp ** 0.424 * M_PER_FT, basis, cite),
      Height: estimate(1.95 * M_PER_FT, basis, cite),
      Width: estimate(2.7 * M_PER_FT, basis, cite),
    };
  }
  const basis = "Typical turboprop of this power.";
  const diameter = estimate(0.8 * bhp ** 0.12 * M_PER_FT, basis, cite);
  return {
    Length: estimate(0.35 * bhp ** 0.373 * M_PER_FT, basis, cite),
    Height: diameter,
    Width: diameter,
  };
}

/** Propeller diameter, ft, and the blade count that suits it. */
export function propEstimates(
  engine: { ratedHp: number; rpm: number } | null,
  diameterFt: number | null
): Estimates<"diameterFt" | "blades"> {
  if (!engine || !(engine.ratedHp > 0) || !(engine.rpm > 0)) return {};
  const typical = estimatePropellerDiameter({
    ratedPowerBhp: engine.ratedHp,
    ratedRpm: engine.rpm,
  });
  const cite = GUDMUNDSSON + "Eq. 14-22, Table 14-2, pp. 609–610.";
  const diameter = diameterFt ?? typical.threeBladeFt;
  const [blades] = (
    [
      [2, typical.twoBladeFt],
      [3, typical.threeBladeFt],
      [4, typical.fourPlusBladeFt],
    ] as const
  ).reduce((a, b) =>
    Math.abs(b[1] - diameter) < Math.abs(a[1] - diameter) ? b : a
  );
  return {
    diameterFt: estimate(
      typical.threeBladeFt,
      "Three-blade propeller for this power.",
      cite
    ),
    blades: estimate(
      blades,
      "The blade count whose typical diameter at this power is closest to the propeller diameter.",
      cite
    ),
  };
}

/** Distance from the centreline to a wing engine. */
export const wingEngineOffset = (body: Body | undefined, diameter: number) =>
  estimate(
    body && body.width / 2 + diameter / 2 + Math.max(M_PER_FT, diameter / 4),
    "Keeps the propeller half its radius clear of the fuselage, and never less than 1 ft.",
    RAYMER + "p. 246."
  );

/** Engine position for a nose engine or a pair on the wing. */
export function enginePosition(
  engines: number,
  length: number,
  diameter: number,
  offset: number,
  { body, wing }: SceneData
): Estimates<"x" | "y" | "z"> {
  if (engines === 1)
    return body
      ? {
          x: estimate(0, "Propeller at the nose."),
          y: estimate(frame(body, 0).y, "Tip of the nose."),
        }
      : {};
  if (!wing) return {};
  const chord = wing.root * (1 + (offset / wing.reach) * (wing.taper - 1));
  const leading =
    wing.x + wing.root / 4 + offset * tan(wing.sweep) - chord / 4;
  return {
    x: estimate(
      leading - firewall(0, length),
      "Firewall at the wing leading edge, with the mount adding half the engine length.",
      RAYMER + "p. 322."
    ),
    y: estimate(
      wing.y + offset * tan(wing.dihedral),
      "Height of the wing at the engine."
    ),
    z: wingEngineOffset(body, diameter),
  };
}

type TankKey = "x" | "y" | "z" | "step" | "length" | "height" | "width";

/**
 * Equal boxes between the spars, just long enough along the span to hold the
 * fuel. Needs at least one tank on each side.
 */
export function tankEstimates(
  count: number,
  fuelM3: number | null,
  { body, wing }: SceneData
): Estimates<TankKey> {
  const pairs = Math.floor(count / 2);
  if (!pairs || !fuelM3 || !body || !wing) return {};
  const start = body.width / 2;
  const [front, rear] = [0.25, 0.65];
  const half = (rear - front) / 2;
  const share = 0.95;
  const boxes = (end: number) => {
    const chord = wing.root * (1 + (end / wing.reach) * (wing.taper - 1));
    const angles = [start, end].map((z) =>
      Math.sin(rad(wing.incidence + (wing.twist * z) / wing.reach))
    );
    const lean = Math.max(...angles.map(Math.abs));
    const skew = Math.abs(angles[0] - angles[1]) / 2;
    const depth =
      Math.min(thickness(front, wing.ratio), thickness(rear, wing.ratio)) -
      half * (lean + skew);
    const step = (end - start) / pairs;
    return {
      length: 2 * half * chord,
      height: 2 * depth * chord * share,
      width: step * share,
      step,
      z: start + step / 2,
      x: wing.x + wing.root / 4 + half * chord,
      y: wing.y - (half * chord * (angles[0] + angles[1])) / 2,
    };
  };
  // Raymer p. 326 allows 3–5% more volume for warm fuel.
  const target = fuelM3 * 1.04;
  const volume = (b: ReturnType<typeof boxes>) =>
    count * b.length * b.height * b.width;
  let best: ReturnType<typeof boxes> | undefined;
  for (let i = 1; i <= 200; i++) {
    const next = boxes(start + ((wing.reach - start) * i) / 200);
    if (next.height <= 0) continue;
    if (!best || volume(next) > volume(best)) best = next;
    if (volume(best) >= target) break;
  }
  if (!best || best.width <= 0) return {};
  const cite = RAYMER + "p. 229 for the spars and p. 326 for the volume.";
  const between = "Between the spars, from 25% to 65% of the chord.";
  const holds =
    "Just enough span for the mission fuel and 4% for expansion, starting at the side of the fuselage.";
  return {
    x: estimate(best.x, between, cite),
    y: estimate(best.y, "On the wing chord line."),
    z: estimate(best.z, holds, cite),
    step: estimate(best.step, holds, cite),
    length: estimate(best.length, between, cite),
    height: estimate(best.height, "Fits inside the wing section at both spars."),
    width: estimate(best.width, holds, cite),
  };
}

// Table 11.1, inches from the load on one main wheel in lb.
const TYRES = {
  general: { diameter: [1.51, 0.349], width: [0.715, 0.312] },
  twin: { diameter: [2.69, 0.251], width: [1.17, 0.216] },
  transport: { diameter: [1.63, 0.315], width: [0.1043, 0.48] },
  fighter: { diameter: [1.59, 0.302], width: [0.098, 0.467] },
} as const;

function tyreClass(type: string): keyof typeof TYRES {
  if (type === "GA_Twin" || type === "Twin_Turboprop") return "twin";
  if (type === "Jet_Fighter" || type === "Jet_Trainer") return "fighter";
  return isJet(type) ? "transport" : "general";
}

/** Main tyre size in inches, with 90% of the weight on two main wheels. */
export function tyreEstimates(
  type: string,
  mtowLb: number | null
): Estimates<"diameter" | "width"> {
  if (!mtowLb) return {};
  const row = TYRES[tyreClass(type)];
  const load = (0.9 * mtowLb) / 2;
  const size = ([a, b]: readonly [number, number]) =>
    estimate(
      a * load ** b,
      "Typical for the load on one main wheel.",
      RAYMER + "Table 11.1, p. 344."
    );
  return { diameter: size(row.diameter), width: size(row.width) };
}

/**
 * Tricycle gear placed around a CG at the wing quarter chord on the fuselage
 * centreline.
 */
export function gearEstimates(
  scene: SceneData,
  tyre: { diameter: number; width: number }
): Estimates<"nose" | "main" | "track" | "axle"> {
  const { body, wing, prop, engines } = scene;
  if (!body || !wing || !Number.isFinite(tyre.diameter + tyre.width)) return {};
  const cg = quarterChord(wing);
  const tipback = tan(15);
  let ground = -body.depth / 2 - tyre.diameter;
  if (prop)
    for (const { at } of engines ?? [])
      ground = Math.min(ground, at[1] - prop.diameter / 2 - 7 * inch);
  const pivot = cg - ground * tipback;
  for (let i = 0; i <= 40; i++) {
    const { x, y, ry } = frame(body, i / 40);
    if (x > pivot) ground = Math.min(ground, y - ry - (x - pivot) * tan(12.5));
  }
  const offset = -ground * tipback;
  const main = cg + offset;
  const engine = engines?.length === 1 ? engines[0] : undefined;
  const ahead = engine
    ? firewall(engine.at[0], engine.size[0])
    : tyre.diameter;
  const nose = Math.min(
    main - offset / 0.2,
    Math.max(ahead, main - offset / 0.115)
  );
  const lever = -ground / tan(63) / (cg - nose);
  const turnover =
    lever < 1 ? 2 * (main - nose) * Math.tan(Math.asin(lever)) : NaN;
  return {
    nose: estimate(
      nose,
      "Carries about 11.5% of the weight. Moves aft to stay behind a nose engine, up to 20%.",
      RAYMER + "p. 343."
    ),
    main: estimate(
      main,
      "15° behind the centre of gravity, taken at the wing quarter chord on the centreline.",
      RAYMER + "Fig. 11.5, pp. 342–343."
    ),
    track: estimate(
      Math.max(turnover, body.width + tyre.width),
      "Narrowest track with an overturn angle of 63° or less and the wheels outside the fuselage.",
      RAYMER + "p. 343."
    ),
    axle: estimate(
      ground + tyre.diameter / 2,
      "Lowest of 7 in under the propeller, a 12.5° nose-up attitude without a tail strike, and a tyre diameter under the fuselage.",
      RAYMER + "pp. 341–343."
    ),
  };
}

/** Strut lengths in inches, from the axle up to the structure above it. */
export function legEstimates(
  { body, wing }: SceneData,
  gear: { axle: number; nose: number; track: number }
): Estimates<"main" | "nose"> {
  if (!body || !wing) return {};
  const under = frame(body, Math.min(1, Math.max(0, gear.nose / body.length)));
  const root = wing.y + (gear.track / 2) * tan(wing.dihedral);
  const length = (top: number, basis: string) =>
    top > gear.axle
      ? estimate((top - gear.axle) / inch, basis)
      : undefined;
  return {
    main:
      wing.y <= 0
        ? length(root, "From the main axle up to the wing.")
        : length(-body.depth / 2, "From the main axle up to the fuselage."),
    nose: length(under.y - under.ry, "From the nose axle up to the fuselage."),
  };
}

