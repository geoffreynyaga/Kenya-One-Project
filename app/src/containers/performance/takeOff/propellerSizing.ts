import { z } from "zod";
import {
  KNOT_TO_FPS,
  M_PER_FT,
  SPEED_OF_SOUND_MPS,
} from "../../../domain/constants";

const POWER_DIAMETER_FACTOR_IN = {
  twoBlade: 20.4,
  threeBlade: 19.2,
  threeBladeMetal: 18,
  fourPlusBlade: 18,
} as const;

const SEA_LEVEL_SPEED_OF_SOUND_FPS = SPEED_OF_SOUND_MPS / M_PER_FT;

const powerDiameterFt = (factor: number, ratedPowerBhp: number) =>
  (factor * ratedPowerBhp ** 0.25) / 12;

const rotationalTipMach = (diameterFt: number, ratedRpm: number) =>
  (Math.PI * ratedRpm * diameterFt) / (60 * SEA_LEVEL_SPEED_OF_SOUND_FPS);

const diameterAtTipMachFt = (
  mach: number,
  ratedRpm: number,
  forwardFps: number
) =>
  (Math.sqrt(
    Math.max(0, (mach * SEA_LEVEL_SPEED_OF_SOUND_FPS) ** 2 - forwardFps ** 2)
  ) *
    60) /
  (Math.PI * ratedRpm);

/**
 * Initial diameter estimate from Gudmundsson §14.3.2, Equation 14-22 and
 * Table 14-2, followed by the rated-RPM helical tip-speed check. Catalogue
 * selection still has to consider clearance. Omitting speed gives a static check.
 */
export function estimatePropellerDiameter({
  ratedPowerBhp,
  ratedRpm,
  material,
  forwardSpeedKtas = 0,
}: {
  material?: "metal" | "generic";
  forwardSpeedKtas?: number;
  ratedPowerBhp: number;
  ratedRpm: number;
}) {
  z.number().positive().parse(ratedPowerBhp);
  z.number().positive().parse(ratedRpm);
  const forwardFps =
    z.number().nonnegative().parse(forwardSpeedKtas) * KNOT_TO_FPS;
  const twoBladeFt = powerDiameterFt(
    POWER_DIAMETER_FACTOR_IN.twoBlade,
    ratedPowerBhp
  );
  const threeBladeFt = powerDiameterFt(
    material === "metal"
      ? POWER_DIAMETER_FACTOR_IN.threeBladeMetal
      : POWER_DIAMETER_FACTOR_IN.threeBlade,
    ratedPowerBhp
  );
  const fourPlusBladeFt = powerDiameterFt(
    POWER_DIAMETER_FACTOR_IN.fourPlusBlade,
    ratedPowerBhp
  );

  return {
    forwardSpeedKtas,
    threeBladeMetalFt: powerDiameterFt(
      POWER_DIAMETER_FACTOR_IN.threeBladeMetal,
      ratedPowerBhp
    ),
    twoBladeFt,
    threeBladeFt,
    fourPlusBladeFt,
    powerRangeFt: {
      minimum: fourPlusBladeFt,
      maximum: twoBladeFt,
    },
    threeBladeTipMach: Math.hypot(
      rotationalTipMach(threeBladeFt, ratedRpm),
      forwardFps / SEA_LEVEL_SPEED_OF_SOUND_FPS
    ),
    metalCompositeTipDiameterFt: {
      atMach075: diameterAtTipMachFt(0.75, ratedRpm, forwardFps),
      atMach080: diameterAtTipMachFt(0.8, ratedRpm, forwardFps),
    },
  };
}

export type PropellerDiameterEstimate = ReturnType<
  typeof estimatePropellerDiameter
>;
