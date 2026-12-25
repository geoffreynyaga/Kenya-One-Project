import {
  cgPercentMac,
  fixedFractionMtow,
  rankAlternatives,
} from "../../../../domain/aircraftSizing";
import { createStore } from "jotai/vanilla";
import {
  completeGeometry,
  weightsBreakdown,
  type WeightsCarried,
  type WeightsSeeded,
} from "../../../../containers/detailedWeights/weightsCompute";
import {
  selectSheet,
  wingStructure,
} from "../../../../containers/wingAndAirfoil/structureCompute";
import {
  emptyWeightFractionAtom,
  emptyWeightLbAtom,
  fuelFractionAtom,
  fuelWeightLbAtom,
  mtowLbAtom,
} from "../../../../domain/atoms";
import {
  FT2_PER_M2,
  KG_PER_LB,
  M_PER_FT,
  SEA_LEVEL_DENSITY_SLUG_FT3,
} from "../../../../domain/constants";
import { dynamicPressure } from "../../../../domain/missionUtils";
import { balance, type Part } from "../../../../drones/model/equipment";

describe("Weight and wing structure proofs (Gudmundsson, Chapter 6)", () => {
  test("Example 6-1 reconstructs the reference aircraft from its weight fractions (p. 137)", () => {
    const gross = 1600;
    const empty = 1100 / gross;
    const fuel = (35 * 6) / gross;
    expect(empty).toBe(0.6875);
    expect(fuel).toBe(0.13125);
    const store = createStore();
    store.set(mtowLbAtom, gross);
    store.set(emptyWeightFractionAtom, empty);
    store.set(fuelFractionAtom, fuel);
    expect(gross - store.get(emptyWeightLbAtom)).toBe(500);
    expect(store.get(fuelWeightLbAtom)).toBe(210);
  });

  test("Example 6-3 estimates Raymer GA wing weight via weightsBreakdown (p. 145)", () => {
    const q = dynamicPressure(SEA_LEVEL_DENSITY_SLUG_FT3, 120);
    expect(q).toBeCloseTo(48.8, 1);
    const spanFt = Math.sqrt(16 * 130);
    const meanChordFt = 130 / spanFt;
    const rootChordFt = (2 * meanChordFt) / 1.5;
    const carried: WeightsCarried = {
      mtowLb: 1320,
      aircraftType: "general_aviation_single_engine",
      fuselageOverallLengthM: 6,
      initialEmptyWeightLb: 900,
      fuelWeightLb: 100,
      fuelGallons: 16.7,
      payloadLb: 20,
      passengersLb: 150,
      crewLb: 150,
      passengerCount: 1,
      crewCount: 1,
      wingAreaM2: 130 / FT2_PER_M2,
      aspectRatio: 16,
      seaLevelDensity: SEA_LEVEL_DENSITY_SLUG_FT3,
      taperRatio: 0.5,
      wingSpanM: spanFt * M_PER_FT,
      meanChordM: meanChordFt * M_PER_FT,
      rootChordM: rootChordFt * M_PER_FT,
      sweepQuarterDeg: 0,
      sweepHalfDeg: 0,
      thicknessToChord: 0.16,
      ultimateLoadFactor: 1.5 * 4,
      landingLoadFactor: 3,
    };
    const seeded: WeightsSeeded = {
      cruiseDynamicPressure: q,
      takeoffSpeedKt: 55,
      takeoffEngineAllowanceLb: 200,
      horizontalTailAreaM2: 21.19 / FT2_PER_M2,
      horizontalTailAspectRatio: 4,
      horizontalTailSweepDeg: 0,
      horizontalTailTaperRatio: 1,
      horizontalTailArmM: 13.6 * M_PER_FT,
      horizontalTailChordM: 2.3 * M_PER_FT,
      horizontalTailThicknessM: 0.23 * M_PER_FT,
      tailMomentArmM: 13.6 * M_PER_FT,
      elevatorReferenceM: 13.6 * M_PER_FT,
      verticalTailAreaM2: 8.72 / FT2_PER_M2,
      verticalTailAspectRatio: 2,
      verticalTailSweepDeg: 0,
      verticalTailThicknessRatio: 0.1,
      verticalTailTaperRatio: 1,
    };
    const geometry = completeGeometry(
      {
        sFusM2: 12,
        deltaP: 0,
        vPressurisedFt3: 0,
        dFsFt: 4,
        wFuselageFt: 3.5,
        lMainGearIn: 30,
        lNoseGearIn: 24,
        wEngineLb: 180,
        nEngines: 1,
        nTanks: 2,
        leDistanceM: 2,
        nIntegralTanks: 0,
        integralTankFraction: 0,
      },
      carried
    );
    const result = weightsBreakdown({
      carried,
      seeded,
      geometry,
      arms: {} as Parameters<typeof weightsBreakdown>[0]["arms"],
      loadArms: { fuel: 0, oil: 0, passengers: 0, payload: 0, crew: 0 },
      oilWeightLb: 10,
    });
    const wing = result.rows.find((row) => row.key === "wing");
    expect(wing?.methods.raymer).toBeCloseTo(273, 0);
  });

  test("Example 6-4 sizes the primary wing structure via wingStructure (pp. 152–154)", () => {
    // Wing Structural converts metres back to feet using 3.28 ft/m.
    const ftPerM = 3.28;
    const spanFt = Math.sqrt(16 * 130);
    const avgChordFt = spanFt / 16;
    const rootChordFt = (2 * avgChordFt) / 1.5;
    const mgcFt = ((2 / 3) * rootChordFt * (1 + 0.5 + 0.25)) / 1.5;
    const yMgcFt = (spanFt / 6) * ((1 + 1) / 1.5);
    const result = wingStructure({
      sectionMomentCoefficient: -0.1,
      wingAreaFt2: 130,
      designWeightLbf: 1320,
      ultimateShearStressPsi: 38000,
      ultimateCompressiveStressPsi: 44000,
      rearSparChordFraction: 0.7,
      aluminiumDensityLbfIn3: 0.1,
      skinThicknessIn: 0.02,
      skinThicknessTipIn: 0.02,
      webThicknessIn: 0.025,
      webThicknessTipIn: 0.02,
      taperRatio: 0.5,
      spanM: spanFt / ftPerM,
      meanChordM: mgcFt / ftPerM,
      rootChordM: rootChordFt / ftPerM,
      yMgcM: yMgcFt / ftPerM,
      aspectRatio: 16,
      thicknessToChord: 0.16,
      seaLevelDensity: SEA_LEVEL_DENSITY_SLUG_FT3,
      ultimateLoadFactor: 6,
      diveSpeedKcas: 150,
    });
    expect(result.cellLengthFt).toBeCloseTo(2.66, 2);
    expect(result.structuralDepthFt).toBeCloseTo(0.6081, 4);
    expect(result.cellAreaFt2).toBeCloseTo(1.079, 3);
    expect(result.cellArcLengthFt).toBeCloseTo(5.36, 2);
    expect(result.cellArcLengthTipFt).toBeCloseTo(2.68, 2);
    expect(result.torsionLbf).toBeCloseTo(-1465, 0);
    // Delta (+0.000289 in): published Step 4 prints 0.0012 in, but the
    // printed expression evaluates to 0.001489 in; both select the 0.020 in sheet.
    expect(result.requiredSkinThicknessIn).toBeCloseTo(0.001489, 5);
    expect(selectSheet(result.requiredSkinThicknessIn)).toBe(0.02);
    expect(result.skinWeightLbf).toBeCloseTo(26.4, 1);
    expect(result.shearForceLbf).toBe(3960);
    expect(result.requiredWebThicknessIn).toBeCloseTo(0.0214, 4);
    expect(selectSheet(result.requiredWebThicknessIn)).toBe(0.025);
    expect(result.requiredWebThicknessTipIn).toBeCloseTo(0.0032, 4);
    expect(result.webWeightLbf).toBeCloseTo(3.37, 2);
    expect(result.bendingForceLbf).toBeCloseTo(66000, -1);
    expect(result.requiredCapAreaIn2).toBeCloseTo(1.5, 2);
    expect(result.requiredCapAreaTipIn2).toBeCloseTo(0.075, 3);
    expect(result.capWeightLbf).toBeCloseTo(43.1, 1);
    expect(result.ribCount).toBe(17);
    expect(result.ribWeightLbf).toBeCloseTo(3.3, 2);
    expect(result.wingWeightLbf).toBeCloseTo(152, 0);
  });

  function bonanzaAtAr(ar: number) {
    const ftPerM = 3.28;
    const lambda = 0.538;
    const spanFt = Math.sqrt(ar * 181);
    const rootFt = (2 * (181 / spanFt)) / (1 + lambda);
    const mgcFt =
      ((2 / 3) * rootFt * (1 + lambda + lambda ** 2)) / (1 + lambda);
    const yMgcFt = (spanFt / 6) * ((1 + 2 * lambda) / (1 + lambda));
    return wingStructure({
      sectionMomentCoefficient: 0,
      wingAreaFt2: 181,
      designWeightLbf: 3600,
      ultimateShearStressPsi: 38000,
      ultimateCompressiveStressPsi: 65000,
      rearSparChordFraction: 0.7,
      aluminiumDensityLbfIn3: 0.1,
      skinThicknessIn: 0.02,
      skinThicknessTipIn: 0.02,
      webThicknessIn: 0.025,
      webThicknessTipIn: 0.02,
      taperRatio: lambda,
      spanM: spanFt / ftPerM,
      meanChordM: mgcFt / ftPerM,
      rootChordM: rootFt / ftPerM,
      yMgcM: yMgcFt / ftPerM,
      aspectRatio: ar,
      thicknessToChord: 0.165,
      seaLevelDensity: SEA_LEVEL_DENSITY_SLUG_FT3,
      ultimateLoadFactor: 6.6,
      diveSpeedKcas: 150,
    });
  }

  test("Example 6-5 sizes the Bonanza A36 spar caps and moment of inertia (pp. 157–158)", () => {
    const result = bonanzaAtAr(6.2);
    expect(result.maxBendingMomentLbf).toBeCloseTo(89530, -1);
    expect(result.sparCapAreaIn2).toBeCloseTo(1.5, 3);
    expect(result.secondMomentFt4).toBeCloseTo(0.004394, 5);
    expect(result.secondMomentFt4 * 12 ** 4).toBeCloseTo(91.1, 1);
    expect(result.sparCapWeightLbf).toBeCloseTo(66.3, 1);
  });

  test("Example 6-6 scales Bonanza bending moment and spar-cap weight from AR 6.2 to 10 (p. 160)", () => {
    const base = bonanzaAtAr(6.2);
    const stretched = bonanzaAtAr(10);
    expect(
      stretched.maxBendingMomentLbf / base.maxBendingMomentLbf
    ).toBeCloseTo(Math.sqrt(10 / 6.2), 10);
    expect(stretched.maxBendingMomentLbf).toBeCloseTo(113703, -1);
    expect(stretched.sparCapWeightLbf / base.sparCapWeightLbf).toBeCloseTo(
      (10 / 6.2) ** 1.5,
      10
    );
    expect(stretched.sparCapWeightLbf).toBeCloseTo(135.9, 1);
    expect(
      2247 + (stretched.sparCapWeightLbf - base.sparCapWeightLbf)
    ).toBeCloseTo(2317, 0);
  });

  type Load = [lb: number, xFt: number, yFt: number, zFt: number];
  function balanceFt(loads: Load[]) {
    const parts: Part[] = loads.map(([weight, x, y, z], index) => ({
      id: String(index),
      name: "Point load",
      group: "Loads",
      kind: "cargo",
      kg: weight * KG_PER_LB,
      point: [x * M_PER_FT, y * M_PER_FT, z * M_PER_FT],
      sizeMm: null,
      propDiameterMm: null,
      provisional: false,
      invalid: false,
    }));
    const center = balance(parts);
    expect(center).not.toBeNull();
    return center!.map((m) => m / M_PER_FT);
  }

  test("Example 6-8 balances the seven point loads in Table 6-4 (p. 164)", () => {
    const loads: Load[] = [
      [3.25, 5, 3, 1],
      [7.5, 3.5, -2, 3],
      [2.5, 6.5, -2.5, -2],
      [1.25, 10, 3, -2.5],
      [5, 12, -3, 1.5],
      [2.5, 8, -1, -3.5],
      [2.5, 7.5, 4, -4],
    ];
    const weight = loads.reduce((sum, [lb]) => sum + lb, 0);
    expect(weight).toBe(24.5);
    const [x, y, z] = balanceFt(loads);
    expect(x).toBeCloseTo(6.939, 3);
    expect(y).toBeCloseTo(-0.622, 3);
    expect(z).toBeCloseTo(0.26, 3);
    expect(x * weight).toBeCloseTo(170, 1);
    expect(y * weight).toBeCloseTo(-15.25, 2);
    // Delta (0.005 ft·lb): unrounded value sits halfway between 6.37 and 6.38.
    expect(z * weight).toBeCloseTo(6.375, 3);
  });

  test("Example 6-9 applies the three simultaneous tolerance shifts (pp. 175–176)", () => {
    for (const [shift, moment, cg] of [
      [-1, 317, 5.764],
      [0, 375, 6.25],
      [1, 438, 6.738],
    ]) {
      const loads: Load[] = [
        [10, 2, 5],
        [20, 1, 3.5],
        [30, 2, 8.5],
      ].map(([w, d, x]) => [w + shift * d, x + shift * 0.5, 0, 0]);
      const [x] = balanceFt(loads);
      expect(x).toBeCloseTo(cg, 3);
      expect(x * (60 + 5 * shift)).toBeCloseTo(moment, 1);
    }
  });
});

