import {
  climbMinutes,
  ceilings,
  levelTurn,
  cruiseSpeedSchedule,
} from "../../../../domain/flightPerformance";
import {
  bestRateAt,
  climb,
} from "../../../../containers/performance/climb/climbCompute";
import { landingStallSpeedKcas } from "../../../../containers/performance/landing/landingCompute";
import {
  densityAt,
  FT_PER_NM,
  KNOT_TO_FPS as fps,
  SEA_LEVEL_DENSITY_SLUG_FT3 as sea,
} from "../../../../domain/constants";
import { minimumDragSpeedKtas } from "../../../../domain/dragPolar";
import {
  levelFlightDragLbf,
  solvePowerLimitedSpeedRange,
} from "../../../../domain/levelFlight";
import {
  dynamicPressure,
  raymerOswaldEfficiency,
  thrustToWeightLevelTurn,
} from "../../../../domain/missionUtils";
import { thrustFromPower } from "../../../../domain/propeller";
import { bestLiftToDrag, inducedFactor } from "../../../../drones/model/sizing";

// Gudmundsson (2013), Learjet 45XR & Cirrus SR22 (Chapters 18, 19, 21).
const weight = 20000;
const area = 311.6;
const cdMin = 0.02;
const k = Number(inducedFactor(7.33, 0.8294).toFixed(5));
const polar = {
  weightLb: weight,
  wingAreaFt2: area,
  cdMin,
  inducedDragFactor: k,
};
const high = densityAt(30000);
const bestLD = bestLiftToDrag(cdMin, k);
const bestSpeed = (density: number, lb = weight) =>
  minimumDragSpeedKtas(lb, density, area, k, cdMin);
const degrees = (radians: number) => (radians * 180) / Math.PI;

const sr22ClimbInputs = {
  mtowLb: 3400,
  wingAreaFt2: 144.9,
  aspectRatio: 10,
  oswaldEfficiency: raymerOswaldEfficiency(10),
  cdMin: 0.02541,
  maxRatedPowerBhp: 310,
  propEfficiencyClimb: 0.6,
  cruiseSpeedKtas: 170,
  stallSpeedKcas: 64,
  seaLevelDensity: sea,
  cruiseDensity: densityAt(10000),
  studyAltitudeFt: 10000,
  propellerDiameterFt: 76 / 12,
  propellerRpm: 2700,
};
const srK = inducedFactor(
  sr22ClimbInputs.aspectRatio,
  sr22ClimbInputs.oswaldEfficiency
);

