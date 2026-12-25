import { z } from "zod";
import { solveLinearSystem } from "../utils/numeric";

const number = z.number(),
  positive = number.positive();
const curve = z.array(number).min(1);
// Gudmundsson (2013), Ch. 11, pp. 464–465. Ascending powers of alpha in degrees.
export function pitchingMoment(
  alphaDeg: number,
  cgMac: number,
  lift: number[],
  quarterChordMoment: number[]
) {
  const a = number.parse(alphaDeg);
  const at = (coefficients: number[]) =>
    curve.parse(coefficients).reduceRight((y, c) => y * a + c, 0);
  return at(quarterChordMoment) + (number.parse(cgMac) - 0.25) * at(lift);
}
const trimSchema = z.object({
  weightLb: positive,
  areaFt2: positive,
  chordFt: positive,
  qPsf: positive,
  thrustZFt: number,
  normalThrustLb: number,
  thrustXFt: number,
  thrustAngleRad: number,
  drag: z.tuple([number.nonnegative(), number, number]),
  lift: z.tuple([number, number, number]),
  moment: z.tuple([number, number, number]),
});
// Eq. 11-25. Triples give intercept and derivatives per radian of alpha and elevator.
export function longitudinalTrim(request: z.input<typeof trimSchema>) {
  const x = trimSchema.parse(request),
    qs = x.qPsf * x.areaFt2,
    qsc = qs * x.chordFt;
  const [alphaRad, elevatorRad, thrustLb] = solveLinearSystem(
    [
      [x.drag[1], x.drag[2], -Math.cos(x.thrustAngleRad) / qs],
      [x.lift[1], x.lift[2], Math.sin(x.thrustAngleRad) / qs],
      [x.moment[1], x.moment[2], x.thrustZFt / qsc],
    ],
    [
      -x.drag[0],
      x.weightLb / qs - x.lift[0],
      -x.moment[0] - (x.normalThrustLb * x.thrustXFt) / qsc,
    ]
  );
  if (![alphaRad, elevatorRad, thrustLb].every(Number.isFinite) || thrustLb < 0)
    return null;
  return { alphaRad, elevatorRad, thrustLb, staticallyStable: x.moment[1] < 0 };
}

const stabilitySchema = z.object({
  acMac: number,
  wingSlope: positive,
  tailSlope: positive,
  aspectRatio: positive,
  tailEfficiency: positive,
  volume: positive,
  fuselageCmAlpha: number,
});
// Eq. 11-26, p. 475.
export function neutralPointMac(request: z.input<typeof stabilitySchema>) {
  const x = stabilitySchema.parse(request);
  const downwash = (2 * x.wingSlope) / (Math.PI * x.aspectRatio);
  return (
    x.acMac +
    (x.tailEfficiency * x.volume * x.tailSlope * (1 - downwash) -
      x.fuselageCmAlpha) /
      x.wingSlope
  );
}
// Empirical initial wing-tail sizing, Eq. 11-35, p. 502.
export function targetTailVolume(neutralPoint: number) {
  const volume = 3.193 - 3.426 * Math.sqrt(1.084 - number.parse(neutralPoint));
  return volume > 0 ? volume : null;
}
