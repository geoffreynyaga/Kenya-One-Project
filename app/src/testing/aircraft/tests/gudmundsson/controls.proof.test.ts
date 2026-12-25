import { analyticalRoll } from "../../../../containers/control/aileron/aileronCompute";
import { aileron } from "../../../../containers/control/aileron/aileronCompute";
import { M_PER_FT } from "../../../../domain/constants";
import { polhamusLiftSlopePerRad } from "../../../../domain/liftSlope";

describe("Control surface and roll authority proofs (Gudmundsson, Chapter 23)", () => {
  it("Example 23-1 computes rectangular-wing aileron authority Cl_deltaA via aileron() (pp. 954–955)", () => {
    const spanM = 12 * M_PER_FT;
    const chordM = 1 * M_PER_FT;
    const areaM2 = spanM * chordM;
    const clDeltaAPerRad = (0.05524 * 180) / Math.PI;
    const result = aileron({
      mtowLb: 100,
      aspectRatio: 12,
      wingAreaM2: areaM2,
      wingspanM: spanM,
      meanChordM: chordM,
      taperRatio: 1,
      wingLiftSlopePerRad: clDeltaAPerRad,
      stallSpeedKcas: 40,
      horizontalTailAreaM2: 0,
      verticalTailAreaM2: 0,
      horizontalTailAspectRatio: 4,
      horizontalTailTaper: 1,
      approachSpeedRatio: 1.3,
      rollRadiusOfGyration: 0.25,
      innerSpanFraction: 3 / 6,
      outerSpanFraction: 6 / 6,
      chordFraction: 0.3,
      tauEffectiveness: 1,
      maxDeflectionDeg: 15,
      dragArmFraction: 0.4,
      rollDampingDrag: 0.9,
      requiredBankDeg: 30,
      requiredTimeS: 1.5,
    });
    // Delta (-0.00016 /rad, -0.03%): unrounded integration gives 0.0103575 /deg
    // = 0.59344 /rad; published text rounds to 0.01036 /deg before converting (0.5936 /rad).
    const perDeg = (result.rollMomentDerivative * Math.PI) / 180;
    expect(perDeg).toBeCloseTo(0.01036, 5);
    expect(result.rollMomentDerivative).toBeCloseTo(0.5934, 4);
    expect((Number(perDeg.toFixed(5)) * 180) / Math.PI).toBeCloseTo(0.5936, 4);
  });

  it("Example 23-2 computes the AR 12 lift-curve slope used for roll damping (p. 959)", () => {
    const cla = polhamusLiftSlopePerRad({
      aspectRatio: 12,
      sweepHalfChordDeg: 0,
      prandtlGlauert: 1,
      sectionSlopeRatio: 1,
    });
    // Delta (+0.0007 /rad, +0.01%): exact value is 5.3227 /rad (0.09290 /deg);
    // published text truncates the radian figure to 5.322.
    expect(cla).toBeCloseTo(5.3227, 4);
    expect((cla * Math.PI) / 180).toBeCloseTo(0.0929, 5);
  });
});

it("Examples 23-2 and 23-3 compare analytical roll rates with VLM", () => {
  const input = {
    liftSlopePerRad: 5.322,
    cd0: 0.01,
    taperRatio: 1,
    clDeltaPerRad: 0.5936,
    deflectionDeg: 15,
    speedKtas: 100,
    spanFt: 12,
    vlm: { clp: -0.6336, clDeltaPerRad: 0.4134 },
  };
  const r = analyticalRoll(input);
  expect(r.clp).toBeCloseTo(-0.8887, 4);
  expect(r.helixDeg).toBeCloseTo(10.02, 2);
  // The printed 282.9 deg/s is an arithmetic slip. Eq. 23-5 gives 281.88.
  expect(r.rateDegS).toBeCloseTo(281.88, 2);
  expect(r.vlm?.rateDegS).toBeCloseTo(275.3, 1);
  expect(analyticalRoll({ ...input, taperRatio: 0 }).clp).toBeCloseTo(
    r.clp / 2,
    10
  );
});
