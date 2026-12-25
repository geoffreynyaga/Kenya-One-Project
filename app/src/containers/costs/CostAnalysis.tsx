import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  CostAnalysisRequest,
  CostAnalysisResult,
} from "../../api/costAnalysis";
import { getCalculationClient } from "../../api/client";
import { SheetChart } from "../../components/chart/SheetChart";
import { BarList } from "../../components/sheet/BarList";
import { DataTable } from "../../components/sheet/DataTable";
import { EntryRow } from "../../components/sheet/EntryRow";
import { Folded } from "../../components/sheet/Folded";
import { InputSection } from "../../components/sheet/InputSection";
import { Figure, Panel } from "../../components/sheet/Panel";
import { Attention, SheetFrame } from "../../components/sheet/SheetFrame";
import { ValueRow } from "../../components/sheet/ValueRow";
import { usePersistentState } from "../../hooks/usePersistentState";

interface ViewState {
  openSections: string[];
}

const DEFAULT_VIEW: ViewState = { openSections: ["development"] };

type FormField =
  | "airframeWeight"
  | "vmax"
  | "productionQuantity"
  | "certificationFactor"
  | "complexFlapFactor"
  | "compositeFraction"
  | "pressurizationFactor"
  | "taperFactor"
  | "projectYears"
  | "workWeeks"
  | "workHours"
  | "engineeringRate"
  | "cpiFactor"
  | "prototypeCount"
  | "toolingRate"
  | "manufacturingRate"
  | "liabilityInsurance"
  | "fixedGearDiscount"
  | "engineCostFactor"
  | "propellerCostFactor"
  | "avionicsCost"
  | "engineCount"
  | "enginePower"
  | "pilotCount"
  | "sellingPrice1"
  | "sellingPrice2"
  | "sellingPrice3"
  | "maintenanceFactor1"
  | "maintenanceFactor2"
  | "maintenanceFactor3"
  | "maintenanceFactor4"
  | "maintenanceFactor5"
  | "maintenanceFactor6"
  | "maintenanceFactor7"
  | "maintenanceFactor8"
  | "technicianRate"
  | "flightHours"
  | "storageRate"
  | "fuelPrice"
  | "fuelFlow"
  | "crewRate"
  | "inspectionCost"
  | "insuranceBase"
  | "insuranceRate"
  | "overhaulRate"
  | "loanTerm"
  | "interestRate"
  | "loanPrincipal";

type FormValues = Record<FormField, string>;

const DEFAULT_VALUES: FormValues = {
  // #TODO: Import airframe structural weight from Initial Sizing once sheet-to-sheet data flow is wired.
  airframeWeight: "1740.136754",
  vmax: "170",
  productionQuantity: "1",
  certificationFactor: "1",
  complexFlapFactor: "1",
  compositeFraction: "0",
  pressurizationFactor: "1",
  taperFactor: "1",
  projectYears: "1",
  workWeeks: "48",
  workHours: "24",
  engineeringRate: "0",
  cpiFactor: "1",
  prototypeCount: "1",
  toolingRate: "0",
  manufacturingRate: "0",
  liabilityInsurance: "300000",
  fixedGearDiscount: "7500",
  engineCostFactor: "174",
  propellerCostFactor: "3145",
  avionicsCost: "15000",
  engineCount: "2",
  enginePower: "260",
  pilotCount: "2",
  sellingPrice1: "800000",
  sellingPrice2: "1200000",
  sellingPrice3: "1300000",
  maintenanceFactor1: "-0.15",
  maintenanceFactor2: "0",
  maintenanceFactor3: "0",
  maintenanceFactor4: "0.02",
  maintenanceFactor5: "0",
  maintenanceFactor6: "0",
  maintenanceFactor7: "0",
  maintenanceFactor8: "0",
  technicianRate: "10",
  flightHours: "1040",
  storageRate: "250",
  fuelPrice: "5.59",
  fuelFlow: "32.33390119",
  crewRate: "0",
  inspectionCost: "500",
  insuranceBase: "500",
  insuranceRate: "0.015",
  overhaulRate: "5",
  loanTerm: "5",
  interestRate: "9",
  loanPrincipal: "",
};

const integerFields = new Set<FormField>([
  "productionQuantity",
  "prototypeCount",
  "engineCount",
  "pilotCount",
]);

