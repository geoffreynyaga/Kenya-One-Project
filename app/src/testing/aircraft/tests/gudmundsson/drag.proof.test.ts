import {
  mixedPanelDrag,
  inducedDragIntegral,
  windTunnelPolar,
  areaDrag,
  appendageDrag,
  trimDrag,
  coolingDrag,
  parachuteCd,
  extendedGearDrag,
  parasiteBuildUp,
} from "../../../../compute/parasiteDrag";
import { climb } from "../../../../containers/performance/climb/climbCompute";
import {
  densityAt,
  KNOT_TO_FPS as fps,
  SEA_LEVEL_DENSITY_SLUG_FT3 as sea,
} from "../../../../domain/constants";
import { levelFlightDragLbf } from "../../../../domain/levelFlight";
import { dynamicPressure } from "../../../../domain/missionUtils";
import { thrustFromPower } from "../../../../domain/propeller";
import { dynamicViscosityPaS } from "../../../../drones/model/airfoil";
import { mixedSkinFriction } from "../../../../drones/model/dragBuildup";
import { inducedFactor } from "../../../../drones/model/sizing";
import { solveLinearSystem } from "../../../../utils/numeric";

describe("Drag analysis proofs (Gudmundsson, Chapter 15)", () => {
  it("Example 15-2 checks viscosity, root Reynolds number, and laminar/turbulent skin friction (pp. 681–683)", () => {
    // Pa·s to lbf·s/ft². Published UK and SI Sutherland constants differ in
    // the last digit (Appendix A, Eqs. A-13 and A-14).
    const viscosity = dynamicViscosityPaS(0) / 47.88026;
    expect(dynamicViscosityPaS(0)).toBeCloseTo(1.789e-5, 8);
    const reynolds = (sea * 185 * fps * 4.88) / viscosity;
    // Delta (<0.1%): rounding root chord to 4.88 ft bounds the Re difference.
    const ukRe = reynolds * (viscosity / 3.745e-7);
    expect(Math.abs(ukRe / 9667562 - 1)).toBeLessThan(0.005 / 4.88);
    // Steps 18–19: 100% laminar (Blasius) and 100% turbulent (Prandtl-Schlichting).
    const cfLamRoot = mixedSkinFriction(9667562, 0, 1);
    const cfLamTip = mixedSkinFriction(5126287, 0, 1);
    expect(cfLamRoot).toBeCloseTo(0.0004271, 7);
    expect(cfLamTip).toBeCloseTo(0.0005865, 7);
    expect((cfLamRoot + cfLamTip) / 2).toBeCloseTo(0.0005068, 7);
    expect(mixedSkinFriction(9667562, 0, 0)).toBeCloseTo(0.00302, 5);
  });

  it("Example 15-5 checks the lifting-line induced drag correction (p. 689)", () => {
    const delta = 0.022;
    const k = inducedFactor(10, 1 / (1 + delta));
    expect(k * 0.5 ** 2).toBeCloseTo(0.008133, 6);
    expect(k / inducedFactor(10, 1) - 1).toBeCloseTo(0.022, 3);
  });

  it("Example 15-18 extracts the powered-sailplane polar from three flight points (pp. 743–744)", () => {
    const [a, b, c] = solveLinearSystem(
      [
        [28267394, 5317, 1],
        [368383509, 19193, 1],
        [1104195089, 33229, 1],
      ],
      [133.7, 461.8, 1215.3]
    );
    // Delta (~0.3% on C, k, e): printed table rounds V, V², and V·Vv before matrix inversion.
    expect(Math.abs(a / 1.07602e-6 - 1)).toBeLessThan(2e-4);
    expect(Math.abs(b / -0.00272772 - 1)).toBeLessThan(2.5e-3);
    expect(Math.abs(c / 117.7650518 - 1)).toBeLessThan(3e-3);
    // Page 743 lists S = 202 ft², while Step 5 substitutes 201.3 ft².
    const factor = (sea * 201.3) / (2 * 1876);
    const k = factor * c;
    const clMinD = -b / (2 * k);
    const cdMin = a / factor - k * clMinD ** 2;
    const e = 1 / (Math.PI * 29.29 * k);
    expect(Math.abs(k / 0.015074 - 1)).toBeLessThan(3e-3);
    expect(Math.abs(clMinD / 0.090478 - 1)).toBeLessThan(6e-3);
    expect(Math.abs(cdMin / 0.008283 - 1)).toBeLessThan(4e-3);
    expect(Math.abs(e / 0.72094 - 1)).toBeLessThan(3e-3);
  });

  it("Example 15-19 verifies the SR22 cruise drag extraction at 8,000 ft (p. 746)", () => {
    const rho = densityAt(8000);
    expect(rho).toBeCloseTo(0.001869, 6);
    const speedKt = 183;
    expect(speedKt * fps).toBeCloseTo(308.9, 1);
    const area = 144.9;
    const weight = 3400;
    const k = 0.04207;
    const thrust = thrustFromPower(0.78 * 310, 0.85, speedKt);
    const qs = dynamicPressure(rho, speedKt) * area;
    const cdTotal = thrust / qs;
    const cdInduced = k * (weight / qs) ** 2;
    const cdMin = cdTotal - cdInduced;
    expect(cdTotal).toBeCloseTo(0.02832, 5);
    expect(cdInduced).toBeCloseTo(0.00291, 5);
    expect(cdMin).toBeCloseTo(0.02541, 5);
    expect(
      levelFlightDragLbf(
        { weightLb: weight, wingAreaFt2: area, cdMin, inducedDragFactor: k },
        rho,
        speedKt
      )
    ).toBeCloseTo(thrust, 6);
  });

  it("Example 15-20 verifies the SR22 climb drag extraction at VY via climb() (p. 747)", () => {
    const oswald = 1 / (3.142 * 10 * 0.04207);
    for (const [propEfficiencyClimb, cdMin] of [
      [0.7, 0.02761],
      [0.689, 0.02541],
    ]) {
      const result = climb({
        mtowLb: 3400,
        wingAreaFt2: 144.9,
        aspectRatio: 10,
        oswaldEfficiency: oswald,
        cdMin,
        maxRatedPowerBhp: 310,
        propEfficiencyClimb,
        cruiseSpeedKtas: 101,
        stallSpeedKcas: 60,
        seaLevelDensity: sea,
        cruiseDensity: sea,
        studyAltitudeFt: 0,
        propellerDiameterFt: 76 / 12,
        propellerRpm: 2700,
      });
      // Delta (+0.09 ft/s / +0.4%): climb() iterates exact cos²(theta) rather
      // than the small-angle cos²(theta) = 1 approximation in Eq. 15-129.
      expect(Math.abs(result.rateOfClimbFps - 23.3)).toBeLessThan(0.12);
    }
  });

  it("Example 15-21 fits wind-tunnel drag data and notes the printed B slip (p. 751)", () => {
    const cl = [
      -0.4649, -0.324, -0.1917, -0.0767, 0.024, 0.1217, 0.2367, 0.3518, 0.4668,
      0.5617, 0.6537, 0.7169, 0.7888, 0.8492,
    ];
    const cd = [
      0.0591, 0.0488, 0.04, 0.0334, 0.0292, 0.028, 0.0298, 0.0334, 0.0405,
      0.0478, 0.0571, 0.0669, 0.0778, 0.0891,
    ];
    const sum = (power: number, weighted = false) =>
      cl.reduce((acc, x, i) => acc + x ** power * (weighted ? cd[i] : 1), 0);
    const [c, b, a] = solveLinearSystem(
      [0, 1, 2].map((p) => [sum(p), sum(p + 1), sum(p + 2)]),
      [0, 1, 2].map((p) => sum(p, true))
    );
    expect(a).toBeCloseTo(0.1056, 3);
    expect(b).toBeCloseTo(-0.0226, 4);
    expect(c).toBeCloseTo(0.0292, 4);
    // Printed text gives B = -0.0226, then substitutes -0.0229 in the boxes.
    expect(1 / (Math.PI * 6 * a)).toBeCloseTo(0.5027, 4);
    expect(1 / (Math.PI * 6 * 0.1056)).toBeCloseTo(0.5024, 4);
    expect(-b / (2 * a)).toBeCloseTo(0.1071, 4);
    expect(c - b ** 2 / (4 * a)).toBeCloseTo(0.02796, 5);
  });
});

