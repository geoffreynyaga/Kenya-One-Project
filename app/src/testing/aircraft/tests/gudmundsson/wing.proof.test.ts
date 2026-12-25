import {
  effectiveAspectRatio,
  wingletAspectRatio,
  combinedTwistDeg,
  flyingWingTwist,
  rootIncidenceDeg,
  firstSectionStall,
  datcomStall,
  datcomChartCoordinates,
  highLift,
  flapDrag,
} from "../../../../compute/wingAerodynamics";
import { partitionedClMax } from "../../../../compute/wingAerodynamics";
import { getCalculationClient } from "../../../../api/client";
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

it("Examples 9-3 through 9-7 model effective span, washout and incidence", () => {
  expect(
    effectiveAspectRatio({
      cruiseCl: 0.2864,
      cdMin: 0.02541,
      tsfcPerS: 0.00008,
      durationS: (900 / 174) * 3600,
      entryLb: 3379,
      exitLb: 2910,
    })
  ).toBeCloseTo(7.87, 2);
  expect(wingletAspectRatio(10, 40, 2)).toBeCloseTo(10.95, 2);
  expect(combinedTwistDeg(16.5, 15, -3)).toBe(-1.5);
  expect(
    flyingWingTwist({
      taper: 0.5,
      aspectRatio: 10,
      sweepQuarterDeg: 30,
      cl: 0.5,
      staticMargin: 0.1,
      rootCm: -0.1,
      tipCm: -0.1,
      rootZeroLiftDeg: -4,
      tipZeroLiftDeg: -4,
    })
  ).toBeCloseTo(-13.3, 1);
  const cl = (2 * 17750) / (0.001065 * (250 * 1.688) ** 2 * 350);
  expect(rootIncidenceDeg(cl, 4.2, -2.5, 1.2, -3, 0.5)).toBeCloseTo(4.9, 1);
});
it("Examples 9-10/11 use the SR22 section stall limit and the high-AR DATCOM method", () => {
  // Fig. 9-61 gives the integrated solver coefficients. The limiting
  // section reaches the root limit at the final sampled angle.
  const stall = firstSectionStall(
    [1.45],
    [
      { alphaDeg: 10, cl: 1.1, localCl: [1.1] },
      { alphaDeg: 12, cl: 1.287, localCl: [1.28] },
      { alphaDeg: 14, cl: 1.468, localCl: [1.45] },
    ]
  );
  expect(stall).toEqual({ clMax: 1.468, stallDeg: 14 });
  expect(
    firstSectionStall(
      [1.2, 1.3],
      [
        { alphaDeg: 8, cl: 1, localCl: [1, 1.2] },
        { alphaDeg: 12, cl: 1.4, localCl: [1.3, 1.4] },
      ]
    )?.stallDeg
  ).toBeCloseTo(10, 8);
  const high = datcomStall({
    method: "high",
    sectionClMax: 1.4,
    wingSectionRatio: 0.89,
    machIncrement: 0,
    slopePerDeg: 0.08834,
    zeroLiftDeg: -2.6,
    vortexDeg: 1.3,
  });
  expect(high.clMax).toBeCloseTo(1.246, 3);
  expect(high.stallDeg).toBeCloseTo(12.8, 1);
  // USAF DATCOM 4.1.3.4-9, AR 1, sweep 45°, Mach 0.6.
  const coordinates = datcomChartCoordinates({
    aspectRatio: 1,
    mach: 0.6,
    sweepLeadingDeg: 45,
    taper: 0.3,
    c1: 0.5,
    c2: 0.91,
  });
  expect(coordinates.method).toBe("low");
  expect(coordinates.baseLift).toBeCloseTo(1.326, 3);
  expect(coordinates.liftIncrement).toBeCloseTo(1.91, 2);
  expect(coordinates.stallAngle).toBeCloseTo(0.962, 3);
  const low = datcomStall({
    method: "low",
    baseClMax: 1.12,
    deltaCl: -0.08,
    baseStallDeg: 30.8,
    deltaStallDeg: 3.5,
  });
  expect(low.clMax).toBeCloseTo(1.04, 2);
  expect(low.stallDeg).toBeCloseTo(34.3, 1);
});
it("Examples 9-13/14 solve the symmetric span loading before and after removing the cabin", async () => {
  const solve = (span: number, area: number, root: number, alphaDeg: number) =>
    getCalculationClient().liftingLine({
      span,
      area,
      terms: 4,
      alphaDeg,
      stations: [root, 2.59].map((chord, eta) => ({
        eta,
        chord,
        twistDeg: 0,
        zeroLiftDeg: -2.7,
        slopeRad: 2 * Math.PI,
      })),
    });
  const wing = await solve(38.3, 148.8, 5.18, 5);
  expect(wing.cl).toBeCloseTo(0.6971, 3);
  expect(wing.distribution).toHaveLength(4);
  const reduced = await solve(
    34.13,
    127.2,
    5.18 - ((5.18 - 2.59) * 4.167) / 38.3,
    6.43
  );
  expect(reduced.cl).toBeCloseTo(0.8132, 2);
  expect(reduced.cdi / wing.cdi).toBeCloseTo(1.47, 1);
});
it("Examples 10-1/2 scale NACA 652-415 devices and distinguish flap drag", () => {
  const slat = {
    baselineClMax: 1.62,
    increment: 0.84,
    testDeflectionDeg: 25.6,
    testChordRatio: 0.17,
    deflectionDeg: 25.6,
    chordRatio: 0.17,
    reCorrection: 1,
    affectedAreaFraction: 1,
    sweepDeg: 0,
  };
  expect(highLift(slat).deltaSectionCl).toBeCloseTo(0.84, 2);
  expect(
    highLift({
      ...slat,
      increment: 1.65,
      testDeflectionDeg: 40,
      testChordRatio: 0.256,
      deflectionDeg: 32,
      chordRatio: 0.3,
      reCorrection: 0.9,
    }).sectionClMax
  ).toBeCloseTo(3.01, 2);
  expect(
    (["plain", "split", "slotted", "fowler"] as const).map((t) =>
      flapDrag(t, 30)
    )
  ).toEqual([0.05, 0.05, 0.02, 0.032]);
});

it("Example 10-3 partitions the SR22 semi-span at the flap and aileron boundaries", () => {
  const chord = (y: number) => 5.16 - 0.1342 * y;
  const edges = [0, 3, 11.75, 16.42, 19.15];
  const cl = partitionedClMax(
    144.9,
    edges.slice(1).map((y, i) => ({
      width: y - edges[i],
      innerChord: chord(edges[i]),
      outerChord: chord(y),
      cl: i === 1 ? 2.66 : 0.107 * (12 + 2.6),
      hingeDeg: i === 1 ? 4 : 0,
    }))
  );
  // The printed segment areas are rounded before summing.
  expect(Math.abs(cl - 1.936)).toBeLessThan(0.002);
});