describe("Climb proofs (Gudmundsson, Chapter 18)", () => {
  const thrust = 7000;
  const drag250 = levelFlightDragLbf(polar, sea, 250);
  const gradient = (thrust - drag250) / weight;
  const angle = Math.asin(thrust / weight - 1 / bestLD);
  const vx = bestSpeed(sea) * fps;

  it("Example 18-1 predicts vertical speed at 250 KCAS", () => {
    expect(dynamicPressure(sea, 250)).toBeCloseTo(211.7, 1);
    const vertical = 250 * fps * gradient;
    expect(vertical).toBeCloseTo(113.2, 1);
    expect(Number(vertical.toFixed(1)) * 60).toBe(6792);
  });

  it("Example 18-2 uses the small-angle approximation", () => {
    // Delta (-0.00005 / -0.02%): book rounds q to 211.7 psf before evaluating drag.
    expect(Math.abs(gradient - 0.2682)).toBeLessThan(0.0001);
    expect(degrees(gradient)).toBeCloseTo(15.4, 1);
  });

  it("Example 18-3 finds the maximum climb angle", () => {
    expect(degrees(angle)).toBeCloseTo(16.6, 1);
  });

  it("Example 18-4 finds the speed for maximum climb angle", () => {
    expect(vx).toBeCloseTo(295.5, 1);
    expect(vx / fps).toBeCloseTo(175, 0);
  });

  it("Example 18-5 combines the printed speed and angle", () => {
    const printedAngle = (Number(degrees(angle).toFixed(1)) * Math.PI) / 180;
    expect(60 * Number(vx.toFixed(1)) * Math.sin(printedAngle)).toBeCloseTo(
      5065,
      0
    );
  });

  it("Example 18-6 maximizes excess power over the jet polar", () => {
    const rounded = {
      ...polar,
      wingAreaFt2: weight / Number((weight / area).toFixed(1)),
    };
    const excess = (v: number) =>
      v * (thrust - levelFlightDragLbf(rounded, sea, v / fps));
    let best = 0;
    for (let i = 1; i <= 8000; i++) {
      const v = i / 10;
      if (!best || excess(v) > excess(best)) best = v;
    }
    expect(best).toBeCloseTo(568.2, 1);
    expect(best / fps).toBeCloseTo(337, 0);
  });

  it("Example 18-7 compares SR22 best-rate speeds at S-L and 10,000 ft via climb()", () => {
    const res = climb(sr22ClimbInputs);
    expect(srK).toBeCloseTo(0.04207, 5);
    expect(res.bestRateSpeedFps).toBeCloseTo(121.1, 1);
    expect(res.bestRateSpeedCruiseKtas * fps).toBeCloseTo(140.9, 1);
  });

  it("Example 18-8 computes SR22 propeller climb rate via climb() and bestRateAt()", () => {
    const res = climb(sr22ClimbInputs);
    const ld = bestLiftToDrag(sr22ClimbInputs.cdMin, srK);
    expect(ld).toBeCloseTo(15.29, 2);
    // Page 836 substitutes L/D = 15.6 (1,267 fpm), while the Example 18-7
    // polar gives L/D = 15.29 (1,257 fpm, -10 fpm / -0.8%).
    const book =
      60 *
      ((0.6 * 550 * 310) / 3400 -
        (Number(res.bestRateSpeedFps.toFixed(1)) * 1.1547) / 15.6);
    expect(book).toBeCloseTo(1267, 0);
    const difference = 60 * res.bestRateSpeedFps * 1.1547 * (1 / ld - 1 / 15.6);
    expect(bestRateAt(sr22ClimbInputs, 0.6, res.bestRateSpeedFps)).toBeCloseTo(
      book - difference,
      0
    );
  });
});

