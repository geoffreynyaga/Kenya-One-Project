import { z } from "zod";
import {
  HP_TO_FT_LB_PER_S,
  KG_PER_LB,
  KNOT_TO_FPS,
  SEA_LEVEL_DENSITY_SLUG_FT3,
} from "./constants";

const positive = z.number().positive();
const fraction = positive.max(1);
export const electricMassSchema = z.object({
  emptyKg: positive,
  payloadKg: positive,
  batteryKg: positive,
  specificWhKg: positive,
  usableFraction: fraction,
  drivetrainEfficiency: fraction,
});
export const electricConstraintSchema = electricMassSchema.extend({
  stallKcas: positive,
  clMax: positive,
  continuousKw: positive,
});
export const electricCruiseSchema = electricConstraintSchema.extend({
  speedKtas: positive,
  shaftPowerFtLbS: positive,
});
export type ElectricRequest = z.input<typeof electricCruiseSchema>;

// Gudmundsson (2013), Ch. 20, Example 20-4. The battery stays aboard.
// Dry mass includes propulsion hardware but excludes the battery and payload.
export function electricWeight(request: z.input<typeof electricMassSchema>) {
  const x = electricMassSchema.parse(request);
  const mtowKg = x.emptyKg + x.payloadKg + x.batteryKg;
  const usableWh = x.batteryKg * x.specificWhKg * x.usableFraction;
  return {
    mtowKg,
    batteryFraction: x.batteryKg / mtowKg,
    usableWh,
    shaftWh: usableWh * x.drivetrainEfficiency,
  };
}

// Stall-limited wing sizing and continuous electrical power at the pack.
export function electricConstraints(
  request: z.input<typeof electricConstraintSchema>
) {
  const x = electricConstraintSchema.parse(request);
  const weight = electricWeight(x);
  const maxLoading =
    0.5 *
    SEA_LEVEL_DENSITY_SLUG_FT3 *
    (x.stallKcas * KNOT_TO_FPS) ** 2 *
    x.clMax;
  const shaftKw = x.continuousKw * x.drivetrainEfficiency;
  return {
    ...weight,
    minWingAreaFt2: weight.mtowKg / KG_PER_LB / maxLoading,
    shaftKw,
    powerLoadingKgKw: weight.mtowKg / shaftKw,
  };
}

export function electricRange(request: ElectricRequest) {
  const x = electricCruiseSchema.parse(request);
  const design = electricConstraints(x);
  // Example 20-4 uses 746 W per mechanical horsepower.
  const requiredW = (x.shaftPowerFtLbS / HP_TO_FT_LB_PER_S) * 746;
  if (requiredW > design.shaftKw * 1000) return null;
  const enduranceH = design.shaftWh / requiredW;
  return {
    ...design,
    enduranceH,
    rangeNm: x.speedKtas * enduranceH,
    packKw: requiredW / x.drivetrainEfficiency / 1000,
  };
}
