import { describe, expect, it } from "vitest";

import { AERO_CLASSES } from "../aeroClasses";
import {
  AIRCRAFT_TYPE_CATALOG,
  AIRCRAFT_TYPE_VALUES,
  EMPTY_WEIGHT_CONSTANTS,
  getEmptyWeightConstants,
} from "../aircraftTypes";
import { AirfoilNotFoundError, getAirfoil, listAirfoils } from "../airfoils";
import { RUDDER_REFERENCE_CATALOG } from "../rudderReferences";
import { ENGINE_CATALOG } from "../srefEngines";
import { STALL_LIMITS } from "../stallLimits";

describe("aircraft type catalogue and Raymer Table 3.1 constants", () => {
  it("covers all 16 supported aircraft categories with matching constants", () => {
    expect(AIRCRAFT_TYPE_CATALOG).toHaveLength(16);
    expect(AIRCRAFT_TYPE_CATALOG.map((item) => item.value)).toEqual(
      AIRCRAFT_TYPE_VALUES
    );
    expect(getEmptyWeightConstants("GA_Single")).toEqual({ a: 2.36, c: -0.18 });
    expect(getEmptyWeightConstants("GA_Twin")).toEqual({ a: 1.51, c: -0.1 });
    expect(getEmptyWeightConstants("UAV_Tac_Recce_or_UCAV")).toEqual({
      a: 1.67,
      c: -0.16,
    });
    expect(getEmptyWeightConstants("UAV_High_Altitude")).toEqual({
      a: 2.75,
      c: -0.18,
    });
    expect(getEmptyWeightConstants("UAV_Small")).toEqual({ a: 0.97, c: -0.06 });
    expect(getEmptyWeightConstants("Unknown")).toBeNull();
  });

  it("has positive A and negative C exponents for every Raymer row", () => {
    Object.values(EMPTY_WEIGHT_CONSTANTS).forEach(({ a, c }) => {
      expect(a).toBeGreaterThan(0);
      expect(c).toBeLessThan(0);
    });
  });
});

describe("engine reference catalogue", () => {
  it("covers piston, turboprop, and turbofan families with unique numbers", () => {
    expect(ENGINE_CATALOG).toHaveLength(29);
    const numbers = ENGINE_CATALOG.map((engine) => engine.number);
    expect(new Set(numbers).size).toBe(numbers.length);

    const types = new Set(ENGINE_CATALOG.map((engine) => engine.engine_type));
    expect(types).toEqual(new Set(["piston", "turboprop", "turbofan"]));

    const turbofans = ENGINE_CATALOG.filter(
      (engine) => engine.engine_type === "turbofan"
    );
    expect(turbofans.length).toBeGreaterThan(0);
    expect(turbofans.every((engine) => (engine.thrust_lbf ?? 0) > 0)).toBe(true);
    expect(turbofans.every((engine) => engine.hp === 0)).toBe(true);
  });
});

describe("wind-tunnel airfoil catalogue", () => {
  it("lists only sourced sections without duplicating generated coordinates", () => {
    const rows = listAirfoils();
    expect(rows.length).toBeGreaterThan(0);
    rows.forEach((row) => {
      expect(row.source).toBeTruthy();
      expect("coordinates" in row).toBe(false);
      const reynolds = row.reynolds.map((r) => r.reynolds);
      expect(reynolds).toEqual([...reynolds].sort((a, b) => a - b));
      row.reynolds.forEach((r) => {
        expect(r.reynolds).toBeGreaterThan(0);
        expect(r.cl_max).toBeGreaterThan(0);
        expect(r.cl_max).toBeLessThan(3);
      });
    });
  });

  it("normalizes common designation formats and preserves caveats", () => {
    for (const input of ["4412", "naca-4412", "NACA 4412", " 4412 "]) {
      const section = getAirfoil(input);
      expect(section.designation).toBe("4412");
      expect(section.name).toBe("NACA 4412");
      expect(section.source).toContain("NACA R-824");
      expect(section.warnings.some((w) => w.includes("decimal slip"))).toBe(true);
    }
  });

  it("throws AirfoilNotFoundError for uncatalogued designations", () => {
    for (const input of ["", "0012", "nonsense", "63-412"]) {
      expect(() => getAirfoil(input)).toThrow(AirfoilNotFoundError);
      expect(() => getAirfoil(input)).toThrow("generated from the designation");
    }
  });
});

