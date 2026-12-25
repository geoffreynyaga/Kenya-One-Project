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
