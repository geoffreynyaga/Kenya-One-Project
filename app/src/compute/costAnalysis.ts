/**
 * DAPCA IV, break-even, financing, and operating cost calculations.
 */

import { z } from "zod";

import type {
  CostAnalysisRequest,
  CostAnalysisResult,
  CostBreakdown,
} from "../api/costAnalysis";

export class CostCalculationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CostCalculationError";
  }
}

const finiteNumber = (name: string) =>
  z.number().refine(Number.isFinite, { message: `${name} must be finite` });

const positiveNumber = (name: string) =>
  finiteNumber(name).refine((v) => v > 0, {
    message: `${name} must be greater than zero`,
  });

const nonNegativeNumber = (name: string) =>
  finiteNumber(name).refine((v) => v >= 0, {
    message: `${name} cannot be negative`,
  });

const positiveInt = (name: string) =>
  positiveNumber(name).refine(Number.isInteger, {
    message: `${name} must be a whole number`,
  });

const nonNegativeInt = (name: string) =>
  nonNegativeNumber(name).refine(Number.isInteger, {
    message: `${name} must be a whole number`,
  });

export const costAnalysisRequestSchema = z.object({
  aircraft: z.object({
    airframe_weight_lb: positiveNumber("airframe_weight_lb"),
    vmax_knots: positiveNumber("vmax_knots"),
    engine_count: nonNegativeInt("engine_count"),
    engine_power_hp: nonNegativeNumber("engine_power_hp"),
    pilot_count: nonNegativeInt("pilot_count"),
    fuel_flow_gallons_per_hour: nonNegativeNumber("fuel_flow_gallons_per_hour"),
  }),
  development: z.object({
    production_quantity: positiveInt("production_quantity"),
    certification_factor: positiveNumber("certification_factor"),
    complex_flap_factor: positiveNumber("complex_flap_factor"),
    composite_fraction: nonNegativeNumber("composite_fraction").refine(
      (v) => v <= 1,
      { message: "composite_fraction cannot exceed one" }
    ),
    pressurization_factor: positiveNumber("pressurization_factor"),
    taper_factor: positiveNumber("taper_factor"),
    project_years: positiveNumber("project_years"),
    work_weeks_per_year: positiveNumber("work_weeks_per_year"),
    work_hours_per_week: positiveNumber("work_hours_per_week"),
    engineering_rate: nonNegativeNumber("engineering_rate"),
    cpi_2012_factor: positiveNumber("cpi_2012_factor"),
    prototype_count: positiveInt("prototype_count"),
    tooling_rate: nonNegativeNumber("tooling_rate"),
    manufacturing_rate: nonNegativeNumber("manufacturing_rate"),
    liability_insurance: nonNegativeNumber("liability_insurance"),
    fixed_gear_discount_per_aircraft: nonNegativeNumber(
      "fixed_gear_discount_per_aircraft"
    ),
    engine_cost_factor: nonNegativeNumber("engine_cost_factor"),
    propeller_cost_factor: nonNegativeNumber("propeller_cost_factor"),
    avionics_cost_per_aircraft: nonNegativeNumber("avionics_cost_per_aircraft"),
  }),
  operating: z.object({
    maintenance_factors: z
      .array(finiteNumber("maintenance_factors"))
      .length(8, "maintenance_factors must contain eight values"),
    technician_rate: nonNegativeNumber("technician_rate"),
    flight_hours_per_year: positiveNumber("flight_hours_per_year"),
    storage_per_month: nonNegativeNumber("storage_per_month"),
    fuel_price_per_gallon: nonNegativeNumber("fuel_price_per_gallon"),
    crew_rate: nonNegativeNumber("crew_rate"),
    inspection_per_year: nonNegativeNumber("inspection_per_year"),
    insurance_base: nonNegativeNumber("insurance_base"),
    insurance_rate: nonNegativeNumber("insurance_rate"),
    overhaul_per_engine_flight_hour: nonNegativeNumber(
      "overhaul_per_engine_flight_hour"
    ),
  }),
  financing: z.object({
    loan_term_years: positiveNumber("loan_term_years"),
    annual_interest_percent: nonNegativeNumber("annual_interest_percent"),
    loan_principal: nonNegativeNumber("loan_principal").nullable(),
  }),
  selling_prices: z
    .array(positiveNumber("selling_prices"))
    .min(1, "at least one selling price is required"),
});

/**
 * Gudmundsson eq (2-11) prints the leading constant as 24.896; the workbook
 * (Cost Analysis!L22) truncates it to 24.89, a 0.024% shift on this one line
 * item. Kept at 24.89 for workbook parity.
 */
const MATERIALS_EQUIPMENT_COEFFICIENT = 24.89;
const DAPCA_CPI_BASE_FACTOR = 2.0969;
// Gudmundsson (2013), pp. 36–37, Eq. 2-1, Eastlake experience curve.
const EXPERIENCE_EFFECTIVENESS = 0.95;
const WORKBOOK_MANUFACTURING_COMPOSITE_FACTOR = 1;
const BREAK_EVEN_CHART_STEPS = 22;

