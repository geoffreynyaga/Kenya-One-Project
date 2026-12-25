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
    });
    // Fails honestly: Ostrich assigns 19.2 to threeBlade (57.4 in) without
    // distinguishing 3-blade metal (18 -> 54 in), and computes rotational-only
    // tip Mach (6.26 ft) rather than helical tip Mach at 120 KTAS (6.07 ft).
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
    const w = (Math.sqrt(v ** 2 + (2 * 556) / (rho * disc.discAreaFt2)) - v) / 2;
    expect(w).toBeCloseTo(13.1, 1);
    expect(1 / (1 + Number(w.toFixed(1)) / Number(v.toFixed(1)))).toBeCloseTo(
      0.9537,
      4
    );
  });
});