const positiveFields = new Set<FormField>([
  "airframeWeight",
  "vmax",
  "productionQuantity",
  "certificationFactor",
  "complexFlapFactor",
  "pressurizationFactor",
  "taperFactor",
  "projectYears",
  "workWeeks",
  "workHours",
  "cpiFactor",
  "prototypeCount",
  "flightHours",
  "sellingPrice1",
  "sellingPrice2",
  "sellingPrice3",
  "loanTerm",
]);

const maintenanceFields: FormField[] = [
  "maintenanceFactor1",
  "maintenanceFactor2",
  "maintenanceFactor3",
  "maintenanceFactor4",
  "maintenanceFactor5",
  "maintenanceFactor6",
  "maintenanceFactor7",
  "maintenanceFactor8",
];

const maintenanceLabels = [
  "Owner-maintained adjustment",
  "Easy engine access adjustment",
  "Retractable landing gear adjustment",
  "VFR radio adjustment",
  "IFR radio adjustment",
  "Integral fuel tank adjustment",
  "Complex flap system adjustment",
  "LSA certification adjustment",
];

function toRequest(values: FormValues): CostAnalysisRequest {
  const number = (field: FormField) => Number(values[field]);
  return {
    aircraft: {
      airframe_weight_lb: number("airframeWeight"),
      vmax_knots: number("vmax"),
      engine_count: number("engineCount"),
      engine_power_hp: number("enginePower"),
      pilot_count: number("pilotCount"),
      fuel_flow_gallons_per_hour: number("fuelFlow"),
    },
    development: {
      production_quantity: number("productionQuantity"),
      certification_factor: number("certificationFactor"),
      complex_flap_factor: number("complexFlapFactor"),
      composite_fraction: number("compositeFraction"),
      pressurization_factor: number("pressurizationFactor"),
      taper_factor: number("taperFactor"),
      project_years: number("projectYears"),
      work_weeks_per_year: number("workWeeks"),
      work_hours_per_week: number("workHours"),
      engineering_rate: number("engineeringRate"),
      cpi_2012_factor: number("cpiFactor"),
      prototype_count: number("prototypeCount"),
      tooling_rate: number("toolingRate"),
      manufacturing_rate: number("manufacturingRate"),
      liability_insurance: number("liabilityInsurance"),
      fixed_gear_discount_per_aircraft: number("fixedGearDiscount"),
      engine_cost_factor: number("engineCostFactor"),
      propeller_cost_factor: number("propellerCostFactor"),
      avionics_cost_per_aircraft: number("avionicsCost"),
    },
    operating: {
      maintenance_factors: maintenanceFields.map(number),
      technician_rate: number("technicianRate"),
      flight_hours_per_year: number("flightHours"),
      storage_per_month: number("storageRate"),
      fuel_price_per_gallon: number("fuelPrice"),
      crew_rate: number("crewRate"),
      inspection_per_year: number("inspectionCost"),
      insurance_base: number("insuranceBase"),
      insurance_rate: number("insuranceRate"),
      overhaul_per_engine_flight_hour: number("overhaulRate"),
    },
    financing: {
      loan_term_years: number("loanTerm"),
      annual_interest_percent: number("interestRate"),
      loan_principal:
        values.loanPrincipal.trim() === "" ? null : number("loanPrincipal"),
    },
    selling_prices: [
      number("sellingPrice1"),
      number("sellingPrice2"),
      number("sellingPrice3"),
    ],
  };
}

function validate(values: FormValues): Partial<Record<FormField, string>> {
  const errors: Partial<Record<FormField, string>> = {};
  (Object.keys(values) as FormField[]).forEach((field) => {
    if (field === "loanPrincipal" && values[field].trim() === "") return;
    if (values[field].trim() === "") {
      errors[field] = "Enter a number.";
      return;
    }
    const value = Number(values[field]);
    if (!Number.isFinite(value)) {
      errors[field] = "Enter a number.";
    } else if (positiveFields.has(field) && value <= 0) {
      errors[field] = "Must be greater than zero.";
    } else if (!maintenanceFields.includes(field) && value < 0) {
      errors[field] = "Cannot be negative.";
    } else if (integerFields.has(field) && !Number.isInteger(value)) {
      errors[field] = "Enter a whole number.";
    }
  });
  const composite = Number(values.compositeFraction);
  if (composite > 1) errors.compositeFraction = "Use a fraction from 0 to 1.";
  return errors;
}