describe("Cruise proofs (Gudmundsson, Chapter 19)", () => {
  it("Example 19-1 compares simple and adjusted polars at CL = 0.5", () => {
    expect(k).toBe(0.05236);
    const speed = 400;
    const qs = dynamicPressure(high, speed) * area;
    const drag = (offset: number) =>
      levelFlightDragLbf(
        { ...polar, weightLb: 0.5 * qs, clAtMinimumDrag: offset },
        high,
        speed
      );
    expect(drag(0) / qs).toBeCloseTo(0.0331, 4);
    expect(drag(0.2) / qs).toBeCloseTo(0.0247, 4);
  });

  it("Example 19-2 splits cruise drag at 400 KTAS", () => {
    const density = 0.0008897;
    const qs = dynamicPressure(density, 400) * area;
    const cl = Number((weight / qs).toFixed(3));
    const drag = levelFlightDragLbf(
      { ...polar, weightLb: cl * qs },
      density,
      400
    );
    expect(weight / qs).toBeCloseTo(0.316, 3);
    expect(drag / qs).toBeCloseTo(0.02523, 5);
    expect(drag).toBeCloseTo(1594, 0);
  });

  it("Example 19-3 verifies both constant-thrust speed roots on simple and adjusted polars", () => {
    const density = 0.0008897;
    for (const [offset, minKtas, maxKtas] of [
      [0, 173.5, 472.3],
      [0.2, 154.9, 503.2],
    ]) {
      for (const speed of [minKtas, maxKtas]) {
        expect(
          levelFlightDragLbf(
            { ...polar, clAtMinimumDrag: offset },
            density,
            speed
          )
        ).toBeCloseTo(2000, -1);
      }
    }
  });

  it("Example 19-4 resolves the SR22 stall moment and power-on thrust", () => {
    const moment =
      dynamicPressure(sea, 70) * sr22ClimbInputs.wingAreaFt2 * 3.783 * -0.06;
    expect(moment).toBeCloseTo(-546, 0);
    expect(
      thrustFromPower(sr22ClimbInputs.maxRatedPowerBhp, 0.65, 70)
    ).toBeCloseTo(938, 0);
  });

  function peak(exponent: number, offset = 0) {
    let ratio = 0,
      cl = 0;
    for (let i = 1; i <= 15000; i++) {
      const lift = i / 10000;
      const v = Math.sqrt((2 * weight) / (high * area * lift)) / fps;
      const drag = levelFlightDragLbf(
        { ...polar, clAtMinimumDrag: offset },
        high,
        v
      );
      const value = (lift ** (exponent - 1) * weight) / drag;
      if (value > ratio) {
        ratio = value;
        cl = lift;
      }
    }
    return { ratio, cl };
  }

  it("Example 19-5 maximizes the endurance ratio", () => {
    expect(peak(1.5).ratio).toBeCloseTo(13.84, 2);
  });

  it("Example 19-6 finds minimum thrust at 30,000 ft", () => {
    const v = bestSpeed(high);
    expect(v).toBeCloseTo(286.2, 1);
    expect(levelFlightDragLbf(polar, high, v)).toBeCloseTo(1294, 0);
    expect(weight / peak(1, 0.2).ratio).toBeCloseTo(941.6, 1);
  });

  it("Example 19-7 maximizes lift to drag on both polars", () => {
    const simple = peak(1),
      adjusted = peak(1, 0.2);
    expect(simple.ratio).toBeCloseTo(15.45, 2);
    expect(simple.cl).toBeCloseTo(0.618, 4);
    expect(adjusted.ratio).toBeCloseTo(21.24, 2);
    expect(adjusted.cl).toBeCloseTo(0.65, 3);
  });

  it("Example 19-8 checks minimum-drag calibrated speeds at 15,000 and 20,000 lb", () => {
    const kcas = (lb: number) => bestSpeed(high, lb) * Math.sqrt(high / sea);
    expect(kcas(15000)).toBeCloseTo(152, 0);
    // Page 874 prints 177 KCAS (487.5 ft/s), conflicting with Example 19-6's 483.2 ft/s (175 KCAS).
    expect(kcas(20000)).toBeCloseTo(175, 0);
    expect(bestSpeed(high) * fps).toBeCloseTo(483.2, 1);
  });

  it("Example 19-9 maximizes the range ratio", () => {
    expect(peak(0.5).ratio).toBeCloseTo(22.4, 1);
  });

  it("Example 19-10 solves the SR22 level-flight speed at 55% power", () => {
    const weightLb = Math.sqrt(48274.421 / (4 * sr22ClimbInputs.cdMin * srK));
    expect(weightLb).toBeCloseTo(3360, 0);
    const envelope = solvePowerLimitedSpeedRange(
      {
        weightLb,
        wingAreaFt2: sr22ClimbInputs.wingAreaFt2,
        cdMin: sr22ClimbInputs.cdMin,
        inducedDragFactor: srK,
      },
      0.001546,
      0.85 * 550 * 0.55 * sr22ClimbInputs.maxRatedPowerBhp,
      70
    );
    expect(envelope.holdsHeight).toBe(true);
    expect(envelope.maxKtas).toBeCloseTo(167.9, 1);
  });

  it("Example 19-13 checks the 3.5g bank limit against thrustToWeightLevelTurn", () => {
    const n = 3.5;
    expect(degrees(Math.acos(1 / n))).toBeCloseTo(73.4, 1);
    for (const speedFps of [335.1, 912.4]) {
      expect(
        thrustToWeightLevelTurn(
          dynamicPressure(sea, speedFps / fps),
          cdMin,
          k,
          n,
          weight / area
        ) * weight
      ).toBeCloseTo(7000, -1);
    }
  });
});

