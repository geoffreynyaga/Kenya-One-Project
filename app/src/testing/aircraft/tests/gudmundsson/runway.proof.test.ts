import {
  landing,
  landingStallSpeedKcas,
} from "../../../../containers/performance/landing/landingCompute";
import {
  takeoff,
  transitionSegments,
} from "../../../../containers/performance/takeOff/takeoffCompute";
import {
  FT2_PER_M2_CRUISE_CL,
  KNOT_TO_FPS as fps,
  SEA_LEVEL_DENSITY_SLUG_FT3 as sea,
} from "../../../../domain/constants";
import { raymerOswaldEfficiency } from "../../../../domain/missionUtils";
import { thrustFromPower } from "../../../../domain/propeller";

const sr22Takeoff = {
  maxRatedPowerBhp: 310,
  propellerDiameterFt: 76 / 12,
  hubDiameterRatio: 18 / 76,
  cruiseSpeedKcas: 170,
  maxSpeedKcas: 186,
  propEfficiencyCruise: 0.85,
  propEfficiencyMax: 0.85,
  propEfficiencyTakeoff: 0.5,
  propEfficiencyRapid: 0.5,
  obstacleHeightFt: 50,
  engineCount: 1,
  oswaldEfficiency: raymerOswaldEfficiency(10),
  cdMin: 0.035,
  aspectRatio: 10,
  mtowLb: 3400,
  wingAreaM2: 144.9 / FT2_PER_M2_CRUISE_CL,
  clMax: 1.69,
  stallSpeedKcas: 64,
  groundFrictionCoefficient: 0.04,
  rollingCl: 0.59,
  cdTakeoff: 0.0414,
  seaLevelDensity: sea,
};

describe("Takeoff and landing proofs (Gudmundsson, Chapters 17 and 22)", () => {
  it("Example 17-3 evaluates propeller thrust at 100 and 120 ft/s (p. 804)", () => {
    expect(thrustFromPower(310, 0.65, 100 / fps)).toBeCloseTo(1108, 0);
    expect(thrustFromPower(310, 0.65, 120 / fps)).toBeCloseTo(924, 0);
  });

  it("Example 17-6 evaluates the SR22 mean-square ground run via takeoff() (p. 806)", () => {
    const res = takeoff(sr22Takeoff);
    expect(res.liftOffSpeedFps).toBeCloseTo(118.9, 1);
    expect(res.liftOffSpeedKtas).toBeCloseTo(70.4, 1);
    expect(Math.abs(res.meanThrustLbf - 1015)).toBeLessThan(1);
    expect(res.meanDragLbf).toBeCloseTo(50, 0);
    expect(Math.abs(res.meanLiftLbf - 719)).toBeLessThan(2);
    expect(Math.abs(res.groundRunClosedTimeS - 14.6)).toBeLessThan(0.1);
    expect(Math.abs(res.groundRunClosedFt - 871)).toBeLessThan(2);
  });

  it("Example 17-8 integrates the SR22 ground run via takeoff() (pp. 808–812)", () => {
    const res = takeoff(sr22Takeoff);
    const step = res.groundRun[9];
    expect(step.thrustLbf).toBeCloseTo(1171, 0);
    expect(Math.abs(step.distanceFt - 108.2)).toBeLessThan(0.2);
    expect(res.groundRunIntegratedFt).toBeCloseTo(840, 0);
    expect(res.groundRunIntegratedFt + res.rotationDistanceFt).toBeCloseTo(
      959,
      0
    );
  });

  it("Example 17-9 computes transition arc and climb over a 50 ft obstacle via takeoff() (p. 815)", () => {
    const res = takeoff(sr22Takeoff);
    expect(res.transitionLiftToDrag).toBeCloseTo(12.3, 1);
    expect(res.transitionRadiusFt).toBeCloseTo(2515, -1);
    expect(res.transitionThrustLbf).toBeCloseTo(908, 0);
    expect(res.climbAngleDeg).toBeCloseTo(10.7, 1);
    // The printed solution uses 108 ft/s, 908 lbf, L/D 12.3 and 10.7 degrees.
    // Check its rounded steps as well as the full precision projection.
    const printed = transitionSegments(
      Math.round(0.2156 * Math.round(res.stallSpeedFps) ** 2),
      Math.round(res.transitionThrustLbf) / sr22Takeoff.mtowLb -
        1 / Number(res.transitionLiftToDrag.toFixed(1)),
      (Number(res.climbAngleDeg.toFixed(1)) * Math.PI) / 180,
      sr22Takeoff.obstacleHeightFt
    );
    expect(printed.transitionDistanceFt).toBeCloseTo(467, 0);
    expect(printed.climbDistanceFt).toBeCloseTo(33, 0);
    expect(res.transitionDistanceFt).toBeCloseTo(468.09, 2);
    expect(res.climbDistanceFt).toBeCloseTo(32.11, 2);
  });

  it("Example 17-1 checks Learjet 45XR stall speed (p. 796)", () => {
    const stall = landingStallSpeedKcas(21500, 311.6, 1.6);
    expect(stall * fps).toBeCloseTo(190.4, 1);
  });

  it("Example 22-1 lands the SR22 over a 50 ft obstacle via landing() (pp. 941–942)", () => {
    const l = landing(
      {
        mtowLb: 3400,
        fuelFraction: 0.15,
        brakingFriction: 0.3,
        approachAngleDeg: 3,
        obstacleHeightFt: 50,
        idlePropEfficiency: 0.45,
        idlePowerBhp: 50,
        approachSpeedRatio: 1.3,
        stallSpeedLandingKcas: 59,
        landingLiftCoefficient: 1,
        landingDragCoefficient: 0.04,
        wingAreaFt2: 144.9,
        clMaxLanding: 1.45,
        propellerDiameterFt: 76 / 12,
        hubDiameterRatio: 18 / 76,
        maxRatedPowerBhp: 310,
      },
      { mode: "workbook" }
    );
    expect(l.landingWeightLb).toBe(3400);
    expect(l.speeds.map((s) => Number(s.kcas.toFixed(1)))).toEqual([
      76.7, 76.7, 64.9, 64.9,
    ]);
    expect(l.flareHeightFt).toBeCloseTo(2.1, 1);
    expect(l.flareDistanceFt).toBeCloseTo(78.5, 1);
    expect(l.freeRollDistanceFt).toBeCloseTo(109.6, 1);
    expect(l.brakingUsed.source).toBe("idlePower");
    // Delta (<3 ft / 0.14%): text rounds flare height and braking speed to tenths.
    expect(Math.abs(l.approachDistanceFt - 914)).toBeLessThan(1);
    expect(Math.abs(l.brakingUsed.distanceFt - 1074)).toBeLessThan(2);
    expect(Math.abs(l.groundRollFt - 1184)).toBeLessThan(3);
    expect(Math.abs(l.totalDistanceFt - 2176)).toBeLessThan(3);
  });
});
