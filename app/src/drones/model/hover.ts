import { GRAVITY_MPS2 } from "../../domain/constants";
import type { Part } from "./equipment";
import type { Surface } from "./designFields";
import type { Point } from "./mesh";
import { sectionAt } from "./vortexLattice";

/** Whether a part holds the aircraft up in a hover. */
export const liftsInHover = ({ kind, tilts }: Pick<Part, "kind" | "tilts">) =>
  kind === "lift" || Boolean(tilts);

const hoverRotorsOf = (parts: Part[]) =>
  parts.filter((part) => liftsInHover(part) && part.propDiameterMm);

export interface HoverRotor {
  id: string;
  /** What this rotor carries in a still hover, in kilograms of force. */
  thrustKg: number;
  /** Speed of the air through the disc, in metres a second. */
  discMps: number;
}

export type HoverReading =
  | { status: "open" }
  | { status: "ok"; rotors: HoverRotor[] }
  | {
      status: "infeasible";
      reason: "layout" | "outside" | "thrust";
      /** Balanced non-negative loads ignoring bench thrust, when CG is inside. */
      rotors: HoverRotor[] | null;
    };

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/** Solve a 3x3 linear system A x = b by partial-pivot Gaussian elimination. */
function solve3(a: number[][], b: number[]): number[] | null {
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let row = col + 1; row < 3; row++)
      if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row;
    if (Math.abs(m[pivot][col]) < 1e-15) return null;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    for (let row = col + 1; row < 3; row++) {
      const factor = m[row][col] / m[col][col];
      for (let k = col; k < 4; k++) m[row][k] -= factor * m[col][k];
    }
  }
  const x = [0, 0, 0];
  for (let row = 2; row >= 0; row--) {
    let sum = m[row][3];
    for (let col = row + 1; col < 3; col++) sum -= m[row][col] * x[col];
    x[row] = sum / m[row][row];
  }
  return x;
}

/**
 * Minimum-norm shares s_i in [0, upper_i] satisfying:
 *   sum(s_i) = 1,  sum(s_i * u_i) = uc,  sum(s_i * v_i) = vc.
 * Uses the smooth convex 3-variable dual when box bounds are active.
 */
function solveShares(
  u: number[],
  v: number[],
  uc: number,
  vc: number,
  upper: number[]
): number[] | null {
  const n = u.length;
  if (upper.reduce((sum, limit) => sum + limit, 0) < 1 - 1e-10) return null;
  let suu = 0;
  let svv = 0;
  let suv = 0;
  for (let i = 0; i < n; i++) {
    suu += u[i] * u[i];
    svv += v[i] * v[i];
    suv += u[i] * v[i];
  }
  const det = suu * svv - suv * suv;
  if (det <= 1e-12) return null;
  const au = (svv * uc - suv * vc) / det;
  const av = (suu * vc - suv * uc) / det;
  const free = u.map((_, i) => 1 / n + au * u[i] + av * v[i]);
  if (free.every((s, i) => s >= -1e-11 && s <= upper[i] + 1e-11))
    return free.map((s, i) => clamp(s, 0, upper[i]));

  const psi = (z: number, limit: number) => {
    if (z <= 0) return 0;
    if (z < limit) return 0.5 * z * z;
    return limit * z - 0.5 * limit * limit;
  };
  const evalDual = (lam: [number, number, number]) => {
    let value = -(lam[0] + lam[1] * uc + lam[2] * vc);
    const shares = new Array<number>(n);
    const active = new Array<boolean>(n);
    let g0 = -1;
    let g1 = -uc;
    let g2 = -vc;
    for (let i = 0; i < n; i++) {
      const z = lam[0] + lam[1] * u[i] + lam[2] * v[i];
      const s = clamp(z, 0, upper[i]);
      shares[i] = s;
      active[i] = z > 0 && z < upper[i];
      value += psi(z, upper[i]);
      g0 += s;
      g1 += s * u[i];
      g2 += s * v[i];
    }
    return { value, shares, active, grad: [g0, g1, g2] as [number, number, number] };
  };

  let lam: [number, number, number] = [1 / n, au, av];
  let cur = evalDual(lam);
  for (let iter = 0; iter < 120; iter++) {
    const residual = Math.max(...cur.grad.map(Math.abs));
    if (residual <= 1e-10) return cur.shares;
    const h = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    for (let i = 0; i < n; i++) {
      if (!cur.active[i]) continue;
      const a = [1, u[i], v[i]];
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) h[r][c] += a[r] * a[c];
    }
    const damp = 1e-11 + 1e-6 * residual;
    let step = solve3(
      h.map((row, r) => row.map((val, c) => val + (r === c ? damp : 0))),
      cur.grad.map((g) => -g)
    );
    let slope = step ? step.reduce((sum, d, i) => sum + d * cur.grad[i], 0) : 0;
    if (!step || slope >= 0) {
      step = cur.grad.map((g) => -g);
      slope = -cur.grad.reduce((sum, g) => sum + g * g, 0);
    }
    let alpha = 1;
    let moved = false;
    for (let ls = 0; ls < 40; ls++) {
      const cand: [number, number, number] = [
        lam[0] + alpha * step[0],
        lam[1] + alpha * step[1],
        lam[2] + alpha * step[2],
      ];
      const next = evalDual(cand);
      if (next.value <= cur.value + 1e-4 * alpha * slope) {
        lam = cand;
        cur = next;
        moved = true;
        break;
      }
      alpha *= 0.5;
    }
    if (!moved || Math.hypot(...lam) > 1e7) break;
  }
  return Math.max(...cur.grad.map(Math.abs)) <= 1e-6 ? cur.shares : null;
}