const formatCurrency = (value: number, digits = 0) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);

const formatNumber = (value: number, digits = 2) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value);

const money = (value: number) => formatCurrency(value);

const PRODUCTION_COLUMNS = [
  { id: "item", header: "Item" },
  { id: "covers", header: "Covers" },
  { id: "cost", header: "Cost" },
];
const LABOUR_COLUMNS = [
  { id: "item", header: "Work" },
  { id: "hours", header: "Hours" },
  { id: "rate", header: "Rate, $/hr" },
  { id: "cost", header: "Cost" },
];
const PRICE_COLUMNS = [
  { id: "price", header: "Selling price" },
  { id: "units", header: "Aircraft to break even" },
];

const DASHES = [undefined, "dot", "dashdot"] as const;

function CostResults({
  result,
  inputs,
}: {
  result: CostAnalysisResult;
  inputs: CostAnalysisRequest;
}) {
  const { breakdown } = result.development;
  const { operating, financing } = result;
  const { chart, scenarios } = result.break_even;
  const units = chart.map((point) => point.units);

  const production: [
    item: string,
    cost: number,
    covers: string,
    total?: boolean,
  ][] = [
    ["Engineering", breakdown.engineering, "Project"],
    ["Development support", breakdown.development_support, "Project"],
    ["Flight test operations", breakdown.flight_test, "Project"],
    ["Tooling", breakdown.tooling, "Project"],
    ["Before production", breakdown.certification, "Total", true],
    ["Manufacturing labor", breakdown.manufacturing_labor, "Production"],
    ["Quality control", breakdown.quality_control, "Production"],
    [
      "Materials and equipment",
      breakdown.materials_and_equipment,
      "Production",
    ],
    [
      "Fixed landing gear discount",
      breakdown.fixed_gear_discount,
      "Production",
    ],
    ["Engines", breakdown.engines, "Unit quote"],
    ["Propellers", breakdown.propellers, "Unit quote"],
    ["Avionics", breakdown.avionics, "Production"],
    [
      "Equipment after quantity discount",
      breakdown.fleet_purchases,
      "Production",
    ],
    ["Total to produce", breakdown.total_to_produce, "Total", true],
    ["Liability insurance", breakdown.liability_insurance, "Per aircraft"],
  ];
  const labor: [item: string, hours: number, rate: number, cost: number][] = [
    [
      "Engineering",
      result.development.engineering_hours,
      inputs.development.engineering_rate,
      breakdown.engineering,
    ],
    [
      "Tooling",
      result.development.tooling_hours,
      inputs.development.tooling_rate,
      breakdown.tooling,
    ],
    [
      "Manufacturing",
      result.development.manufacturing_hours,
      inputs.development.manufacturing_rate,
      breakdown.manufacturing_labor,
    ],
    [
      "Crew",
      inputs.aircraft.pilot_count * inputs.operating.flight_hours_per_year,
      inputs.operating.crew_rate,
      operating.crew,
    ],
  ];
  const yearly: [item: string, cost: number][] = [
    ["Maintenance", operating.maintenance],
    ["Storage", operating.storage],
    ["Fuel", operating.fuel],
    ["Insurance", operating.insurance],
    ["Inspection", operating.inspection],
    ["Engine overhaul fund", operating.engine_overhaul],
    ["Crew", operating.crew],
    ["Loan repayment", operating.loan_repayment],
  ];

  return (
    <>
      {result.warnings.map((message) => (
        <p key={message} role="alert">
          {message}
        </p>
      ))}
      <Figure
        id="cost-break-even"
        title="Cost and income by number of aircraft built"
        body="Each price breaks even where its line crosses the total cost. Purchased equipment and gear adjustments use a 95% experience curve (Gudmundsson, 2013, pp. 36–37)."
      >
        <SheetChart
          label="Total cost, fixed cost and the income at each selling price against the number of aircraft built"
          x="Aircraft built"
          y="Thousands of US dollars"
          lines={[
            {
              name: "Total cost",
              x: units,
              y: chart.map((point) => point.total_cost / 1000),
              main: true,
            },
            {
              name: "Fixed cost",
              x: units,
              y: chart.map((point) => point.fixed_cost / 1000),
              dash: "dash",
            },
            ...scenarios.map((scenario, index) => ({
              name: `Sold at ${money(scenario.selling_price)}`,
              x: units,
              y: chart.map((point) => point.revenues[index] / 1000),
              dash: DASHES[index],
            })),
          ]}
        />
      </Figure>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel flush title="Break-even at each price" className="self-start">
          <DataTable
            columns={PRICE_COLUMNS}
            rows={scenarios.map(
              ({ selling_price, feasible, units: count }, index) => ({
                id: String(index),
                cells: {
                  price: money(selling_price),
                  units: feasible ? (
                    formatNumber(count ?? 0)
                  ) : (
                    <span className="text-accent-dark">Never</span>
                  ),
                },
              })
            )}
          />
        </Panel>
        <Panel title="Loan" className="self-start">
          <dl className="m-0">
            <ValueRow
              id="cost-loan-principal"
              label="Borrowed"
              value={money(financing.principal)}
            />
            <ValueRow
              id="cost-loan-month"
              label="Each month"
              value={formatCurrency(financing.monthly_payment, 2)}
            />
          </dl>
        </Panel>
      </div>

      <Panel
        title="Cost of one year"
        aside={`${money(operating.total_per_year)} in total`}
      >
        <div className="pt-2">
          <BarList
            bars={yearly.map(([label, value]) => ({
              id: `cost-${label.replace(/\W+/g, "-")}`,
              label,
              value,
              text: money(value),
            }))}
          />
        </div>
      </Panel>

      <Panel
        flush
        title="Development and production"
        aside="DAPCA IV, 2012 US dollars"
      >
        <DataTable
          columns={PRODUCTION_COLUMNS}
          rows={production.map(([item, cost, covers, total]) => ({
            id: item,
            chosen: total,
            cells: { item, covers, cost: money(cost) },
          }))}
        />
      </Panel>

      <Folded title="Hours and rates behind the labor costs">
        <DataTable
          columns={LABOUR_COLUMNS}
          rows={labor.map(([item, hours, rate, cost]) => ({
            id: item,
            cells: {
              item,
              hours: formatNumber(hours, 0),
              rate: formatNumber(rate),
              cost: money(cost),
            },
          }))}
        />
        <p className="m-0 border-t border-studio-fill px-5 py-3 text-small text-ink-muted">
          The project needs{" "}
          {formatNumber(result.development.engineers_required)} engineers and{" "}
          {formatNumber(result.development.manufacturing_hours_per_aircraft, 0)}{" "}
          hours for each aircraft. Labor costs include the rate multiplier and
          the price index. Crew cost is pilot hours times the crew rate.
        </p>
      </Folded>
    </>
  );
}

