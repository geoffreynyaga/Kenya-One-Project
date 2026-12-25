import { z } from "zod";
import { solveLinearSystem } from "../utils/numeric";

const num = z.number(),
  positive = num.positive(),
  fraction = positive.max(1);
const rad = Math.PI / 180;

// Gudmundsson (2013), Ch. 9, Eqs. 9-26/28 and 9-88.
const cruiseSchema = z
  .object({
    cruiseCl: positive,
    cdMin: positive,
    tsfcPerS: positive,
    durationS: positive,
    entryLb: positive,
    exitLb: positive,
  })
  .refine((x) => x.exitLb < x.entryLb);
export function effectiveAspectRatio(request: z.input<typeof cruiseSchema>) {
  const x = cruiseSchema.parse(request);
  const induced =
    (x.cruiseCl * Math.log(x.entryLb / x.exitLb)) / (x.tsfcPerS * x.durationS) -
    x.cdMin;
  return induced > 0 ? x.cruiseCl ** 2 / (Math.PI * induced) : null;
}
export function wingletAspectRatio(ar: number, span: number, height: number) {
  return (
    positive.parse(ar) *
    (1 + (1.9 * num.nonnegative().parse(height)) / positive.parse(span))
  );
}

export function combinedTwistDeg(
  rootStallDeg: number,
  tipStallDeg: number,
  geometricDeg: number
) {
  return (
    num.parse(rootStallDeg) - num.parse(tipStallDeg) + num.parse(geometricDeg)
  );
}
const twistSchema = z.object({
  taper: num.nonnegative(),
  aspectRatio: positive,
  sweepQuarterDeg: num
    .gt(-90)
    .lt(90)
    .refine((v) => v !== 0),
  cl: num,
  staticMargin: num,
  rootCm: num,
  tipCm: num,
  rootZeroLiftDeg: num,
  tipZeroLiftDeg: num,
});
// Panknin, Eq. 9-40. Negative geometric twist is washout.
export function flyingWingTwist(request: z.input<typeof twistSchema>) {
  const x = twistSchema.parse(request),
    t = x.taper;
  const k = (3 + 2 * t + t * t) / (4 * (1 + t + t * t));
  return (
    (k * x.rootCm + (1 - k) * x.tipCm - x.cl * x.staticMargin) /
      (1.4e-5 * x.aspectRatio ** 1.43 * x.sweepQuarterDeg) -
    (x.rootZeroLiftDeg - x.tipZeroLiftDeg)
  );
}
export function rootIncidenceDeg(
  cl: number,
  slopeRad: number,
  zeroLiftDeg: number,
  fuselageDeg: number,
  twistDeg: number,
  taper: number
) {
  const t = num.nonnegative().parse(taper);
  return (
    num.parse(cl) / positive.parse(slopeRad) / rad +
    num.parse(zeroLiftDeg) -
    num.parse(fuselageDeg) -
    (num.parse(twistDeg) * (1 + 2 * t)) / (3 + 3 * t)
  );
}

const station = z.object({
  eta: num.min(0).max(1),
  chord: positive,
  twistDeg: num,
  zeroLiftDeg: num,
  slopeRad: positive,
});
const wingSchema = z.object({
  span: positive,
  area: positive,
  alphaDeg: num,
  terms: positive.int().max(50),
  stations: z
    .array(station)
    .min(2)
    .refine(
      (a) =>
        a[0].eta === 0 &&
        a.at(-1)?.eta === 1 &&
        a.every((s, i) => !i || s.eta > a[i - 1].eta)
    ),
});
// Prandtl's symmetric monoplane equation, pp. 383–387. Interpolate section
// data before solving for the odd Fourier harmonics, from tip to centre.
export function liftingLine(request: z.input<typeof wingSchema>) {
  const x = wingSchema.parse(request);
  const ar = x.span ** 2 / x.area;
  const stations = Array.from({ length: x.terms }, (_, i) => {
    const theta = ((i + 1) * Math.PI) / (2 * x.terms),
      eta = i === x.terms - 1 ? 0 : Math.cos(theta);
    const j = x.stations.findIndex((s, k) => k > 0 && s.eta >= eta);
    const a = x.stations[j - 1],
      b = x.stations[j],
      f = (eta - a.eta) / (b.eta - a.eta);
    const value = (key: keyof typeof a) => a[key] + f * (b[key] - a[key]);
    const chord = value("chord");
    return {
      theta,
      eta,
      chord,
      mu: (chord * value("slopeRad")) / (4 * x.span),
      alpha: (x.alphaDeg + value("twistDeg") - value("zeroLiftDeg")) * rad,
    };
  });
  const orders = stations.map((_, i) => 2 * i + 1);
  const coefficients = solveLinearSystem(
    stations.map((s) =>
      orders.map((n) => Math.sin(n * s.theta) * (Math.sin(s.theta) + n * s.mu))
    ),
    stations.map((s) => s.mu * s.alpha * Math.sin(s.theta))
  );
  if (!coefficients.every(Number.isFinite))
    throw new Error("Singular lifting-line system.");
  return {
    cl: Math.PI * ar * coefficients[0],
    cdi:
      Math.PI *
      ar *
      coefficients.reduce((sum, a, i) => sum + orders[i] * a * a, 0),
    distribution: stations.map((s) => ({
      eta: s.eta,
      cl:
        ((4 * x.span) / s.chord) *
        coefficients.reduce(
          (sum, a, i) => sum + a * Math.sin(orders[i] * s.theta),
          0
        ),
    })),
  };
}