it("Examples 6-2 and 6-7 scale the reference fractions and convert FS to percent MAC", () => {
  const design = {
    emptyFraction: 1100 / 1600,
    fuelFraction: 210 / 1600,
    occupantsLb: [180, 180, 180, 180, 180],
    baggageLb: 200,
    cargoLb: 0,
  };
  const scaled = fixedFractionMtow(design);
  expect(scaled.mtowLb).toBeCloseTo(6069, 0);
  expect(scaled.emptyLb).toBeCloseTo(4172, 0);
  expect(scaled.fuelLb).toBeCloseTo(797, 0);
  expect(cgPercentMac(191.3, 185, 6.32 * 12)).toBeCloseTo(8.31, 2);
  expect(() => fixedFractionMtow({ ...design, fuelFraction: 0.4 })).toThrow();
});
it("Example 3-2 ranks five engines with weighted power ratios", () => {
  const engines = [
    [125, 3500, 97, 0.48],
    [115, 4700, 120, 0.46],
    [135, 4250, 115, 0.47],
    [142, 4260, 105, 0.48],
    [126, 3950, 117, 0.47],
  ];
  const result = rankAlternatives(
    [1, 0.25, 0.1],
    engines.map(([lb, cost, hp, sfc], i) => ({
      name: String(i + 1),
      scores: [hp / lb, hp / cost, hp / sfc],
    }))
  );
  expect(result.map((x) => x.name)).toEqual(["2", "5", "3", "4", "1"]);
  expect(result[0].score).toBeCloseTo(27.137, 3);
});