function validateCostInputs(request: CostAnalysisRequest): CostAnalysisRequest {
  const parsed = costAnalysisRequestSchema.safeParse(request);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new CostCalculationError(
      issue?.message ?? "Invalid cost analysis inputs."
    );
  }
  return parsed.data;
}

function calculateDevelopment(
  inputs: CostAnalysisRequest,
  workbook: boolean
): CostAnalysisResult["development"] {
  const { aircraft, development: assumptions } = inputs;
  const weight = aircraft.airframe_weight_lb;
  const speed = aircraft.vmax_knots;
  const quantity = assumptions.production_quantity;
  const certification = assumptions.certification_factor;
  const flap = assumptions.complex_flap_factor;
  const composite = 1 + assumptions.composite_fraction;
  const pressurization = assumptions.pressurization_factor;
  const cpi = assumptions.cpi_2012_factor;

  const engineering_hours =
    0.0396 *
    weight ** 0.791 *
    speed ** 1.526 *
    quantity ** 0.183 *
    certification *
    flap *
    composite *
    pressurization;

  const production_rate_per_month = quantity / 60;
  const tooling_hours =
    1.0032 *
    weight ** 0.764 *
    speed ** 0.899 *
    quantity ** 0.178 *
    production_rate_per_month ** 0.066 *
    assumptions.taper_factor *
    flap *
    composite *
    pressurization;

  const manufacturing_hours =
    9.6613 *
    weight ** 0.74 *
    speed ** 0.543 *
    quantity ** 0.524 *
    certification *
    flap *
    (1 +
      (workbook ? WORKBOOK_MANUFACTURING_COMPOSITE_FACTOR : 0.25) *
        assumptions.composite_fraction);

  const engineering =
    DAPCA_CPI_BASE_FACTOR *
    engineering_hours *
    assumptions.engineering_rate *
    cpi;

  const development_support =
    0.06458 *
    weight ** 0.873 *
    speed ** 1.89 *
    assumptions.prototype_count ** 0.346 *
    cpi *
    certification *
    flap *
    (1 + 0.5 * assumptions.composite_fraction) *
    pressurization;

  const flight_test =
    0.009646 *
    weight ** 1.16 *
    speed ** 1.3718 *
    assumptions.prototype_count ** 1.281 *
    cpi *
    certification;

  const tooling =
    DAPCA_CPI_BASE_FACTOR * tooling_hours * cpi * assumptions.tooling_rate;

  const certification_cost =
    engineering + development_support + flight_test + tooling;

  const manufacturing_labor =
    DAPCA_CPI_BASE_FACTOR *
    manufacturing_hours *
    assumptions.manufacturing_rate *
    cpi;

  const quality_control =
    0.13 *
    manufacturing_labor *
    certification *
    (1 + 0.5 * assumptions.composite_fraction);

  const materials_and_equipment =
    MATERIALS_EQUIPMENT_COEFFICIENT *
    weight ** 0.689 *
    speed ** 0.624 *
    quantity ** 0.792 *
    cpi *
    certification *
    flap *
    pressurization;

  const fixed_gear_discount =
    -assumptions.fixed_gear_discount_per_aircraft * quantity;

  const engines =
    assumptions.engine_cost_factor *
    aircraft.engine_count *
    aircraft.engine_power_hp *
    cpi;

  const propellers =
    assumptions.propeller_cost_factor * aircraft.engine_count * cpi;

  const avionics = assumptions.avionics_cost_per_aircraft * quantity;

  const discount = workbook
    ? 1
    : EXPERIENCE_EFFECTIVENESS ** Math.log2(quantity);
  const fleet_purchases =
    discount *
    (fixed_gear_discount +
      avionics +
      (engines + propellers) * (workbook ? 1 : quantity));
  const total_to_produce =
    certification_cost +
    manufacturing_labor +
    quality_control +
    materials_and_equipment +
    fleet_purchases;

  const minimum_selling_price =
    total_to_produce / (workbook ? 1 : quantity) +
    assumptions.liability_insurance;

  const breakdown: CostBreakdown = {
    engineering,
    development_support,
    flight_test,
    tooling,
    certification: certification_cost,
    manufacturing_labor,
    quality_control,
    materials_and_equipment,
    fixed_gear_discount,
    engines,
    propellers,
    avionics,
    liability_insurance: assumptions.liability_insurance,
    fleet_purchases,
    total_to_produce,
    minimum_selling_price,
  };

  return {
    engineering_hours,
    tooling_hours,
    manufacturing_hours,
    engineers_required:
      engineering_hours /
      (assumptions.project_years *
        assumptions.work_weeks_per_year *
        assumptions.work_hours_per_week),
    manufacturing_hours_per_aircraft: manufacturing_hours / quantity,
    breakdown,
  };
}