describe("aerodynamic class reference table (Gudmundsson Table 3-1)", () => {
  it("has all 13 rows with unique values and physical invariants", () => {
    expect(AERO_CLASSES).toHaveLength(13);
    const values = AERO_CLASSES.map((row) => row.value);
    expect(new Set(values).size).toBe(13);

    const byValue = Object.fromEntries(AERO_CLASSES.map((r) => [r.value, r]));
    expect([byValue.ga_trainer.cd_min_low, byValue.ga_trainer.cd_min_high]).toEqual([
      0.03, 0.035,
    ]);
    expect([
      byValue.ga_single_fixed_gear.cd_takeoff_low,
      byValue.ga_single_fixed_gear.cd_takeoff_high,
    ]).toEqual([0.038, 0.045]);

    const withoutFlaps = AERO_CLASSES.filter((row) =>
      row.comment.includes("no flaps")
    );
    expect(withoutFlaps.map((r) => r.value)).toEqual(["biplane"]);
    expect(withoutFlaps[0].cl_takeoff).toBe(0.4);

    AERO_CLASSES.forEach((row) => {
      expect(row.cd_min_low).toBeGreaterThan(0);
      expect(row.cd_min_low).toBeLessThanOrEqual(row.cd_min_high);
      expect(row.cd_takeoff_low).toBeGreaterThanOrEqual(row.cd_min_low);
      expect(row.cd_takeoff_high).toBeGreaterThanOrEqual(row.cd_min_high);
      expect(row.cl_takeoff).toBeGreaterThan(0);
      expect(row.cl_takeoff).toBeLessThanOrEqual(0.8);
    });
  });
});

describe("certification stall limits", () => {
  it("pins key regulatory values and ordering invariants", () => {
    const byValue = Object.fromEntries(STALL_LIMITS.map((r) => [r.value, r]));
    expect(Object.keys(byValue)).toHaveLength(STALL_LIMITS.length);

    expect(byValue.ultralight.limit_kcas).toBe(24.0);
    expect(byValue.light_sport.limit_kcas).toBe(45.0);
    expect(byValue.light_sport.speed).toBe("VS1");
    expect(byValue.far23_single.limit_kcas).toBe(61.0);
    expect(byValue.far23_single.speed).toBe("VS0");
    expect(byValue.far23_light_twin.limit_kcas).toBe(61.0);
    expect(byValue.far23_amendment_64.limit_kcas).toBeNull();
    expect(byValue.far23_amendment_64.derived_kcas).toBe(61.0);
    expect(byValue.far25_transport.derived_kcas).toBe(107.0);
    expect(byValue.uas_part_107.limit_kcas).toBeNull();
    expect(byValue.uas_part_107.derived_kcas).toBeNull();

    const numeric = STALL_LIMITS.filter((r) => r.limit_kcas !== null).map(
      (r) => r.limit_kcas as number
    );
    expect(numeric).toEqual([...numeric].sort((a, b) => a - b));

    const firstUnbounded = STALL_LIMITS.findIndex((r) => r.limit_kcas === null);
    expect(
      STALL_LIMITS.slice(firstUnbounded).every((r) => r.limit_kcas === null)
    ).toBe(true);

    STALL_LIMITS.forEach((row) => {
      expect(row.citation.startsWith("14 CFR")).toBe(true);
      expect(row.note.length).toBeLessThanOrEqual(120);
      expect(row.derived_basis.length).toBeLessThanOrEqual(120);
      if (row.limit_kcas !== null) {
        expect(row.derived_kcas).toBeNull();
        expect(row.derived_basis).toBe("");
      }
      if (row.derived_kcas !== null) {
        expect(row.derived_basis.length).toBeGreaterThan(0);
      }
    });
  });
});

describe("rudder reference catalogue (Sadraey Table 12.20)", () => {
  it("contains source metadata, 11 verified rows, and 3 omitted rows", () => {
    expect(RUDDER_REFERENCE_CATALOG.source.table).toBe("Table 12.20");
    expect(RUDDER_REFERENCE_CATALOG.rows).toHaveLength(11);
    expect(RUDDER_REFERENCE_CATALOG.omitted_rows).toHaveLength(3);

    const ids = RUDDER_REFERENCE_CATALOG.rows.map((row) => row.value);
    expect(new Set(ids).size).toBe(11);
    RUDDER_REFERENCE_CATALOG.rows.forEach((row) => {
      expect(row.mtow_kg).toBeGreaterThan(0);
      expect(row.rudder_area_ratio).toBeGreaterThan(0);
      expect(row.rudder_area_ratio).toBeLessThan(1);
      expect(row.rudder_chord_ratio).toBeGreaterThan(0);
      expect(row.rudder_chord_ratio).toBeLessThan(1);
    });
  });
});