describe("Descent and glide proofs (Gudmundsson, Chapter 21)", () => {
  it("Example 21-1 checks sink at the sample glide speed", () => {
    const drag = levelFlightDragLbf(polar, sea, 175);
    expect(drag).toBeCloseTo(1294, 0);
    expect((drag * 175 * fps) / weight).toBeCloseTo(19.1, 1);
    expect(((drag * 175 * fps) / weight) * 60).toBeCloseTo(1147, 0);
  });

  it("Example 21-2 checks the speed at a specified lift coefficient", () => {
    const cl = 0.4 + (5.5 * 5 * Math.PI) / 180;
    expect(cl).toBeCloseTo(0.88, 4);
    const v = landingStallSpeedKcas(
      3250 * Math.cos((5 * Math.PI) / 180),
      144.9,
      cl
    );
    expect(v).toBeCloseTo(86.6, 1);
  });

  it("Example 21-3 obtains the minimum descent angle from L/D", () => {
    expect(1 / bestLD).toBeCloseTo(0.0647, 4);
    expect(degrees(Math.atan(1 / bestLD))).toBeCloseTo(3.7, 1);
  });

  it("Example 21-4 distinguishes true and calibrated glide speeds", () => {
    expect(bestSpeed(high)).toBeCloseTo(286, 0);
    expect(bestSpeed(sea)).toBeCloseTo(175, 0);
    expect(bestSpeed(high) * Math.sqrt(high / sea)).toBeCloseTo(175, 0);
  });

  it("Example 21-5 carries the glide ratio through to distance", () => {
    expect(30000 * Number(bestLD.toFixed(2))).toBe(463500);
    expect((30000 * bestLD) / FT_PER_NM).toBeCloseTo(76.3, 1);
  });
});

it("Examples 18-9/10 integrate SR22 climb and distinguish absolute and service ceilings", () => {
  const climb = climbMinutes(
    [4000, 20000].map((altitudeFt) => ({
      altitudeFt,
      rocFpm: Math.round(1731 - 0.0674 * altitudeFt),
    }))
  );
  expect(climb.average).toBeCloseTo(17.4, 1);
  expect(climb.logarithmic).toBeCloseTo(19.9, 1);
  for (const [absolute, slope, service] of [
    [25666, 14.828, 24183],
    [23496, 16.807, 21815],
  ]) {
    const c = ceilings(
      [1200, 500, -50].map((rocFpm) => ({
        altitudeFt: absolute - slope * rocFpm,
        rocFpm,
      }))
    );
    expect(c.absoluteFt).toBeCloseTo(absolute, 0);
    expect(c.serviceFt).toBeCloseTo(service, 0);
  }
  const flat = [0, 5000, 10000].map((altitudeFt) => ({
    altitudeFt,
    rocFpm: 500,
  }));
  expect(climbMinutes(flat).logarithmic).toBe(20);
  expect(ceilings(flat).absoluteFt).toBeNull();
});
it("Example 19-11 accounts for cumulative climb burn and power at each altitude", () => {
  const points = [2000, 14000].map((h) => ({
    altitudeFt: h,
    burnLb: 6.2809e-8 * h * h + 0.0013875 * h + 0.90965,
    powerFtLbS: 0.85 * 550 * 310 * ((1.132 * densityAt(h)) / sea - 0.132),
  }));
  const rows = cruiseSpeedSchedule({
    initialLb: 3400,
    wingAreaFt2: 144.9,
    cdMin: 0.02541,
    inducedDragFactor: 0.04207,
    clMax: 1.45,
    points,
  });
  for (const [i, r] of rows.entries()) {
    expect(r.weightLb).toBeCloseTo(3400 - points[i].burnLb, 6);
    expect(
      levelFlightDragLbf(
        {
          weightLb: r.weightLb,
          wingAreaFt2: 144.9,
          cdMin: 0.02541,
          inducedDragFactor: 0.04207,
        },
        densityAt(r.altitudeFt),
        r.maxKtas!
      ) *
        r.maxKtas! *
        fps
    ).toBeCloseTo(points[i].powerFtLbS, 5);
  }
});
it("Example 19-12 completes a level 2g turn at 200 KTAS", () => {
  const t = levelTurn(200, 2);
  expect(t.bankDeg).toBeCloseTo(60, 8);
  expect(t.radiusFt).toBeCloseTo(2045, 0);
  expect(t.seconds).toBeCloseTo(38, 0);
});