// DATCOM Method 1, Fig. 9-61. Find the first section that reaches its
// measured stall limit. Interpolate along the angle sweep without extrapolation.
const sweep = z
  .array(z.object({ alphaDeg: num, cl: num, localCl: z.array(num).min(1) }))
  .min(2)
  .refine((a) => a.every((r, i) => !i || r.alphaDeg > a[i - 1].alphaDeg));
export function firstSectionStall(
  limits: number[],
  input: z.input<typeof sweep>
) {
  const rows = sweep.parse(input);
  z.array(positive).min(1).parse(limits);
  if (rows.some((r) => r.localCl.length !== limits.length))
    throw new RangeError("Section count mismatch.");
  if (rows[0].localCl.some((cl, j) => cl > limits[j])) return null;
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i];
    let f = Infinity;
    a.localCl.forEach((cl, j) => {
      if (cl === limits[j]) f = 0;
      else if (b.localCl[j] >= limits[j])
        f = Math.min(f, (limits[j] - cl) / (b.localCl[j] - cl));
    });
    if (f <= 1)
      return {
        clMax: a.cl + f * (b.cl - a.cl),
        stallDeg: a.alphaDeg + f * (b.alphaDeg - a.alphaDeg),
      };
  }
  return null;
}

// USAF DATCOM §4.1.3.4-A, Methods 2 and 3. Empirical chart readings are
// explicit inputs, never estimated from an unrelated section.
// Fig. 4.1.3.4-9. C1 and C2 are readings from the taper correction curves.
// These coordinates select the lift and angle curves for low aspect ratios.
const chartSchema = z.object({
  aspectRatio: positive,
  mach: num.min(0).lt(1),
  sweepLeadingDeg: num.min(0).lt(90),
  taper: num.nonnegative(),
  c1: num.gt(-1),
  c2: num.gt(-1),
});
export function datcomChartCoordinates(request: z.input<typeof chartSchema>) {
  const {
    aspectRatio: ar,
    mach,
    sweepLeadingDeg,
    taper,
    c1,
    c2,
  } = chartSchema.parse(request);
  const angle = sweepLeadingDeg * rad;
  const projected = ar * Math.cos(angle);
  return {
    method: projected * (1 + c1) < 4 ? "low" : "high",
    baseLift: (projected * (1 + c1)) / Math.sqrt(1 - mach ** 2),
    liftIncrement: ar * (1 + c2) * Math.tan(angle),
    stallAngle: projected * (1 + (2 * taper) ** 2),
  };
}

const datcomSchema = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("high"),
    sectionClMax: positive,
    wingSectionRatio: positive,
    machIncrement: num,
    slopePerDeg: positive,
    zeroLiftDeg: num,
    vortexDeg: num,
  }),
  z.object({
    method: z.literal("low"),
    baseClMax: positive,
    deltaCl: num,
    baseStallDeg: num,
    deltaStallDeg: num,
  }),
]);
export function datcomStall(request: z.input<typeof datcomSchema>) {
  const x = datcomSchema.parse(request);
  if (x.method === "low")
    return {
      clMax: positive.parse(x.baseClMax + x.deltaCl),
      stallDeg: x.baseStallDeg + x.deltaStallDeg,
    };
  const clMax = positive.parse(
    x.sectionClMax * x.wingSectionRatio + x.machIncrement
  );
  return {
    clMax,
    stallDeg: clMax / x.slopePerDeg + x.zeroLiftDeg + x.vortexDeg,
  };
}

const device = z.object({
  baselineClMax: positive,
  increment: positive,
  testDeflectionDeg: positive,
  testChordRatio: fraction,
  deflectionDeg: num.nonnegative(),
  chordRatio: fraction,
  reCorrection: positive,
  affectedAreaFraction: fraction,
  sweepDeg: num.gt(-90).lt(90),
});
// Ch. 10, pp. 420–421 and 435–436. Use matched wind-tunnel increments.
export function highLift(request: z.input<typeof device>) {
  const x = device.parse(request);
  const deltaSectionCl =
    (((x.increment * x.reCorrection * x.deflectionDeg) / x.testDeflectionDeg) *
      x.chordRatio) /
    x.testChordRatio;
  return {
    deltaSectionCl,
    sectionClMax: x.baselineClMax + deltaSectionCl,
    deltaWingCl:
      0.9 *
      deltaSectionCl *
      x.affectedAreaFraction *
      Math.cos(x.sweepDeg * rad),
  };
}

// Table 15-14, 60% span, 25% chord. Linear interpolation only within
// the two measured deflections. Other geometries require Eq. 15-102.
export function flapDrag(
  type: "plain" | "split" | "slotted" | "fowler",
  deflectionDeg: number
) {
  const f = (num.min(30).max(50).parse(deflectionDeg) - 30) / 20;
  const [low, high] = {
    plain: [0.05, 0.1],
    split: [0.05, 0.1],
    slotted: [0.02, 0.05],
    fowler: [0.032, 0.083],
  }[type];
  return low + f * (high - low);
}

// Gudmundsson (2013), Eq. 10-2, p. 439. Each segment uses the section lift
// at the first stall angle, including any device increment at that angle.
const segment = z.object({
  width: positive,
  innerChord: positive,
  outerChord: positive,
  cl: num,
  hingeDeg: num.gt(-90).lt(90),
});
export function partitionedClMax(
  referenceArea: number,
  halfWing: z.input<typeof segment>[]
) {
  const area = positive.parse(referenceArea);
  const sum = z
    .array(segment)
    .min(1)
    .parse(halfWing)
    .reduce(
      (s, p) =>
        s +
        ((p.width * (p.innerChord + p.outerChord)) / 2) *
          p.cl *
          Math.cos(rad * p.hingeDeg),
      0
    );
  return (0.9 * 2 * sum) / area;
}
