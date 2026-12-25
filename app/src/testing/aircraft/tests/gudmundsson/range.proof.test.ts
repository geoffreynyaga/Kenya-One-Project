import { passengerMilesPerLb } from "../../../../domain/flightPerformance";
import { electricRange } from "../../../../domain/crewedElectric";
import { batteryMassFraction } from "../../../../compute/uasSizing";
import {
  range,
  RangeNoSolutionError,
} from "../../../../containers/performance/range/rangeCompute";
import {
  densityAt,
  KNOT_TO_FPS,
  KNOT_TO_MPS,
  SEA_LEVEL_DENSITY_SLUG_FT3 as sea,
} from "../../../../domain/constants";
import { minimumDragSpeedKtas } from "../../../../domain/dragPolar";
import {
  dynamicPressure,
  raymerOswaldEfficiency,
} from "../../../../domain/missionUtils";
import { inducedFactor } from "../../../../drones/model/sizing";

const altitude = 10000;
const density = densityAt(altitude);
const speed = 135 / Math.sqrt(density / sea);

const baseSr22 = {
  cruiseSpeedKtas: speed,
  cruiseSfc: (15 * 6) / 150,
  propEfficiencyCruise: 0.85,
  cruisePowerFraction: 180 / 310,
  maxRatedPowerBhp: 310,
  cruiseAltitudeFt: altitude,
  mtowLb: 3200,
  wingAreaFt2: 145,
  cdMin: 0.025,
  inducedDragFactor: inducedFactor(10, raymerOswaldEfficiency(10)),
  taxiFraction: 1,
  climbFraction: 1,
  cruiseFraction: 2800 / 3200,
  clMax: 1.45,
  passengerCount: 4,
  designRangeKm: 1000,
};

