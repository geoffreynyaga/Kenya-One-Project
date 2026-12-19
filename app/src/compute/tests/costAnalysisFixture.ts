import type { CostAnalysisRequest } from "../../api/costAnalysis";

/**
 * Workbook baseline inputs for the Cost Analysis parity suite.
 * Test fixture only — never imported by production code.
 */
export const WORKBOOK_COST_INPUTS: CostAnalysisRequest = {
  aircraft: {
    airframe_weight_lb: 1740.1367540708186,
    vmax_knots: 170.0,
    engine_count: 2,
    engine_power_hp: 260.0,
    pilot_count: 2,
    fuel_flow_gallons_per_hour: 32.33390119250426,
  },
  development: {
    production_quantity: 1,
    certification_factor: 1.0,
    complex_flap_factor: 1.0,
    composite_fraction: 0.0,
    pressurization_factor: 1.0,
    taper_factor: 1.0,
    project_years: 1.0,
    work_weeks_per_year: 48.0,
    work_hours_per_week: 24.0,
    engineering_rate: 0.0,
    cpi_2012_factor: 1.0,
    prototype_count: 1,
    tooling_rate: 0.0,
    manufacturing_rate: 0.0,
    liability_insurance: 300_000.0,
    fixed_gear_discount_per_aircraft: 7_500.0,
    engine_cost_factor: 174.0,
    propeller_cost_factor: 3_145.0,
    avionics_cost_per_aircraft: 15_000.0,
  },
  operating: {
    maintenance_factors: [-0.15, 0, 0, 0.02, 0, 0, 0, 0],
    technician_rate: 10.0,
    flight_hours_per_year: 1_040.0,
    storage_per_month: 250.0,
    fuel_price_per_gallon: 5.59,
    crew_rate: 0.0,
    inspection_per_year: 500.0,
    insurance_base: 500.0,
    insurance_rate: 0.015,
    overhaul_per_engine_flight_hour: 5.0,
  },
  financing: {
    loan_term_years: 5.0,
    annual_interest_percent: 9.0,
    loan_principal: null,
  },
  selling_prices: [800_000.0, 1_200_000.0, 1_300_000.0],
};
