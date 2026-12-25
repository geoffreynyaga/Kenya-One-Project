import { z } from "zod";
import { GRAVITY_FPS2_PUBLISHED } from "../domain/constants";
import { solveLinearSystem } from "../utils/numeric";

const num = z.number(),
  pos = num.positive(),
  nonnegative = num.nonnegative(),
  share = num.min(0).max(1);
const section = z.object({ re: pos, upper: share, lower: share });
const panel = z.object({ root: section, tip: section, wetFt2: pos });

// Gudmundsson (2013), Ch. 15, pp. 681–685. Schlichting fictitious
// turbulent origin, with separate transition locations on each face.
export function mixedPanelDrag(
  referenceFt2: number,
  panels: z.input<typeof panel>[]
) {
  const area = pos.parse(referenceFt2);
  function friction({ re, upper, lower }: z.output<typeof section>) {
    const face = (x: number) => {
      if (x === 1) return 1.328 / Math.sqrt(re);
      const origin = (36.9 * x ** 0.625) / re ** 0.375;
      return (0.074 * (1 - x + origin) ** 0.8) / re ** 0.2;
    };
    return (face(upper) + face(lower)) / 2;
  }
  const rows = z
    .array(panel)
    .min(1)
    .parse(panels)
    .map((p) => {
      const cf = (friction(p.root) + friction(p.tip)) / 2;
      return { cf, cd: (cf * p.wetFt2) / area };
    });
  return { rows, cd: rows.reduce((s, r) => s + r.cd, 0) };
}

// Eq. 15-40, symmetric wing. Stations span root to tip.
const strip = z.object({
  yFt: nonnegative,
  chordFt: pos,
  alphaRad: num,
  cl: num,
  slopeRad: pos,
});
export function inducedDragIntegral(
  referenceFt2: number,
  stations: z.input<typeof strip>[]
) {
  const rows = z
    .array(strip)
    .min(2)
    .refine(
      (r) => r[0].yFt === 0 && r.every((s, i) => !i || s.yFt > r[i - 1].yFt)
    )
    .parse(stations);
  const integrand = (s: z.output<typeof strip>) =>
    (s.alphaRad - s.cl / s.slopeRad) * s.cl * s.chordFt;
  return (
    rows
      .slice(1)
      .reduce(
        (sum, r, i) =>
          sum + (r.yFt - rows[i].yFt) * (integrand(rows[i]) + integrand(r)),
        0
      ) / pos.parse(referenceFt2)
  );
}

// Ch. 15, pp. 750–751. Least squares followed by completing the square.
export function windTunnelPolar(
  ar: number,
  data: { cl: number; cd: number }[]
) {
  const rows = z
    .array(z.object({ cl: num, cd: nonnegative }))
    .min(3)
    .parse(data);
  if (new Set(rows.map((r) => r.cl)).size < 3)
    throw new RangeError("Three distinct lift coefficients are required.");
  const sum = (n: number, weighted = false) =>
    rows.reduce((s, r) => s + r.cl ** n * (weighted ? r.cd : 1), 0);
  const [c, b, a] = solveLinearSystem(
    [0, 1, 2].map((n) => [sum(n), sum(n + 1), sum(n + 2)]),
    [0, 1, 2].map((n) => sum(n, true))
  );
  if (!(a > 0) || !Number.isFinite(a)) return null;
  return {
    a,
    b,
    c,
    cdMin: c - (b * b) / (4 * a),
    clMinD: -b / (2 * a),
    oswald: 1 / (Math.PI * pos.parse(ar) * a),
  };
}

// Eq. 15-59. Additive increments must already use the wing reference area.
const component = z.union([
  z
    .object({
      name: z.string().min(1),
      cf: nonnegative,
      formFactor: pos,
      interference: pos,
      wetFt2: pos,
    })
    .strict(),
  z.object({ name: z.string().min(1), equivalentFt2: nonnegative }).strict(),
]);
export function parasiteBuildUp(
  referenceFt2: number,
  components: z.input<typeof component>[],
  increments: Record<string, number>,
  crudFactor: number
) {
  const area = pos.parse(referenceFt2);
  const rows = z
    .array(component)
    .min(1)
    .parse(components)
    .map((c) => ({
      name: c.name,
      cd:
        ("equivalentFt2" in c
          ? c.equivalentFt2
          : c.cf * c.formFactor * c.interference * c.wetFt2) / area,
    }));
  const skin = rows.reduce((s, r) => s + r.cd, 0);
  const additive = Object.values(
    z.record(z.string(), num).parse(increments)
  ).reduce((s, n) => s + n, 0);
  return {
    rows,
    skin,
    additive,
    cdMin: nonnegative.parse((skin + additive) * pos.parse(crudFactor)),
  };
}

const trim = z.object({
  weightLb: pos,
  wingFt2: pos,
  qPsf: pos,
  macFt: pos,
  cgMac: num,
  acMac: num,
  tailArmFt: pos,
  cm: num,
  thrustLb: nonnegative,
  thrustZFt: num,
  k: pos,
});
// Eq. 15-81. Tail arm is measured from the wing aerodynamic centre.
export function trimDrag(request: z.input<typeof trim>) {
  const x = trim.parse(request);
  const qs = x.qPsf * x.wingFt2;
  const offset = (x.cgMac - x.acMac) * x.macFt;
  const arm = pos.parse(x.tailArmFt - offset);
  const lift =
    (1 - offset / x.tailArmFt) *
    (x.weightLb - (qs * x.macFt * x.cm - x.thrustLb * x.thrustZFt) / arm);
  return (x.k * (lift ** 2 - x.weightLb ** 2)) / qs ** 2;
}
export function coolingDrag(
  flowLbS: number,
  flightFps: number,
  exitFps: number,
  qPsf: number,
  wingFt2: number
) {
  return (
    (nonnegative.parse(flowLbS) *
      (pos.parse(flightFps) - nonnegative.parse(exitFps))) /
    (GRAVITY_FPS2_PUBLISHED * pos.parse(qPsf) * pos.parse(wingFt2))
  );
}
// Eqs. 15-84–86. Use planform area of a single appendage.
export function appendageDrag(
  kind: "antenna" | "strut" | "step",
  cf: number,
  tc: number,
  planformFt2: number,
  wingFt2: number
) {
  const t = pos.parse(tc),
    friction = nonnegative.parse(cf);
  const local =
    kind === "antenna"
      ? friction * (1 + 2.7 * t + 100 * t ** 4)
      : 2 * friction * (1 + t) + t * t;
  return areaDrag(local, planformFt2, wingFt2);
}
// Fixed gear uses tyre diameter × width. Windscreen and blister coefficients
// refer to frontal or planform area per Tables 15-15 and Fig. 15-59.
export function areaDrag(localCd: number, localFt2: number, wingFt2: number) {
  return (
    (nonnegative.parse(localCd) * pos.parse(localFt2)) / pos.parse(wingFt2)
  );
}
export function extendedGearDrag(
  weightLb: number,
  wingFt2: number,
  flaps: boolean
) {
  return (
    ((flaps ? 0.001792 : 0.003294) * pos.parse(weightLb) ** 0.785) /
    pos.parse(wingFt2)
  );
}
export function parachuteCd(
  weightLb: number,
  rho: number,
  sinkFpm: number,
  diameterFt: number
) {
  return (
    (2 * pos.parse(weightLb)) /
    (pos.parse(rho) *
      (pos.parse(sinkFpm) / 60) ** 2 *
      Math.PI *
      (pos.parse(diameterFt) / 2) ** 2)
  );
}
