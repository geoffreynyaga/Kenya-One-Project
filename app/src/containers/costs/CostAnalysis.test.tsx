import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { setCalculationClient } from "../../api/client";
import type { CostAnalysisRequest, CostAnalysisResult } from "../../api/costAnalysis";
import { localCalculationClient } from "../../api/localCalculationClient";
import CostAnalysis from "./CostAnalysis";

vi.mock("plotly.js-basic-dist", () => ({ default: {} }));
vi.mock("react-plotly.js/factory", () => ({
  __esModule: true,
  default: () => () => null,
}));

const result: CostAnalysisResult = {
  warnings: [],
  development: {
    engineering_hours: 36699,
    tooling_hours: 23174,
    manufacturing_hours: 39282,
    engineers_required: 31.86,
    manufacturing_hours_per_aircraft: 39282,
    breakdown: {
      engineering: 0,
      development_support: 715609,
      flight_test: 63556,
      tooling: 0,
      certification: 779165,
      manufacturing_labor: 0,
      quality_control: 0,
      materials_and_equipment: 104854,
      fixed_gear_discount: -7500,
      engines: 90480,
      propellers: 6290,
      avionics: 15000,
      liability_insurance: 300000,
      fleet_purchases: 104270,
      total_to_produce: 988289,
      minimum_selling_price: 1288289,
    },
  },
  break_even: {
    fixed_cost: 779165,
    variable_cost: 509124,
    scenarios: [800000, 1200000, 1300000].map((sellingPrice) => ({
      selling_price: sellingPrice,
      units: 2.68,
      feasible: true,
    })),
    chart: [
      { units: 0, total_cost: 779165, fixed_cost: 779165, revenues: [0, 0, 0] },
    ],
  },
  financing: {
    principal: 1288289,
    monthly_payment: 26742.76,
    annual_payment: 320913.15,
  },
  operating: {
    maintenance_to_flight_hour_ratio: 0.17,
    maintenance: 1768,
    storage: 3000,
    fuel: 187976,
    insurance: 12500,
    inspection: 500,
    engine_overhaul: 10400,
    crew: 0,
    loan_repayment: 320913,
    total_per_year: 537057,
    cost_per_flight_hour: 516.4,
  },
};

const costAnalysisMock = vi.fn<(request: CostAnalysisRequest) => Promise<CostAnalysisResult>>();

beforeEach(() => {
  costAnalysisMock.mockResolvedValue(result);
  setCalculationClient({
    ...localCalculationClient,
    costAnalysis: costAnalysisMock,
  });
});

afterEach(() => {
  setCalculationClient(null);
  vi.clearAllMocks();
});

test("renders solver results and blocks incomplete inputs", async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <CostAnalysis />
    </QueryClientProvider>
  );

  expect(
    await screen.findByRole("heading", {
      name: "The lowest selling price is $1,288,289",
    })
  ).toBeInTheDocument();
  expect(screen.getByText("Hours and rates behind the labor costs")).toBeInTheDocument();
  expect(screen.getByLabelText("Engineering labor $/hr")).toHaveValue("0");
  expect(document.getElementById("liabilityInsurance")).toHaveValue(
    "300000"
  );
  expect(screen.queryByRole("button", { name: "Calculate again" })).toBeNull();

  const weight = document.getElementById("airframeWeight")!;
  fireEvent.change(weight, { target: { value: "" } });
  expect(screen.getByText("Enter a number.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Calculate again" })).toBeNull();
  expect(costAnalysisMock).toHaveBeenCalledTimes(1);

  fireEvent.change(weight, { target: { value: "2000" } });
  fireEvent.click(screen.getByRole("button", { name: "Calculate again" }));
  await waitFor(() => expect(costAnalysisMock).toHaveBeenCalledTimes(2));
  expect(costAnalysisMock.mock.lastCall?.[0].aircraft.airframe_weight_lb).toBe(
    2000
  );
});
