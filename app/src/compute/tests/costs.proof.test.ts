import { calculateCosts } from "../costAnalysis";
import type { CostAnalysisRequest } from "../../api/costAnalysis";

// Gudmundsson (2013), pp. 38–48. All costs in 2012 dollars.
// Eq. 2-18 sets the constant-speed propeller quote supplied to the model.
const powerHp = 310;
const diameterFt = 6.5;
const price = 380065;

function project(
  composite_fraction: number,
  selling_prices: number[] = [price],
  production_quantity = 1000
) {
  const request: CostAnalysisRequest = {
    aircraft: {
      airframe_weight_lb: 1100,
      vmax_knots: 185,
      engine_count: 1,
      engine_power_hp: powerHp,
      pilot_count: 1,
      fuel_flow_gallons_per_hour: 16,
    },
    development: {
      production_quantity,
      certification_factor: 1,
      complex_flap_factor: 1,
      composite_fraction,
      pressurization_factor: 1,
      taper_factor: 1,
      project_years: 3,
      work_weeks_per_year: 48,
      work_hours_per_week: 40,
      engineering_rate: 90,
      cpi_2012_factor: 1,
      prototype_count: 4,
      tooling_rate: 60,
      manufacturing_rate: 50,
      liability_insurance: 50000,
      fixed_gear_discount_per_aircraft: 7500,
      engine_cost_factor: 174,
      propeller_cost_factor:
        209.69 * diameterFt ** 2 * (powerHp / diameterFt) ** 0.12,
      avionics_cost_per_aircraft: 15000,
    },
    operating: {
      maintenance_factors: [0, 0, 0, 0, 0.04, 0.01, 0, 0],
      technician_rate: 60,
      flight_hours_per_year: 300,
      storage_per_month: 250,
      fuel_price_per_gallon: 5,
      crew_rate: 0,
      inspection_per_year: 500,
      insurance_base: 500,
      insurance_rate: 0.015,
      overhaul_per_engine_flight_hour: 5,
    },
    financing: {
      loan_term_years: 15,
      annual_interest_percent: 9,
      loan_principal: price,
    },
    selling_prices,
  };
  return calculateCosts(request);
}

describe("Cost analysis proofs (Gudmundsson, Chapter 2)", () => {
  const composite = project(1);
  const metal = project(0);

  it("Example 2-1 compares staffing and labour for composite and metal construction", () => {
    const a = composite.development;
    const b = metal.development;
    expect(a.engineering_hours).toBeCloseTo(205670, 0);
    expect(b.engineering_hours).toBeCloseTo(102835, 0);
    expect(a.engineers_required).toBeCloseTo(36, 0);
    expect(b.engineers_required).toBeCloseTo(18, 0);
    // Delta (-0.13%): published solution rounds 1000/60 to 17/mo before
    // raising to the 0.066 tooling-rate exponent.
    expect(Math.abs(a.tooling_hours / 190300 - 1)).toBeLessThan(0.0015);
    expect(Math.abs(b.tooling_hours / 95150 - 1)).toBeLessThan(0.0015);
    expect(b.manufacturing_hours).toBeCloseTo(1093303, 0);
    expect(b.manufacturing_hours_per_aircraft).toBeCloseTo(1093, 0);
    expect(a.manufacturing_hours).toBeCloseTo(1366628, 0);
    expect(a.manufacturing_hours_per_aircraft).toBeCloseTo(1367, 0);
  });

  it("Example 2-2 checks development and certification cost components", () => {
    const c = composite.development.breakdown;
    // Delta (-$8 / -0.00002%): published solution rounds engineering hours to
    // whole hours before multiplying by the loaded rate.
    expect(Math.abs(c.engineering - 38814248)).toBeLessThan(0.5 * 90 * 2.0969);
    // Delta (-0.13%): carries the 17/mo tooling-rate rounding from Example 2-1.
    expect(Math.abs(c.tooling / 23942404 - 1)).toBeLessThan(0.0015);
    expect(c.flight_test).toBeCloseTo(247576, 0);
    // Delta (-0.024%): Ostrich uses 24.89 vs 24.896 in Eq. 2-14.
    expect(Math.abs(c.materials_and_equipment / 19158623 - 1)).toBeLessThan(
      0.0003
    );
  });

  it("Example 2-3 prices the installed engine and propeller before discounts", () => {
    const c = composite.development.breakdown;
    expect(c.engines).toBe(53940);
    expect(c.propellers).toBeCloseTo(14087, 0);
  });

  it("Example 2-4 finds break-even volumes at $350k, $400k and $450k", () => {
    const { scenarios } = project(1, [350000, 400000, 450000]).break_even;
    expect(scenarios[0].feasible).toBe(true);
    expect(scenarios[0].units).toBeCloseTo(1000, -1);
    expect(scenarios[1].feasible).toBe(true);
    expect(scenarios[1].units).toBeCloseTo(563, 0);
    expect(scenarios[2].feasible).toBe(true);
    expect(scenarios[2].units).toBeCloseTo(392, 0);
  });

  it.each([1, 73, 1000])(
    "recovers all costs at the minimum unit price for %i aircraft",
    (quantity) => {
      const {
        development: { breakdown },
        break_even: b,
      } = project(0.4, [price], quantity);
      expect(breakdown.minimum_selling_price).toBeCloseTo(
        b.variable_cost + b.fixed_cost / quantity,
        7
      );
      const atCost = project(
        0.4,
        [breakdown.minimum_selling_price],
        quantity
      ).break_even;
      expect(atCost.scenarios[0].units).toBeCloseTo(quantity, 7);
      expect(atCost.chart.at(-1)?.units).toBeGreaterThanOrEqual(quantity);
    }
  );

  it("Example 2-5 carries the loan payment into annual and hourly operating costs", () => {
    const { financing, operating: o } = composite;
    expect(financing.monthly_payment).toBeCloseTo(3855, 0);
    expect(financing.annual_payment).toBeCloseTo(46258, 0);
    expect(o.maintenance_to_flight_hour_ratio).toBeCloseTo(0.35, 2);
    expect(o.maintenance).toBe(6300);
    expect(o.storage).toBe(3000);
    expect(o.fuel).toBe(24000);
    expect(o.insurance).toBeCloseTo(6201, 0);
    expect(o.engine_overhaul).toBe(1500);
    expect(o.total_per_year).toBeCloseTo(87759, 0);
    expect(o.cost_per_flight_hour).toBeCloseTo(293, 0);
  });
});
