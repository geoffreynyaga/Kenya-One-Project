import { describe, expect, it } from "vitest";

import { CostCalculationError, calculateCosts } from "../costAnalysis";
import { WORKBOOK_COST_INPUTS } from "./costAnalysisFixture";

function expectClose(actual: number, expected: number) {
  const tolerance = Math.max(1e-8, Math.abs(expected) * 1e-12);
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
}

describe("calculateCosts workbook parity", () => {
  it("matches every cached workbook cost result to 1e-12 relative tolerance", () => {
    const result = calculateCosts(WORKBOOK_COST_INPUTS, { mode: "workbook" });
    expect(result.warnings).toHaveLength(2);
    const { development, break_even, financing, operating } = result;
    const { breakdown } = development;

    expectClose(development.engineering_hours, 36699.630655063665);
    expectClose(development.tooling_hours, 23174.417332022196);
    expectClose(development.manufacturing_hours, 39282.67314662316);
    expectClose(development.engineers_required, 31.85731827696499);
    expectClose(development.manufacturing_hours_per_aircraft, 39282.67314662316);

    expectClose(breakdown.engineering, 0);
    expectClose(breakdown.development_support, 715608.998208848);
    expectClose(breakdown.flight_test, 63555.59790546199);
    expectClose(breakdown.tooling, 0);
    expectClose(breakdown.certification, 779164.59611431);
    expectClose(breakdown.manufacturing_labor, 0);
    expectClose(breakdown.quality_control, 0);
    expectClose(breakdown.materials_and_equipment, 104854.4755486597);
    expectClose(breakdown.fixed_gear_discount, -7500);
    expectClose(breakdown.engines, 90480);
    expectClose(breakdown.propellers, 6290);
    expectClose(breakdown.avionics, 15000);
    expectClose(breakdown.liability_insurance, 300000);
    expectClose(breakdown.total_to_produce, 988289.0716629697);
    expectClose(breakdown.minimum_selling_price, 1288289.0716629697);

    expectClose(break_even.fixed_cost, 779164.59611431);
    expectClose(break_even.variable_cost, 509124.4755486597);
    expect(break_even.scenarios[0].feasible).toBe(true);
    expectClose(break_even.scenarios[0].units ?? 0, 2.6786873786785526);
    expect(break_even.chart).toHaveLength(22);
    expectClose(break_even.chart[0].units, 0);
    expectClose(break_even.chart[0].total_cost, 779164.59611431);
    expectClose(break_even.chart[21].units, 10.5);
    expectClose(break_even.chart[21].total_cost, 6124971.589375237);
    expect(break_even.chart[21].revenues).toEqual([
      8_400_000, 12_600_000, 13_650_000,
    ]);

    expectClose(financing.principal, 1288289.0716629697);
    expectClose(financing.monthly_payment, 26742.76218380952);
    expectClose(financing.annual_payment, 320913.1462057142);

    expectClose(operating.maintenance_to_flight_hour_ratio, 0.17);
    expectClose(operating.maintenance, 1768);
    expectClose(operating.storage, 3000);
    expectClose(operating.fuel, 187976.36797274274);
    expectClose(operating.insurance, 12500);
    expectClose(operating.inspection, 500);
    expectClose(operating.engine_overhaul, 10400);
    expectClose(operating.crew, 0);
    expectClose(operating.loan_repayment, 320913.1462057142);
    expectClose(operating.total_per_year, 537057.514178457);
    expectClose(operating.cost_per_flight_hour, 516.401455940824);
  });

  it("uses straight-line payments at zero interest and zero payment at zero principal", () => {
    const zeroInterest = calculateCosts({
      ...WORKBOOK_COST_INPUTS,
      financing: {
        loan_term_years: 5,
        annual_interest_percent: 0,
        loan_principal: 120_000,
      },
    });
    expect(zeroInterest.financing.monthly_payment).toBe(2_000);
    expect(zeroInterest.financing.annual_payment).toBe(24_000);

    const zeroPrincipal = calculateCosts({
      ...WORKBOOK_COST_INPUTS,
      financing: {
        loan_term_years: 5,
        annual_interest_percent: 9,
        loan_principal: 0,
      },
    });
    expect(zeroPrincipal.financing.monthly_payment).toBe(0);
    expect(zeroPrincipal.financing.annual_payment).toBe(0);
  });

  it("flows commercial labour rates into every labour cost", () => {
    const result = calculateCosts({
      ...WORKBOOK_COST_INPUTS,
      development: {
        ...WORKBOOK_COST_INPUTS.development,
        engineering_rate: 85,
        tooling_rate: 70,
        manufacturing_rate: 50,
      },
      operating: {
        ...WORKBOOK_COST_INPUTS.operating,
        crew_rate: 65,
      },
    });

    expectClose(
      result.development.breakdown.engineering,
      2.0969 * result.development.engineering_hours * 85
    );
    expectClose(
      result.development.breakdown.tooling,
      2.0969 * result.development.tooling_hours * 70
    );
    expectClose(
      result.development.breakdown.manufacturing_labor,
      2.0969 * result.development.manufacturing_hours * 50
    );
    expectClose(result.operating.crew, 65 * 2 * 1040);
  });

  it("marks unprofitable selling prices as infeasible", () => {
    const result = calculateCosts({
      ...WORKBOOK_COST_INPUTS,
      selling_prices: [500_000],
    });

    expect(result.break_even.scenarios[0]).toEqual({
      selling_price: 500_000,
      units: null,
      feasible: false,
    });
  });

  it("rejects invalid denominators and out-of-bounds inputs with CostCalculationError", () => {
    expect(() =>
      calculateCosts({
        ...WORKBOOK_COST_INPUTS,
        operating: {
          ...WORKBOOK_COST_INPUTS.operating,
          flight_hours_per_year: 0,
        },
      })
    ).toThrow(CostCalculationError);

    expect(() =>
      calculateCosts({
        ...WORKBOOK_COST_INPUTS,
        operating: {
          ...WORKBOOK_COST_INPUTS.operating,
          flight_hours_per_year: 0,
        },
      })
    ).toThrow("flight_hours_per_year");

    expect(() =>
      calculateCosts({
        ...WORKBOOK_COST_INPUTS,
        development: {
          ...WORKBOOK_COST_INPUTS.development,
          composite_fraction: 1.2,
        },
      })
    ).toThrow("composite_fraction");

    expect(() =>
      calculateCosts({
        ...WORKBOOK_COST_INPUTS,
        operating: {
          ...WORKBOOK_COST_INPUTS.operating,
          maintenance_factors: [0, 0, 0],
        },
      })
    ).toThrow("maintenance_factors");
  });
});