it("Examples 15-1 through 15-4 handle mixed boundary layers and span loading", () => {
  const root = { re: 9667562, upper: 0.45, lower: 0.45 },
    tip = { re: 5126287, upper: 0.6, lower: 0.5 };
  // Step 17 uses 272.4 ft², whereas Step 15 prints 272.8.
  const result = mixedPanelDrag(144.9, [{ root, tip, wetFt2: 272.4 }]);
  expect(result.rows[0].cf).toBeCloseTo(0.001999, 6);
  expect(result.cd).toBeCloseTo(0.003758, 6);
  const split = mixedPanelDrag(144.9, [
    { root, tip: root, wetFt2: 136.2 },
    { root: tip, tip, wetFt2: 136.2 },
  ]);
  expect(split.cd).toBeCloseTo(result.cd, 12);
  const strips = Array.from({ length: 201 }, (_, i) => ({
    yFt: (i * 19) / 200,
    chordFt: 4,
    alphaRad: Math.PI / 36,
    slopeRad: 5.73,
    cl: 0.5 * Math.cos((Math.PI * i) / 400),
  }));
  // Example 15-4's last line drops the symmetry factor of two from Eq. 15-40.
  const fullWing = inducedDragIntegral(145, strips);
  expect(fullWing / 2).toBeCloseTo(0.003125, 5);
  expect(fullWing).toBeCloseTo(0.0062505, 7);
  const polar = windTunnelPolar(
    9,
    [-0.2, 0, 0.2, 0.6, 1].map((cl) => ({
      cl,
      cd: 0.045 * cl * cl - 0.0199 * cl + 0.0275,
    }))
  );
  expect(polar?.cdMin).toBeCloseTo(0.0253, 5);
  expect(polar?.clMinD).toBeCloseTo(0.2211, 4);
});
it("Examples 15-6 through 15-17 build up SR22 clean and additive drag", () => {
  const s = 144.9;
  const cooling = coolingDrag(2.7, 312.3, 199.3, 80.6, s);
  const main = areaDrag(0.484, (15 * 6) / 144, s),
    nose = areaDrag(0.242, (14 * 5) / 144, s);
  const windshield = areaDrag(0.002, 14, s),
    blister = areaDrag(0.049, 14.1 / 144, s);
  const trim = trimDrag({
    weightLb: 3400,
    wingFt2: s,
    qPsf: 115.9,
    macFt: 3.783,
    cgMac: 0.2,
    acMac: 0.25,
    tailArmFt: 14.06,
    cm: -0.06,
    thrustLb: 450,
    thrustZFt: 0.6,
    k: 0.04207,
  });
  const fin = appendageDrag(
    "antenna",
    0.0035,
    0.25,
    (13.5 * (4.5 + 2)) / 288,
    s
  );
  const step = appendageDrag("step", 0.008, 0.333, 0.25, s);
  expect(cooling).toBeCloseTo(0.000812, 6);
  expect(main).toBeCloseTo(0.00209, 5);
  expect(nose).toBeCloseTo(0.00081, 5);
  expect(trim).toBeCloseTo(0.000358, 6);
  expect(fin).toBeCloseTo(0.0000152, 7);
  expect(step).toBeCloseTo(0.0002281, 7);
  expect(appendageDrag("strut", 0.008, 0.2, (5 * 4) / 12, 160)).toBeCloseTo(
    0.0006167,
    7
  );
  expect(extendedGearDrag(22000, 300, false)).toBeCloseTo(0.02814519, 8);
  expect(extendedGearDrag(22000, 300, true)).toBeCloseTo(0.01531, 5);
  expect(parachuteCd(3400, sea, 1700, 55)).toBeCloseTo(1.499, 3);
  // Table 15-16, line 42 reports already weighted equivalent areas.
  const wing = {
    name: "wing",
    cf: 0.001999,
    formFactor: 1.311,
    interference: 1,
    wetFt2: 272.4,
  };
  expect(parasiteBuildUp(s, [wing], {}, 1).skin * s).toBeCloseTo(0.714, 3);
  const areas = {
    wing: 0.714,
    horizontal: 0.1762,
    vertical: 0.112,
    fuselage: 0.7607,
  };
  const result = parasiteBuildUp(
    s,
    Object.entries(areas).map(([name, equivalentFt2]) => ({
      name,
      equivalentFt2,
    })),
    {
      cooling,
      main,
      nose,
      trim,
      windshield,
      steps: 2 * step,
      antennas: 4 * fin,
      blisters: 4 * blister,
      fairings: 12 * fin,
      cowling: 0.002,
      walkways: 0.0007,
    },
    1.25
  );
  expect(result.skin).toBeCloseTo(0.01217, 5);
  expect(Math.abs(result.cdMin - 0.02495)).toBeLessThan(0.00001);
});