/**
 * Full hover balance check: solves total thrust and both pitch and roll
 * moments together, requiring non-negative thrust on every rotor and keeping
 * each one within its bench thrust where that is known.
 */
export function hoverBalance(
  parts: Part[],
  cg: Point,
  massKg: number,
  density: number
): HoverReading {
  const rotors = hoverRotorsOf(parts);
  if (rotors.length < 3 || massKg <= 0 || density <= 0)
    return { status: "open" };
  const meanX =
    rotors.reduce((sum, { point }) => sum + point[0], 0) / rotors.length;
  const meanY =
    rotors.reduce((sum, { point }) => sum + point[1], 0) / rotors.length;
  const rawU = rotors.map(({ point }) => point[0] - meanX);
  const rawV = rotors.map(({ point }) => point[1] - meanY);
  const scale = Math.max(...rawU.map((x, i) => Math.hypot(x, rawV[i])));
  if (scale <= 1e-12)
    return { status: "infeasible", reason: "layout", rotors: null };
  const u = rawU.map((x) => x / scale);
  const v = rawV.map((y) => y / scale);
  const uc = (cg[0] - meanX) / scale;
  const vc = (cg[1] - meanY) / scale;

  let suu = 0;
  let svv = 0;
  let suv = 0;
  for (let i = 0; i < u.length; i++) {
    suu += u[i] * u[i];
    svv += v[i] * v[i];
    suv += u[i] * v[i];
  }
  if (suu * svv - suv * suv <= 1e-12)
    return { status: "infeasible", reason: "layout", rotors: null };

  const toRotors = (shares: number[]): HoverRotor[] =>
    rotors.map(({ id, propDiameterMm }, i) => {
      const thrustKg = shares[i] * massKg;
      const area = Math.PI * (propDiameterMm! / 2000) ** 2;
      return {
        id,
        thrustKg,
        discMps: Math.sqrt((thrustKg * GRAVITY_MPS2) / (2 * density * area)),
      };
    });

  const unlimited = rotors.map(() => Number.POSITIVE_INFINITY);
  const limits = rotors.map(({ benchKg }, i) =>
    benchKg ? benchKg / massKg : unlimited[i]
  );
  const bounded = solveShares(u, v, uc, vc, limits);
  if (bounded) return { status: "ok", rotors: toRotors(bounded) };
  if (limits.some(Number.isFinite)) {
    const nonnegative = solveShares(u, v, uc, vc, unlimited);
    if (nonnegative)
      return {
        status: "infeasible",
        reason: "thrust",
        rotors: toRotors(nonnegative),
      };
  }
  return { status: "infeasible", reason: "outside", rotors: null };
}

