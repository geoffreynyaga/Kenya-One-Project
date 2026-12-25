import {
  aerofoil,
  threeDimensional,
  type AerofoilInputs,
} from "../../../../containers/wingAndAirfoil/aerofoilCompute";
import {
  FT2_PER_M2,
  M_PER_FT,
  SEA_LEVEL_DENSITY_SLUG_FT3,
} from "../../../../domain/constants";
import { polhamusLiftSlopePerRad } from "../../../../domain/liftSlope";
import { liftCoefficientForStallSpeed } from "../../../../domain/missionUtils";
import { surfaceFor } from "../../../../domain/tailSizing";
import {
  meanChord,
  sideArea,
  stationsOf,
} from "../../../../drones/model/geometry";

const baseAerofoil: AerofoilInputs = {
  wingAreaM2: 144.9 / FT2_PER_M2,
  aspectRatio: 10,
  seaLevelDensity: SEA_LEVEL_DENSITY_SLUG_FT3,
  stallSpeedKcas: 70,
  cd0: 0.025,
  mtowLb: 3400,
  taperRatio: 0.5,
  dihedralDeg: 0,
  twistDeg: 0,
  sweepQuarterDeg: 0,
  sweepLeadingEdgeDeg: 0,
  sweepHalfDeg: 0,
  incidenceDeg: 0,
  sectionLiftSlopePerDeg: 0.1051,
  zeroLiftAlphaDeg: -1.173,
  sectionMomentSlope: -0.01198,
  thicknessToChord: 0.12,
  clmaxAtRe3M: 1.35,
  clmaxAtRe6M: 1.45,
  fuselageWidthFt: 4,
  liftoffSpeedKt: 75,
  cruiseSpeedKt: 170,
};

