import { describe, expect, it } from "vitest";

import { MtowSizingError } from "../../api/mtowSizing";
import { getEmptyWeightConstants } from "../../data/aircraftTypes";
import { calculateMtowSizing } from "../mtowSizing";

describe("calculateMtowSizing parity with Python Try_GA_Sizing", () => {
  it("solves independently of the requested plot range and emits a range warning", () => {
    const result = calculateMtowSizing({
      yAxisLimits: [3000, 6000],
      xAxisLimits: [3000, 6000],
      aircraft_type: "GA_Single",
      altitude: 10000,
      pax: 3,
      propellerEfficiency: 0.78,
      range: 1200,
      aspectRatio: 7.8,
      crew: 1,
    });

    expect(result.Status).toBe("Success");
    expect(result.cruiseFraction).toBeCloseTo(0.9245599454856899, 12);

    const methods = [
      ["raymer", result.raymerIntersect?.[0]],
      ["gudmundsson", result.gudmundssonIntersect?.[0]],
      ["roskam", result.roskamIntersect?.[0]],
      ["sadraey", result.sadraeyIntersect?.[0]],
    ] as const;

    const usefulLoad = 3 * 180 + 3 * 50 + 1 * 200;
    for (const [method, mtow] of methods) {
      expect(mtow).toBeDefined();
      expect(Number.isFinite(mtow)).toBe(true);
      expect(mtow!).toBeGreaterThan(2700);
      expect(mtow!).toBeLessThan(3000);

      const emptyFraction = result.emptyWeightFraction![method];
      const fuelFraction = result.fuelFraction![method];
      expect(emptyFraction).toBeGreaterThan(0.55);
      expect(emptyFraction).toBeLessThan(0.75);
      expect(fuelFraction).toBeGreaterThan(0.05);
      expect(fuelFraction).toBeLessThan(0.25);
      expect(
        Math.abs((emptyFraction + fuelFraction) * mtow! + usefulLoad - mtow!)
      ).toBeLessThan(1e-6);
    }

    expect(result.finalMTOW).toBeGreaterThan(2800);
    expect(result.finalMTOW).toBeLessThan(2900);
    expect(result.suggestedAxisLimits).toEqual([2000, 4000]);
    expect(result.wtoGuess).toHaveLength(401);
    expect(result.wtoGuess?.[0]).toBe(2000);
    expect(result.wtoGuess?.[400]).toBe(4000);

    expect(result.warnings).toEqual([
      {
        code: "MTOW_OUTSIDE_REQUESTED_RANGE",
        field: "xAxisLimits",
        message:
          "Calculated MTOW is below the requested 3,000 lbf minimum. " +
          "The suggested sweep is 2,000–4,000 lbf.",
        requestedAxisLimits: [3000, 6000],
        suggestedAxisLimits: [2000, 4000],
      },
    ]);
  });

  it("uses the Raymer UAV empty-weight constants when sized through MTOW", () => {
    for (const aircraftType of [
      "UAV_Tac_Recce_or_UCAV",
      "UAV_High_Altitude",
      "UAV_Small",
    ]) {
      const result = calculateMtowSizing({
        yAxisLimits: [2000, 6000],
        xAxisLimits: [2000, 6000],
        aircraft_type: aircraftType,
        altitude: 10000,
        pax: 3,
        propellerEfficiency: 0.78,
        range: 1200,
        aspectRatio: 7.8,
        crew: 1,
      });

      const constants = getEmptyWeightConstants(aircraftType)!;
      const raymerMtow = result.raymerIntersect![0];
      expect(result.emptyWeightFraction!.raymer).toBeCloseTo(
        constants.a * raymerMtow ** constants.c,
        12
      );
    }
  });

  it("raises actionable field errors via MtowSizingError on invalid inputs", () => {
    let caught: unknown;
    try {
      calculateMtowSizing({
        yAxisLimits: [2000, 4000],
        xAxisLimits: [4000, 2000],
        aircraft_type: "GA_Single",
        altitude: -1,
        pax: -1,
        propellerEfficiency: 1.2,
        range: 0,
        aspectRatio: 0,
        crew: 0,
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MtowSizingError);
    const err = caught as MtowSizingError;
    expect(err.message).toBe(
      "Check the highlighted sizing inputs and try again."
    );
    expect(err.fieldErrors).toEqual({
      altitude: "Altitude cannot be negative.",
      pax: "Passenger count cannot be negative.",
      propellerEfficiency:
        "Propeller efficiency must be greater than 0 and no more than 1.",
      range: "Design range must be greater than 0 km.",
      aspectRatio: "Aspect ratio must be greater than 0.",
      crew: "At least one crew member is required.",
    });
  });

  it("explains when no physical MTOW solution exists", () => {
    expect(() =>
      calculateMtowSizing({
        yAxisLimits: [2000, 4000],
        xAxisLimits: [2000, 4000],
        aircraft_type: "GA_Single",
        altitude: 10000,
        pax: 3,
        propellerEfficiency: 0.5,
        range: 1_000_000,
        aspectRatio: 7.8,
        crew: 1,
      })
    ).toThrow(
      "No physical MTOW solution was found for these inputs. Reduce the design range or review the propeller efficiency and payload."
    );
  });

  it("rejects unknown aircraft categories", () => {
    expect(() =>
      calculateMtowSizing({
        yAxisLimits: [2000, 4000],
        xAxisLimits: [2000, 4000],
        aircraft_type: "Unknown",
        altitude: 10000,
        pax: 3,
        propellerEfficiency: 0.78,
        range: 1200,
        aspectRatio: 7.8,
        crew: 1,
      })
    ).toThrow(MtowSizingError);
  });
});