const developmentFields: Array<[FormField, string, string?]> = [
  ["airframeWeight", "Airframe structural weight", "lb"],
  ["vmax", "Maximum speed", "kt"],
  ["productionQuantity", "Aircraft produced over five years"],
  ["prototypeCount", "Prototype count"],
  ["certificationFactor", "Certification factor"],
  ["complexFlapFactor", "Complex flap factor"],
  ["compositeFraction", "Composite fraction"],
  ["pressurizationFactor", "Pressurization factor"],
  ["taperFactor", "Taper factor"],
  ["projectYears", "Project duration", "years"],
  ["workWeeks", "Working weeks", "per year"],
  ["workHours", "Working hours", "per week"],
  ["engineeringRate", "Engineering labor", "$/hr"],
  ["toolingRate", "Tooling labor", "$/hr"],
  ["manufacturingRate", "Manufacturing labor", "$/hr"],
  ["cpiFactor", "2012 CPI factor"],
  ["engineCount", "Engine count"],
  ["enginePower", "Power per engine", "hp"],
];

const operatingFields: Array<[FormField, string, string?]> = [
  ["technicianRate", "A&P technician rate", "$/hr"],
  ["flightHours", "Flight hours", "per year"],
  ["storageRate", "Storage rate", "$/month"],
  ["fuelPrice", "Fuel price", "$/gal"],
  ["fuelFlow", "Cruise fuel flow", "gal/hr"],
  ["pilotCount", "Pilot count"],
  ["crewRate", "Crew rate", "$/hr"],
  ["inspectionCost", "Inspection", "$/year"],
  ["insuranceBase", "Insurance base charge", "$/year"],
  ["insuranceRate", "Insurance value rate", "fraction"],
  ["overhaulRate", "Engine overhaul reserve", "$/engine hr"],
];

