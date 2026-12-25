import {
  humidDensitySlugFt3,
  equivalentSpeedKeas,
} from "../../../../domain/flightPerformance";
import {
  convertSfc,
  coolingAir,
  hotDayPower,
  motorSizing,
  reductionDrive,
} from "../../../../compute/propulsion";
import { pistonCoolingDuct } from "../../../../compute/propulsion";
import { studyConditions } from "../../../../containers/performance/climb/climbCompute";
import {
  densityAt,
  M_PER_FT,
  SEA_LEVEL_DENSITY_SLUG_FT3 as rho,
} from "../../../../domain/constants";
import { speedOfSoundMps } from "../../../../drones/model/airfoil";

describe("Atmosphere and engine altitude lapse proofs (Gudmundsson, Chapters 7, 16, Appendix A)", () => {
  test("Example 7-3 checks standard Gagg-Ferrar power lapse at 10,000 ft before hot-day correction (p. 195)", () => {
    const study = studyConditions({
      mtowLb: 2000,
      wingAreaFt2: 140,
      aspectRatio: 9,
      oswaldEfficiency: 0.8,
      cdMin: 0.025,
      maxRatedPowerBhp: 100,
      propEfficiencyClimb: 0.75,
      cruiseSpeedKtas: 120,
      stallSpeedKcas: 55,
      seaLevelDensity: rho,
      cruiseDensity: densityAt(10000),
      studyAltitudeFt: 10000,
      propellerDiameterFt: 6,
      propellerRpm: 2500,
    });
    expect(study.densityRatio).toBeCloseTo(0.7385, 4);
    expect(study.powerBhp).toBeCloseTo(70.4, 1);
    // Method 1 adjusts absolute temperature on a +30°F day.
    expect(study.powerBhp * Math.sqrt(483 / (483 + 30))).toBeCloseTo(68.3, 1);
  });

  test("Example 16-1 and Example A-1 describe the standard day at 8,500 ft (pp. 765, 990)", () => {
    const density = densityAt(8500);
    const sigma = density / rho;
    const theta = (speedOfSoundMps(8500 * M_PER_FT) / speedOfSoundMps(0)) ** 2;
    expect(density).toBeCloseTo(0.00184, 6);
    expect(sigma).toBeCloseTo(0.7739, 4);
    expect(theta).toBeCloseTo(0.9416, 4);
    expect(theta * 518.67).toBeCloseTo(488.4, 1);
    expect(sigma * theta).toBeCloseTo(0.7287, 4);
    expect(sigma * theta * 2116).toBeCloseTo(1542, 0);
  });

  test("Example 16-2 compares ±30°F temperature deviations at 8,500 ft (p. 766)", () => {
    const density = densityAt(8500);
    const tempR =
      518.67 * (speedOfSoundMps(8500 * M_PER_FT) / speedOfSoundMps(0)) ** 2;
    const pressureRatio = (density / rho) * (tempR / 518.67);
    expect((1.233 * pressureRatio) / (tempR - 30)).toBeCloseTo(0.00196, 6);
    expect((1.233 * pressureRatio) / (tempR + 30)).toBeCloseTo(0.001733, 6);
  });

  test("Example A-2 computes the speed of sound at 8,500 ft (p. 991)", () => {
    expect(speedOfSoundMps(8500 * M_PER_FT) / M_PER_FT).toBeCloseTo(1083, 0);
  });
});

it("Examples 16-3 and 16-4 include water vapour and compressibility", () => {
  expect(humidDensitySlugFt3(15, 0.5)).toBeCloseTo(0.002371, 6);
  expect(equivalentSpeedKeas(381.3 / 1.688, 15000) * 1.688).toBeCloseTo(
    377.3,
    1
  );
  expect(equivalentSpeedKeas(230, 0)).toBeCloseTo(230, 10);
  expect(humidDensitySlugFt3(30, 0)).toBeLessThan(humidDensitySlugFt3(15, 0));
  expect(() => humidDensitySlugFt3(15, 50)).toThrow();
});

it("Examples 7-1 through 7-7 check propulsion conversions and installation", () => {
  expect(convertSfc(1000 / 1500, "turbofan", "SI")).toBeCloseTo(18.9, 1);
  expect(convertSfc(0.4, "piston", "SI")).toBeCloseTo(0.06756, 5);
  for (const kind of ["turbofan", "piston"] as const)
    expect(convertSfc(convertSfc(0.5, kind, "SI"), kind, "UK")).toBeCloseTo(
      0.5,
      12
    );
  const hot = hotDayPower(100, 10000, 30);
  expect(hot.temperatureHp).toBeCloseTo(68.3, 1);
  expect(hot.densityHp).toBeCloseTo(65.5, 1);
  expect(motorSizing(10000, 1, 66.6, 30).amps).toBeCloseTo(150, 0);
  expect(coolingAir(28000, 1000, 50, 1.223, 50).exitAreaM2).toBeCloseTo(
    0.00916,
    5
  );
  expect(reductionDrive(5800, 100, 2.43, 1).rpm).toBeCloseTo(2387, 0);
});

it("Example 7-6 sizes a piston installation from baffle losses", () => {
  const x = {
    ambientPsf: 1455,
    temperatureR: 513,
    speedFps: 312.3,
    recovery: 0.75,
    pressureDropPsf: 35,
    heatRiseR: 150,
    flowLbS: 2.7,
  };
  const duct = pistonCoolingDuct(x);
  expect(duct?.inletFt2).toBeCloseTo(0.163, 3);
  expect(duct?.exitFt2).toBeCloseTo(0.33, 2);
  expect(pistonCoolingDuct({ ...x, pressureDropPsf: 80 })).toBeNull();
});