function calculateBreakEven(
  inputs: CostAnalysisRequest,
  development: CostAnalysisResult["development"],
  workbook: boolean
): CostAnalysisResult["break_even"] {
  const { breakdown } = development;
  const fixed_cost = breakdown.certification;
  const variable_cost =
    breakdown.minimum_selling_price -
    fixed_cost / (workbook ? 1 : inputs.development.production_quantity);

  const scenarios = inputs.selling_prices.map((selling_price) => {
    const feasible = selling_price > variable_cost;
    return {
      selling_price,
      units: feasible ? fixed_cost / (selling_price - variable_cost) : null,
      feasible,
    };
  });

  const chartLimit = scenarios.reduce(
    (max, row) => Math.max(max, row.units ?? 0),
    inputs.development.production_quantity
  );
  const chart = Array.from({ length: BREAK_EVEN_CHART_STEPS }, (_, step) => {
    const units = workbook
      ? step / 2
      : (step * chartLimit) / (BREAK_EVEN_CHART_STEPS - 1);
    return {
      units,
      total_cost: fixed_cost + variable_cost * units,
      fixed_cost,
      revenues: inputs.selling_prices.map((price) => price * units),
    };
  });

  return {
    fixed_cost,
    variable_cost,
    scenarios,
    chart,
  };
}

function calculateFinancing(
  inputs: CostAnalysisRequest,
  development: CostAnalysisResult["development"]
): CostAnalysisResult["financing"] {
  const { financing: assumptions } = inputs;
  const principal =
    assumptions.loan_principal !== null
      ? assumptions.loan_principal
      : development.breakdown.minimum_selling_price;
  const months = 12 * assumptions.loan_term_years;
  const monthly_rate = assumptions.annual_interest_percent / (12 * 100);

  let monthly_payment: number;
  if (principal === 0) {
    monthly_payment = 0.0;
  } else if (monthly_rate === 0) {
    monthly_payment = principal / months;
  } else {
    monthly_payment =
      (principal * monthly_rate) / (1 - 1 / (1 + monthly_rate) ** months);
  }

  return {
    principal,
    monthly_payment,
    annual_payment: monthly_payment * 12,
  };
}

function calculateOperating(
  inputs: CostAnalysisRequest,
  financing: CostAnalysisResult["financing"]
): CostAnalysisResult["operating"] {
  const { aircraft, operating: assumptions } = inputs;
  const flight_hours = assumptions.flight_hours_per_year;
  const maintenance_to_flight_hour_ratio =
    0.3 +
    assumptions.maintenance_factors.reduce((sum, factor) => sum + factor, 0);
  const maintenance =
    maintenance_to_flight_hour_ratio * assumptions.technician_rate * flight_hours;
  const storage = 12 * assumptions.storage_per_month;
  const fuel =
    aircraft.fuel_flow_gallons_per_hour *
    flight_hours *
    assumptions.fuel_price_per_gallon;
  const insured_value = inputs.selling_prices[0];
  const insurance =
    assumptions.insurance_base + assumptions.insurance_rate * insured_value;
  const engine_overhaul =
    assumptions.overhaul_per_engine_flight_hour *
    aircraft.engine_count *
    flight_hours;
  const crew = assumptions.crew_rate * aircraft.pilot_count * flight_hours;
  const total_per_year =
    maintenance +
    storage +
    fuel +
    insurance +
    assumptions.inspection_per_year +
    engine_overhaul +
    crew +
    financing.annual_payment;

  return {
    maintenance_to_flight_hour_ratio,
    maintenance,
    storage,
    fuel,
    insurance,
    inspection: assumptions.inspection_per_year,
    engine_overhaul,
    crew,
    loan_repayment: financing.annual_payment,
    total_per_year,
    cost_per_flight_hour: total_per_year / flight_hours,
  };
}

function costWarnings(workbook: boolean): string[] {
  return workbook
    ? [
        "Workbook manufacturing hours apply the full composite fraction. Engineering estimates use a quarter of that fraction.",
        "Workbook pricing combines production totals with individual engine and propeller quotes. Use engineering mode for unit prices and break-even estimates.",
      ]
    : [];
}

export function calculateCosts(
  request: CostAnalysisRequest,
  options: { mode?: "engineering" | "workbook" } = {}
): CostAnalysisResult {
  const workbook = options.mode === "workbook";
  const inputs = validateCostInputs(request);
  const development = calculateDevelopment(inputs, workbook);
  const break_even = calculateBreakEven(inputs, development, workbook);
  const financing = calculateFinancing(inputs, development);
  const operating = calculateOperating(inputs, financing);
  return {
    warnings: costWarnings(workbook),
    development,
    break_even,
    financing,
    operating,
  };
}
