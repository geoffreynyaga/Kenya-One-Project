import {
  fixedPitchInches,
  woodenDiameterInches,
  activityFactor,
  chartThrust,
  propellerCoefficients,
  propellerKinematics,
  propellerInertiaSlugFt2,
} from "../../../../compute/propulsion";
import { getCalculationClient } from "../../../../api/client";
import { estimatePropellerDiameter } from "../../../../containers/performance/takeOff/propellerSizing";
import {
  densityAt,
  KNOT_TO_FPS,
  SEA_LEVEL_DENSITY_SLUG_FT3 as rho,
} from "../../../../domain/constants";
import { dynamicPressure } from "../../../../domain/missionUtils";
import {
  fitThrustModel,
  staticThrustLbf,
  thrustFromPower,
} from "../../../../domain/propeller";

describe("Propeller proofs (Gudmundsson, Chapter 14)", () => {
  it("Example 14-6 sizes an 80 BHP three-blade metal propeller and checks M 0.75 tip limit (p. 615)", () => {
    const propRpm = 5800 / 2.27;
    expect(propRpm).toBeCloseTo(2555, 0);
    const estimate = estimatePropellerDiameter({
      ratedPowerBhp: 80,
      ratedRpm: propRpm,
      material: "metal",
      forwardSpeedKtas: 120,
    });
    expect(estimate.threeBladeFt * 12).toBeCloseTo(54, 0);
    expect(estimate.metalCompositeTipDiameterFt.atMach075).toBeCloseTo(6.07, 2);
  });

  it("Example 14-9 converts cruise shaft power to thrust (p. 621)", () => {
    expect(thrustFromPower(150, 0.8, 150)).toBeCloseTo(260.7, 1);
  });

  for (const row of [
    { id: "14-10", vc: 65, vh: 76, ec: 0.75, eh: 0.7, tc: 244, th: 195 },
    { id: "14-11", vc: 68.7, vh: 81.6, ec: 0.85, eh: 0.85, tc: 262, th: 221 },
  ]) {
    it(`Example ${row.id} matches cruise/max thrust and recovers propeller efficiency on the cubic spline`, () => {
      const powerBhp = 65;
      expect(Math.round(thrustFromPower(powerBhp, row.ec, row.vc))).toBe(
        row.tc
      );
      expect(Math.round(thrustFromPower(powerBhp, row.eh, row.vh))).toBe(
        row.th
      );
      const model = fitThrustModel({
        cruiseSpeedKcas: row.vc,
        maxSpeedKcas: row.vh,
        propEfficiencyCruise: row.ec,
        propEfficiencyMax: row.eh,
        powerBhp,
        diameterFt: 74 / 12,
        hubDiameterRatio: 0,
        densitySlugFt3: rho,
      });
      const efficiency = (speed: number) =>
        (model.at(speed) * speed * KNOT_TO_FPS) / (550 * powerBhp);
      expect(efficiency(row.vc)).toBeCloseTo(row.ec, 2);
      expect(efficiency(row.vh)).toBeCloseTo(row.eh, 2);
    });
  }

  const geometry = { diameterFt: 76 / 12, hubDiameterRatio: 18 / 76 };

  it("Example 14-14 computes disc area and pressure rise (p. 636)", () => {
    const { disc } = fitThrustModel({
      cruiseSpeedKcas: 170,
      maxSpeedKcas: 186,
      powerBhp: 310,
      propEfficiencyCruise: 0.85,
      propEfficiencyMax: 0.85,
      diameterFt: geometry.diameterFt,
      hubDiameterRatio: geometry.hubDiameterRatio,
      densitySlugFt3: rho,
    });
    // Delta (<0.01 ft²): Ostrich uses pi = 3.142 for workbook parity.
    expect(Math.abs(disc.discAreaFt2 - 31.5)).toBeLessThan(0.01);
    expect(1500 / disc.discAreaFt2).toBeCloseTo(47.6, 1);
  });

  it("Example 14-15 accounts for spinner blockage in static thrust (p. 636)", () => {
    const { disc } = fitThrustModel({
      cruiseSpeedKcas: 170,
      maxSpeedKcas: 186,
      powerBhp: 310,
      propEfficiencyCruise: 0.85,
      propEfficiencyMax: 0.85,
      diameterFt: geometry.diameterFt,
      hubDiameterRatio: geometry.hubDiameterRatio,
      densitySlugFt3: rho,
    });
    // Delta (-0.01 ft²): p. 636 prints 1.78, while pi*(18/24)^2 rounds to 1.77 ft².
    expect(disc.spinnerAreaFt2).toBeCloseTo(1.77, 2);
    expect(staticThrustLbf(geometry, 310, rho)).toBeCloseTo(1310, 0);
  });

  it("Example 14-16 checks ideal propulsive efficiency at 8,000 ft (p. 637)", () => {
    const { disc } = fitThrustModel({
      cruiseSpeedKcas: 170,
      maxSpeedKcas: 186,
      powerBhp: 310,
      propEfficiencyCruise: 0.85,
      propEfficiencyMax: 0.85,
      diameterFt: geometry.diameterFt,
      hubDiameterRatio: 0,
      densitySlugFt3: rho,
    });
    const density = densityAt(8000);
    expect(density).toBeCloseTo(0.001869, 6);
    const ct = 470 / (dynamicPressure(density, 185) * disc.discAreaFt2);
    expect(ct).toBeCloseTo(0.1637, 4);
    expect(2 / (1 + Math.sqrt(1 + ct))).toBeCloseTo(0.9621, 4);
  });

  it("Example 14-17 checks sea-level induced velocity and ideal efficiency (p. 637)", () => {
    const { disc } = fitThrustModel({
      cruiseSpeedKcas: 170,
      maxSpeedKcas: 186,
      powerBhp: 310,
      propEfficiencyCruise: 0.85,
      propEfficiencyMax: 0.85,
      diameterFt: geometry.diameterFt,
      hubDiameterRatio: 0,
      densitySlugFt3: rho,
    });
    const v = 160 * KNOT_TO_FPS;
    const w =
      (Math.sqrt(v ** 2 + (2 * 556) / (rho * disc.discAreaFt2)) - v) / 2;
    expect(w).toBeCloseTo(13.1, 1);
    expect(1 / (1 + Number(w.toFixed(1)) / Number(v.toFixed(1)))).toBeCloseTo(
      0.9537,
      4
    );
  });
});

