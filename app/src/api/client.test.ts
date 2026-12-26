import { afterEach, describe, expect, it, vi } from "vitest";

import { WORKBOOK_COST_INPUTS } from "../compute/tests/costAnalysisFixture";
import { WORKBOOK_SREF_INPUTS } from "../compute/tests/srefSizingFixture";
import {
  CalculationClient,
  getCalculationClient,
  setCalculationClient,
} from "./client";
import { localCalculationClient } from "./localCalculationClient";

const OPERATIONS: (keyof CalculationClient)[] = [
  "sectionAnalysis",
  "liftingLine",
  "bladeElements",
  "srefSizing",
  "srefEngines",
  "costAnalysis",
  "mtowSizing",
  "uasSizing",
  "airfoilCatalog",
  "aircraftTypes",
  "aeroClasses",
  "stallLimits",
  "rudderReferences",
  "airfoil",
];

afterEach(() => {
  setCalculationClient(null);
  vi.restoreAllMocks();
});

describe("calculation client", () => {
  it("runs locally by default until something replaces it", () => {
    expect(getCalculationClient()).toBe(localCalculationClient);
  });

  it("implements every operation locally", () => {
    OPERATIONS.forEach((operation) =>
      expect(typeof localCalculationClient[operation]).toBe("function")
    );
  });

  it("executes sheet operations locally without calling fetch", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const client = getCalculationClient();

    const [
      engines,
      airfoils,
      airfoil4412,
      aircraftTypes,
      aeroClasses,
      stallLimits,
      rudderRefs,
      costs,
      sref,
      mtow,
      uas,
    ] = await Promise.all([
      client.srefEngines(),
      client.airfoilCatalog(),
      client.airfoil("4412"),
      client.aircraftTypes(),
      client.aeroClasses(),
      client.stallLimits(),
      client.rudderReferences(),
      client.costAnalysis(WORKBOOK_COST_INPUTS),
      client.srefSizing(WORKBOOK_SREF_INPUTS),
      client.mtowSizing({
        yAxisLimits: [3000, 6000],
        xAxisLimits: [3000, 6000],
        aircraft_type: "GA_Single",
        altitude: 10000,
        pax: 3,
        propellerEfficiency: 0.78,
        range: 1200,
        aspectRatio: 7.8,
        crew: 1,
        ldMax: 13,
      }),
      client.uasSizing({
        fixed_weights: { payload_lb: 100, avionics_lb: 0, other_lb: 0 },
        fractions: { structure: 0.25, subsystems: 0.05 },
        propulsion: {
          type: "reciprocating",
          aircraft_power_to_weight: 0.05,
          powerplant_power_to_weight: 1.0,
        },
        energy: {
          mission: {
            objective: "endurance",
            endurance_h: 24,
            airspeed_kt: 90,
            lift_to_drag: 15,
          },
          fuel: { bsfc_lb_per_hp_h: 1.0, propeller_efficiency: 0.6 },
        },
      }),
    ]);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(engines.length).toBeGreaterThan(0);
    expect(airfoils.length).toBeGreaterThan(0);
    expect(airfoil4412.designation).toBe("4412");
    expect(aircraftTypes).toHaveLength(16);
    expect(aeroClasses).toHaveLength(13);
    expect(stallLimits.length).toBeGreaterThan(0);
    expect(rudderRefs.rows).toHaveLength(11);
    expect(costs.development.breakdown.minimum_selling_price).toBeGreaterThan(
      0
    );
    expect(sref.curves).toHaveLength(19);
    expect(mtow.Status).toBe("Success");
    expect(mtow.finalMTOW).toBeGreaterThan(2800);
    expect(uas.weights.takeoff_lb).toBeGreaterThan(700);
  });

  it("swaps the implementation without touching a sheet", async () => {
    const stub = {
      ...localCalculationClient,
      srefEngines: async () => [],
    } satisfies CalculationClient;

    setCalculationClient(stub);

    expect(getCalculationClient()).toBe(stub);
    await expect(getCalculationClient().srefEngines()).resolves.toEqual([]);
  });

  it("restores the local client when the override is cleared", () => {
    setCalculationClient({ ...localCalculationClient });
    setCalculationClient(null);

    expect(getCalculationClient()).toBe(localCalculationClient);
  });
});