/**
 * Thrust each lift rotor gives in a level hover without wind. The weight hangs
 * from the centre of gravity, so a rotor closer to it carries more. Of the
 * splits that balance without negative thrust, this is the one with the least
 * spread. Returns null when hover equilibrium is infeasible.
 */
export function hoverRotors(
  parts: Part[],
  cg: Point,
  massKg: number,
  density: number
): HoverRotor[] | null {
  const reading = hoverBalance(parts, cg, massKg, density);
  return reading.status === "ok" ? reading.rotors : null;
}

export interface RotorArm {
  id: string;
  /** Rotor axis to the nearest edge of the wing, along the boom. */
  armM: number;
  /** Shortest plan-view distance from blade tip to the wing outline. Negative when overlapping. */
  wingGapM: number;
  /** Blade tip to blade tip of the nearest other lift rotor. */
  rotorGapM: number;
}

/** Closed plan-view outline of both halves of a lifting surface, as [x, y]. */
function wingOutline({ stations }: Surface): [number, number][] {
  const rightLeading: [number, number][] = stations.map(({ x, y }) => [x, y]);
  const rightTrailing: [number, number][] = [...stations]
    .reverse()
    .map(({ x, y, chord }) => [x + chord, y]);
  const outer = stations.slice(1);
  const leftTrailing: [number, number][] = outer.map(({ x, y, chord }) => [
    x + chord,
    -y,
  ]);
  const leftLeading: [number, number][] = [...outer]
    .reverse()
    .map(({ x, y }) => [x, -y]);
  return [...rightLeading, ...rightTrailing, ...leftTrailing, ...leftLeading];
}

/** Distance from point `p` to the line segment from `a` to `b`. */
function pointSegmentDist(
  [px, py]: [number, number],
  [ax, ay]: [number, number],
  [bx, by]: [number, number]
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Signed distance in plan view from `[x, y]` to the wing (negative inside). */
function signedWingDist(
  wing: Surface,
  outline: [number, number][],
  x: number,
  y: number
): number {
  let nearest = Number.POSITIVE_INFINITY;
  for (let i = 0; i < outline.length; i++) {
    const dist = pointSegmentDist(
      [x, y],
      outline[i],
      outline[(i + 1) % outline.length]
    );
    if (dist < nearest) nearest = dist;
  }
  const tipY = wing.stations[wing.stations.length - 1].y;
  if (Math.abs(y) <= tipY) {
    const { x: front, chord } = sectionAt(wing, Math.abs(y));
    if (x >= front && x <= front + chord) return -nearest;
  }
  return nearest;
}

/** Distances that set the boom length and plan-view clearances, seen from above. */
export function rotorArms(parts: Part[], wing: Surface): RotorArm[] {
  const rotors = hoverRotorsOf(parts);
  const outline = wingOutline(wing);
  return rotors.map(({ id, point: [x, y], propDiameterMm }) => {
    const { x: front, chord } = sectionAt(wing, Math.abs(y));
    const armM = Math.max(front - x, x - front - chord, 0);
    const radius = propDiameterMm! / 2000;
    const wingGapM = signedWingDist(wing, outline, x, y) - radius;
    const gaps = rotors
      .filter((other) => other.id !== id)
      .map(
        ({ point, propDiameterMm: across }) =>
          Math.hypot(point[0] - x, point[1] - y) - radius - across! / 2000
      );
    return { id, armM, wingGapM, rotorGapM: Math.min(...gaps) };
  });
}

/**
 * Speed of the air below a hovering rotor over its speed through the disc, at
 * `down` radii below. It doubles far below, as momentum theory requires, and
 * between follows the flow on the axis of a cylinder of vortices.
 */
export const washSpeed = (down: number) => 1 + down / Math.hypot(down, 1);

/** Radius of that column of air over the rotor radius, as it speeds up. */
export const washRadius = (down: number) => 1 / Math.sqrt(washSpeed(down));