describe("Wing geometry and airfoil proofs (Gudmundsson, Chapter 9)", () => {
  test("Example 9-1 integrates the swept trapezoidal panel in Figure 9-4 (p. 306)", () => {
    const ft = M_PER_FT;
    const wing = stationsOf({ x: 0, chord: 2 * ft }, [
      { y: 5 * ft, chord: ft, sweepDeg: 30 },
    ]);
    const area = (2 * sideArea(wing)) / ft ** 2;
    const mgc = meanChord(wing);
    expect(area).toBeCloseTo(15, 8);
    expect(10 ** 2 / area).toBeCloseTo(6.667, 3);
    expect(mgc.chord / ft).toBeCloseTo(1.556, 3);
    expect(mgc.x / ft).toBeCloseTo(1.283, 3);
    expect(mgc.x / Math.tan(Math.PI / 6) / ft).toBeCloseTo(2.222, 3);
    const sweepAt = (fraction: number) =>
      (Math.atan(
        (wing[1].x + fraction * (wing[1].chord - wing[0].chord)) / wing[1].y
      ) *
        180) /
      Math.PI;
    expect(sweepAt(0.25)).toBeCloseTo(27.8, 1);
    expect(sweepAt(0.5)).toBeCloseTo(25.5, 1);
  });

  test("Example 9-2 reconstructs the tapered wing and cuts it at 10 ft (p. 308)", () => {
    const { span, chord } = surfaceFor(140, 10);
    const taper = 0.5;
    const root = (2 * chord) / (1 + taper);
    const tip = root * taper;
    expect(span).toBeCloseTo(37.42, 2);
    expect(root).toBeCloseTo(4.99, 2);
    expect(tip).toBeCloseTo(2.49, 2);
    const ft = M_PER_FT;
    const wing = stationsOf({ x: 0, chord: root * ft }, [
      { y: (span / 2) * ft, chord: tip * ft, sweepDeg: 0 },
    ]);
    const outerArea = sideArea(wing, 10 * ft) / ft ** 2;
    const cut = (2 * outerArea) / (span / 2 - 10) - tip;
    expect(cut).toBeCloseTo(3.66, 2);
  });

  test("Example 9-8 lifts NACA 23012 2-D data to a 3-D AR 20 wing (pp. 348–349)", () => {
    const kappa = (0.1051 * (180 / Math.PI)) / (2 * Math.PI);
    expect(kappa).toBeCloseTo(0.9584, 4);
    const cla = polhamusLiftSlopePerRad({
      aspectRatio: 20,
      sweepHalfChordDeg: 0,
      prandtlGlauert: 1,
      sectionSlopeRatio: kappa,
    });
    expect(cla).toBeCloseTo(5.472, 3);
    expect((cla * Math.PI) / 180).toBeCloseTo(0.09551, 5);
    const inputs: AerofoilInputs = {
      ...baseAerofoil,
      aspectRatio: 20,
      taperRatio: 1,
      sectionLiftSlopePerDeg: 0.1051,
      zeroLiftAlphaDeg: -0.1233 / 0.1051,
      sectionMomentSlope: -0.01198,
    };
    const threeD = threeDimensional(
      inputs,
      { spanM: 20, meanChordM: 1, rootChordM: 1, tipChordM: 1, yMgcM: 5 },
      {
        reynoldsMeanChordStall: 3e6,
        reynoldsMeanChordTakeoff: 3e6,
        reynoldsMeanChordCruise: 6e6,
        reynoldsRootStall: 3e6,
        reynoldsTipStall: 3e6,
        machAtStall: 0,
        prandtlGlauert: 1,
        sectionSlopeRatio: kappa,
        leadingEdgeSuction: 0.38,
      }
    );
    // Delta (<0.05%): aerofoilCompute uses workbook constants 3.142 and 57.3.
    expect(threeD.liftSlopePolhamusPerRad).toBeCloseTo(5.472, 2);
    expect(threeD.liftAtZeroIncidence).toBeCloseTo(0.1121, 3);
    expect(threeD.momentSlope).toBeCloseTo(-0.01089, 4);
  });

  test("Example 9-9 applies the Rapid CLmax Method to the Cirrus SR22 (p. 354)", () => {
    expect(liftCoefficientForStallSpeed(3400 / 144.9, 70)).toBeCloseTo(1.41, 2);
    const threeD = threeDimensional(
      {
        ...baseAerofoil,
        clmaxAtRe6M: 1.45,
        clmaxAtRe3M: 1.35,
      },
      {
        spanM: 38.3 * M_PER_FT,
        meanChordM: (144.9 / 38.3) * M_PER_FT,
        rootChordM: 4.88 * M_PER_FT,
        tipChordM: 2.59 * M_PER_FT,
        yMgcM: 8.51 * M_PER_FT,
      },
      {
        reynoldsMeanChordStall: 2.86e6,
        reynoldsMeanChordTakeoff: 3e6,
        reynoldsMeanChordCruise: 6e6,
        reynoldsRootStall: 3e6,
        reynoldsTipStall: 1.5e6,
        machAtStall: 0.1,
        prandtlGlauert: Math.sqrt(1 - 0.1 ** 2),
        sectionSlopeRatio: 1,
        leadingEdgeSuction: 0.38,
      }
    );
    expect(threeD.sectionClmaxAtMgc).toBeCloseTo(1.406, 3);
    expect(threeD.wingClmaxUncorrected).toBeCloseTo(1.265, 3);
    expect(threeD.wingClmax).toBeCloseTo(1.265, 3);
  });

  test("Example 9-12 checks swept-wing Oswald efficiencies and Polhamus lift slope (pp. 365–366)", () => {
    const result = aerofoil({
      ...baseAerofoil,
      wingAreaM2: 311.6 / FT2_PER_M2,
      aspectRatio: 7.33,
      sweepLeadingEdgeDeg: 17,
      sweepHalfDeg: 10.5,
      sweepQuarterDeg: 13.4,
    });
    const swept = result.oswald.methods.find((m) => m.key === "swept")?.value;
    const brandt = result.oswald.methods.find((m) => m.key === "brandt")?.value;
    expect(swept).toBeCloseTo(0.6807, 4);
    expect(brandt).toBeCloseTo(0.8374, 4);
    const slope = polhamusLiftSlopePerRad({
      aspectRatio: 7.33,
      sweepHalfChordDeg: 10.5,
      prandtlGlauert: Math.sqrt(1 - 0.3 ** 2),
      sectionSlopeRatio: 1,
    });
    expect(slope).toBeCloseTo(4.9, 2);
  });
});
