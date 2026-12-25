import { z } from "zod";

// Gudmundsson (2013), Ch. 13, pp. 570–579. All distances are positive
// magnitudes from CG. Braking transfers weight toward the forward axle.
const length = z.number().positive();
const angle = z.number().nonnegative().lt(90);
export const gearSchema = z.object({
  layout: z.enum(["tricycle", "taildragger"]),
  weightLb: length,
  mainOffsetFt: length,
  auxiliaryOffsetFt: length,
  cgHeightFt: length,
  trackFt: length,
  brakingG: z.number().nonnegative(),
  requiredPitchDeg: angle,
  maxTurnoverDeg: angle,
});
export function landingGear(request: z.input<typeof gearSchema>) {
  const x = gearSchema.parse(request);
  const wheelbaseFt = x.mainOffsetFt + x.auxiliaryOffsetFt;
  const auxiliaryFraction = x.mainOffsetFt / wheelbaseFt;
  const loads = (fraction: number) => ({
    auxiliaryLb: x.weightLb * fraction,
    mainLb: x.weightLb * (1 - fraction),
    mainPerWheelLb: (x.weightLb * (1 - fraction)) / 2,
    inContact: fraction > 0 && fraction < 1,
  });
  const sign = x.layout === "tricycle" ? 1 : -1;
  const halfTrack = x.trackFt / 2;
  // Shortest ground distance to the support line from one main to the third wheel.
  const lever =
    (x.auxiliaryOffsetFt * halfTrack) / Math.hypot(wheelbaseFt, halfTrack);
  const turnoverDeg = (Math.atan2(x.cgHeightFt, lever) * 180) / Math.PI;
  const tipBackDeg = (Math.atan2(x.mainOffsetFt, x.cgHeightFt) * 180) / Math.PI;
  return {
    wheelbaseFt,
    auxiliaryFraction,
    static: loads(auxiliaryFraction),
    braking: loads(
      auxiliaryFraction + (sign * x.brakingG * x.cgHeightFt) / wheelbaseFt
    ),
    tipBackDeg,
    turnoverDeg,
    pitchClearance: tipBackDeg > x.requiredPitchDeg,
    turnoverOk: turnoverDeg <= x.maxTurnoverDeg,
  };
}