const costBasisFields: Array<[FormField, string, string?]> = [
  ["liabilityInsurance", "Manufacturer liability insurance", "$"],
  ["fixedGearDiscount", "Fixed gear discount", "$/aircraft"],
  ["engineCostFactor", "Engine cost factor", "$/hp"],
  ["propellerCostFactor", "Propeller cost factor", "$/propeller"],
  ["avionicsCost", "Avionics allowance", "$/aircraft"],
];

const sellingPriceFields: Array<[FormField, string, string?]> = [
  ["sellingPrice1", "First price", "$"],
  ["sellingPrice2", "Second price", "$"],
  ["sellingPrice3", "Third price", "$"],
];

const maintenanceEntries: Array<[FormField, string, string?]> =
  maintenanceFields.map((field, index) => [field, maintenanceLabels[index]]);

const financingFields: Array<[FormField, string, string?]> = [
  ["loanPrincipal", "Loan amount", "$"],
  ["loanTerm", "Repayment term", "years"],
  ["interestRate", "Annual interest", "%"],
];

const SECTIONS: Array<[key: string, title: string, typeof developmentFields]> = [
  ["development", "Development", developmentFields],
  ["cost-basis", "Bought parts and insurance", costBasisFields],
  ["selling-price", "Selling prices", sellingPriceFields],
  ["maintenance", "Maintenance adjustments", maintenanceEntries],
  ["operating", "Operation", operatingFields],
  ["financing", "Loan", financingFields],
];

const HINTS: Partial<Record<FormField, string>> = {
  airframeWeight:
    "Weight of the airframe without engines, avionics and other bought parts. Hours and materials both scale on it.",
  vmax: "Top speed in level flight. Hours, materials and flight testing all rise with it.",
  productionQuantity:
    "Aircraft built over five years. More aircraft raise the total hours but lower the hours for each.",
  prototypeCount: "Aircraft built for testing before production.",
  certificationFactor:
    "Scales hours and materials for the certification basis. 1 leaves them unchanged.",
  complexFlapFactor:
    "Raise above 1 for a complex flap system. 1 is a simple one.",
  compositeFraction:
    "Composite share from 0 to 1. Manufacturing hours rise by 25% at full composite construction. Gudmundsson (2013), Eq. 2-4.",
  pressurizationFactor:
    "Raise above 1 for a pressurized cabin. 1 is unpressurized.",
  taperFactor:
    "Lower below 1 for a wing without taper, which needs less tooling.",
  projectYears:
    "Time the engineering hours are spread over. It sets how many engineers are needed.",
  workWeeks: "Weeks each engineer works in a year.",
  workHours: "Hours each engineer works in a week.",
  engineeringRate:
    "Pay for an engineering hour, before the overhead multiplier.",
  toolingRate: "Pay for a tooling hour, before the overhead multiplier.",
  manufacturingRate:
    "Pay for a manufacturing hour, before the overhead multiplier.",
  cpiFactor:
    "Price level today over the price level in 2012. 1 keeps 2012 dollars.",
  engineCount: "Engines on one aircraft.",
  enginePower: "Rated power of one engine. The engine cost scales on it.",
  liabilityInsurance:
    "Added to the cost of production to give the lowest selling price.",
  fixedGearDiscount:
    "Taken off for each aircraft whose landing gear does not retract.",
  engineCostFactor: "Price of an engine for each horsepower it is rated at.",
  propellerCostFactor: "Price of one propeller.",
  avionicsCost: "Avionics bought for each aircraft.",
  technicianRate: "Pay for a maintenance hour.",
  flightHours: "Hours one aircraft flies in a year.",
  storageRate: "Hangar or parking for one month.",
  fuelPrice: "Price of a gallon of fuel.",
  fuelFlow: "Fuel burned in an hour of cruise by all engines together.",
  pilotCount: "Pilots paid for each flight hour.",
  crewRate: "Pay for one pilot for one flight hour. 0 is an owner who flies.",
  inspectionCost: "The annual inspection.",
  insuranceBase:
    "Part of the insurance that does not depend on the aircraft value.",
  insuranceRate: "Share of the aircraft value paid for insurance each year.",
  overhaulRate: "Set aside for each engine in every hour flown.",
  sellingPrice1: "The price the break-even in the results is given for.",
  sellingPrice2: "A second price to compare.",
  sellingPrice3: "A third price to compare.",
  loanPrincipal: "Leave it empty to borrow the lowest selling price.",
  loanTerm: "Years to pay the loan back.",
  interestRate: "Interest charged each year on what is still owed.",
};