it("Examples 14-1 through 14-5 and 14-8 check geometry, blade area, power and inertia", () => {
  // 1.688 ft/s per knot converts to 1215.36, not the printed 1251.36.
  expect(fixedPitchInches(110, 2400, 0.75)).toBeCloseTo(74.272, 3);
  expect(woodenDiameterInches(60, 2300, 104, 3)).toBeCloseTo(61.6, 1);
  const k = propellerKinematics(76 / 12, 2700, 185, 5, 1);
  expect(k.helixDeg).toBeCloseTo(70.8, 1);
  expect(k.advanceRatio).toBeCloseTo(1.096, 3);
  expect(k.tipFps).toBeCloseTo(948, 0);
  expect(
    activityFactor(76, [
      { fraction: 0.15, chord: 5 },
      { fraction: 1, chord: 5 },
    ])
  ).toBeCloseTo(102.7, 1);
  const { cp, cq } = propellerCoefficients(225, rho, 2700, 76 / 12);
  expect(cp).toBeCloseTo(0.05604, 5);
  // The book truncates the torque coefficient to six decimals.
  expect(Math.trunc(cq * 1e6) / 1e6).toBe(0.008919);
  expect(cq).toBeCloseTo(0.00891978, 8);
  expect(propellerInertiaSlugFt2(40, 80 / 12)).toBeCloseTo(4.605, 3);
});
it("Examples 14-12 and 14-13 read efficiency at the operating point", () => {
  expect(
    chartThrust(150, rho, 2700, 70 / 12, 130, (j, cp) => {
      expect(j).toBeCloseTo(0.836, 3);
      expect(cp).toBeCloseTo(0.05637, 5);
      return 0.81;
    })
  ).toBeCloseTo(304.525, 3);
  expect(
    chartThrust(
      75,
      rho,
      2400,
      69 / 12,
      110,
      (j) => 0.096574 + 1.703049 * j - 0.952281 * j * j
    )
  ).toBeCloseTo(189, 0);
});

// NACA R-502 fits and geometry, pp. 643–647.
const prop = {
  blades: 3,
  rho,
  rpm: 2500,
  diameterFt: 76 / 12,
  hubDiameterFt: 1,
  speedKtas: 160,
  elements: 20,
  zeroLiftDeg: -6.2,
  rootPitchDeg: 65,
  tipPitchDeg: 20,
  rootChordFt: (6 - (2 * 12) / 76) / 12,
  tipChordFt: 4 / 12,
};
const clarkY = (a: number) => ({
  cl:
    -0.000004582 * a ** 4 -
    0.00002926 * a ** 3 +
    0.000249 * a * a +
    0.07239 * a +
    0.4426,
  cd: 0.000006844 * a ** 3 + 0.0003439 * a * a + 0.003488 * a + 0.01996,
});
it("Examples 14-18 through 14-20 integrate the three blades with and without induced flow", async () => {
  for (const [mode, t, q, p] of [
    ["none", 658, 782, 372],
    ["momentum", 556, 693, 330],
  ] as const) {
    const r = await getCalculationClient().bladeElements(prop, clarkY, mode);
    expect(r.rows).toHaveLength(20);
    expect(r.rows[9].radiusFt).toBeCloseTo(1.767, 3);
    expect(r.thrustLb).toBeCloseTo(t, 0);
    expect(r.torqueFtLb).toBeCloseTo(q, 0);
    expect(r.powerHp).toBeCloseTo(p, 0);
    if (mode === "momentum") expect(r.rows[9].inducedFps).toBeCloseTo(18.86, 2);
  }
});