describe("Range, endurance and electric sizing proofs (Gudmundsson, Chapter 20)", () => {
  const light = range({ ...baseSr22, cruiseSpeedKtas: 150 });
  const cruise = range(baseSr22);

  test("Example 20-1 tracks lift coefficient as fuel burns via range()", () => {
    expect(light.density).toBeCloseTo(0.001756, 6);
    expect(light.clInitial).toBeCloseTo(0.3921, 4);
    expect(Math.abs(light.clFinal - 0.3431)).toBeLessThan(0.0001);
  });

  test("Example 20-2 reduces airspeed while holding lift coefficient", () => {
    const final =
      150 * KNOT_TO_FPS * Math.sqrt(light.clFinal / light.clInitial);
    expect(final).toBeCloseTo(237, 0);
    expect(final / KNOT_TO_FPS).toBeCloseTo(140.3, 1);
  });

  test("Example 20-3 holds speed and lift coefficient as altitude increases", () => {
    const printedCl = Number(light.clInitial.toFixed(4));
    const final = Number(((density * light.clFinal) / printedCl).toFixed(6));
    expect(final).toBeCloseTo(0.001536, 6);
    expect(dynamicPressure(density, 150)).toBeCloseTo(56.3, 1);
    expect(dynamicPressure(final, 150)).toBeCloseTo(49.2, 1);
    expect(densityAt(14195)).toBeCloseTo(final, 6);
  });

  test("Example 20-4 checks electric battery endurance and range via batteryMassFraction()", () => {
    const powerW = (10000 / 550) * 746;
    const kt = 83;
    const battery = {
      specific_energy_wh_per_kg: 130,
      usable_fraction: 1,
      battery_efficiency: 1,
      controller_efficiency: 1,
      motor_efficiency: 1,
      propeller_efficiency: 1,
    };
    expect(powerW).toBeCloseTo(13564, 0);
    expect((100 * powerW) / 60000).toBeCloseTo(22.6, 1);
    for (const kg of [800, 1200]) {
      const lift_to_drag = (kg * 9.80665 * kt * KNOT_TO_MPS) / powerW;
      const perHour =
        kg *
        batteryMassFraction(
          {
            objective: "endurance",
            airspeed_kt: kt,
            endurance_h: 1,
            lift_to_drag,
          },
          battery
        );
      const perNm =
        kg *
        batteryMassFraction(
          { objective: "range", range_nm: 1, lift_to_drag },
          battery
        );
      expect(200 / perHour).toBeCloseTo(1.92, 2);
      expect(200 / perNm).toBeCloseTo(159, 0);
    }
  });

  test("Example 20-5 checks level-flight power feasibility and constant-speed/altitude range", () => {
    // Average power (150 BHP) cannot hold level flight at the 3,200 lb entry weight.
    expect(() =>
      range({ ...baseSr22, cruisePowerFraction: 150 / 310 })
    ).toThrow(RangeNoSolutionError);
    expect(speed * KNOT_TO_FPS).toBeCloseTo(265.2, 1);
    expect(cruise.ranges.speedAndAltitude.nm).toBeCloseTo(694, 0);
    expect(cruise.ranges.altitudeAndAttitude.nm).toBeCloseTo(702, 0);
    expect(cruise.ranges.speedAndAttitude.nm).toBeCloseTo(725.4, 1);
  });

  test("Example 20-6 finds best range at maximum L/D", () => {
    expect(cruise.liftToDragMax).toBeCloseTo(15.42, 2);
    expect(
      minimumDragSpeedKtas(
        baseSr22.mtowLb,
        density,
        baseSr22.wingAreaFt2,
        baseSr22.inducedDragFactor,
        baseSr22.cdMin
      )
    ).toBeCloseTo(107, 0);
    // Delta (-0.6 nm / -0.06%): book rounds L/D to 15.42 and uses 6,076 ft/nm.
    expect(Math.abs(cruise.ranges.bestLiftToDrag.nm - 951)).toBeLessThan(1);
  });

  test("Example 20-10 computes endurance using the constant-altitude integral", () => {
    expect(cruise.enduranceHours).toBeCloseTo(4.42, 2);
  });

  test("Example 20-11 carries taxi and climb fuel fractions into cruise entry weight", () => {
    const mtowLb = 3400;
    const taxiFraction = 1 - 10 / mtowLb;
    const climbFraction =
      1 - (15 * 6 * (15000 / 1000 / 60)) / (mtowLb * taxiFraction);
    const segment = range({
      ...baseSr22,
      mtowLb,
      taxiFraction,
      climbFraction,
      cruiseAltitudeFt: 15000,
      cruisePowerFraction: 210 / 310,
    });
    expect(taxiFraction).toBeCloseTo(0.9971, 4);
    expect(Math.floor(climbFraction * 10000)).toBe(9933);
    expect(segment.initialWeightLb).toBeCloseTo(3367.5, 1);
    expect(Math.trunc(segment.initialWeightLb)).toBe(3367);
  });

  test("Example 20-12 isolates cruise burn from the total fuel budget", () => {
    const taxiFraction = 0.9971;
    const climbFraction = 0.9933;
    const cruiseFraction =
      (1 - 0.15) / (taxiFraction * climbFraction * 0.998 * 0.999);
    const segment = range({
      ...baseSr22,
      mtowLb: 3400,
      taxiFraction,
      climbFraction,
      cruiseFraction,
      cruiseAltitudeFt: 15000,
      cruisePowerFraction: 210 / 310,
    });
    expect(cruiseFraction).toBeCloseTo(0.8608, 4);
    expect(Math.trunc(segment.initialWeightLb) * cruiseFraction).toBeCloseTo(
      2898,
      0
    );
    expect(segment.initialWeightLb - segment.finalWeightLb).toBeCloseTo(469, 0);
  });
});

it("Example 20-9 uses statute passenger miles per pound", () => {
  // The book truncates 7.917 to 7.91 after rounding the specific range.
  expect(passengerMilesPerLb(4, 1.72)).toBeCloseTo(7.917, 3);
  expect(passengerMilesPerLb(4, 10.3 / 6)).toBeCloseTo(7.9, 2);
});

it("Example 20-4 carries crewed battery mass through stall and power constraints to cruise", () => {
  const x = {
    emptyKg: 430,
    payloadKg: 170,
    batteryKg: 200,
    specificWhKg: 130,
    usableFraction: 1,
    drivetrainEfficiency: 1,
    continuousKw: 20,
    stallKcas: 45,
    clMax: 1.6,
    speedKtas: 83,
    shaftPowerFtLbS: 10000,
  };
  const r = electricRange(x);
  expect(r?.mtowKg).toBe(800);
  expect(r?.minWingAreaFt2).toBeCloseTo(160.8, 0);
  expect(r?.enduranceH).toBeCloseTo(1.92, 2);
  expect(r?.rangeNm).toBeCloseTo(159, 0);
  expect(
    electricRange({ ...x, usableFraction: 0.8, drivetrainEfficiency: 0.9 })
      ?.rangeNm
  ).toBeCloseTo(r!.rangeNm * 0.72, 8);
  expect(electricRange({ ...x, continuousKw: 10 })).toBeNull();
  expect(() => electricRange({ ...x, batteryKg: 0 })).toThrow();
});