const MAINTENANCE_HINT =
  "Maintenance hours added for each flight hour. A negative number takes hours off.";

export default function CostAnalysis() {
  const [values, setValues] = useState<FormValues>(DEFAULT_VALUES);
  const [submitted, setSubmitted] = useState<CostAnalysisRequest>(() =>
    toRequest(DEFAULT_VALUES)
  );
  const [view, setView] = usePersistentState<ViewState>(
    "kenya-one:cost:view",
    DEFAULT_VIEW
  );
  const errors = useMemo(() => validate(values), [values]);
  const wrong = Object.keys(errors).length;
  const changed =
    wrong > 0 || JSON.stringify(toRequest(values)) !== JSON.stringify(submitted);

  const query = useQuery({
    queryKey: ["cost-analysis", submitted],
    queryFn: () => getCalculationClient().costAnalysis(submitted),
    staleTime: 5 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  const result = query.data;

  const toggleSection = (key: string, open: boolean) =>
    setView((current) => {
      if (current.openSections.includes(key) === open) return current;
      return {
        ...current,
        openSections: open
          ? [...current.openSections, key]
          : current.openSections.filter((entry) => entry !== key),
      };
    });

  const first = result?.break_even.scenarios[0];
  const price = first && money(first.selling_price);

  return (
    <SheetFrame
      title={
        result
          ? `The lowest selling price is ${money(
              result.development.breakdown.minimum_selling_price
            )}`
          : "Cost"
      }
      note={
        first &&
        (first.feasible
          ? `Sold at ${price}, the project breaks even after ${formatNumber(
              first.units ?? 0
            )} aircraft.`
          : `Sold at ${price}, the project never breaks even.`)
      }
      attention={
        query.isError ? (
          <Attention
            title="The cost could not be calculated"
            action="Try again"
            onAction={() => void query.refetch()}
          >
            {query.error.message}
          </Attention>
        ) : changed ? (
          <Attention
            title={wrong ? `${wrong} to fix` : "The entries have changed"}
            action={wrong ? undefined : "Calculate again"}
            onAction={() => setSubmitted(toRequest(values))}
          >
            {wrong
              ? "The results still use the last complete entries."
              : "The results still use the entries from before."}
          </Attention>
        ) : null
      }
      results={[
        {
          label: "Lowest selling price",
          value: result
            ? money(result.development.breakdown.minimum_selling_price)
            : null,
          hint: {
            body: "What one aircraft costs to produce, plus the liability insurance.",
          },
        },
        {
          label: "One flight hour",
          value: result
            ? formatCurrency(result.operating.cost_per_flight_hour, 2)
            : null,
          hint: { body: "The cost of one year over the hours flown in it." },
        },
      ]}
      entries={SECTIONS.map(([key, title, fields]) => (
        <InputSection
          key={key}
          title={title}
          open={view.openSections.includes(key)}
          onToggle={(open) => toggleSection(key, open)}
          unresolved={fields.filter(([field]) => errors[field]).length}
        >
          {fields.map(([field, label, unit]) => (
            <EntryRow
              key={field}
              id={field}
              spec={{ label, unit, body: HINTS[field] ?? MAINTENANCE_HINT }}
              value={values[field]}
              error={errors[field] ?? null}
              onChange={(raw) =>
                setValues((current) => ({ ...current, [field]: raw }))
              }
            />
          ))}
        </InputSection>
      ))}
    >
      {result ? <CostResults inputs={submitted} result={result} /> : null}
      {query.isPending ? <p className="m-0">Calculating…</p> : null}
    </SheetFrame>
  );
}
