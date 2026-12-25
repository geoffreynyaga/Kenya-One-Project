import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import MTOWSizing from "./MTOWSizing";
import SrefDesign from "../sref/SrefDesign";
import Range from "../performance/range/Range";

it("sizes a crewed electric design across the three sheets and withholds unresolved range", () => {
  const store = createStore();
  const client = new QueryClient();
  const sheet = (page: React.ReactNode) => (
    <QueryClientProvider client={client}>
      <Provider store={store}>{page}</Provider>
    </QueryClientProvider>
  );
  const { rerender } = render(sheet(<MTOWSizing />));
  const change = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(new RegExp("^" + label)), {
      target: { value },
    });
  change("Propulsion", "electric");
  const enter = (values: Record<string, string>) =>
    Object.entries(values).forEach(([label, value]) => change(label, value));
  enter({
    "Dry empty mass": "430",
    "Occupants and payload": "170",
    "Battery mass": "200",
    "Specific energy": "130",
    "Usable fraction": "1",
    "Drivetrain efficiency": "1",
  });
  expect(screen.getByText("800 kg")).toBeVisible();
  rerender(sheet(<SrefDesign />));
  enter({
    "Stall speed": "45",
    "Maximum lift coefficient": "1.6",
    "Continuous pack power": "20",
  });
  expect(screen.getByText("20 kW")).toBeVisible();
  rerender(sheet(<Range />));
  expect(screen.queryByText("Cruise range")).toBeNull();
  enter({ "Cruise speed": "83", "Cruise shaft power": "10000" });
  expect(screen.getByText("1.92 h")).toBeVisible();
  expect(screen.getByText("159.1 nm")).toBeVisible();
  change("Cruise shaft power", "30000");
  expect(screen.getByRole("alert")).toHaveTextContent("continuous shaft power");
  change("Cruise shaft power", " ");
  expect(screen.queryByText("Cruise range")).toBeNull();
  rerender(sheet(<MTOWSizing />));
  change("Battery mass", "");
  rerender(sheet(<Range />));
  expect(screen.getByRole("status")).toHaveTextContent("Battery mass");
  rerender(sheet(<MTOWSizing />));
  change("Propulsion", "fuel");
  expect(screen.queryByText("Electric takeoff mass")).toBeNull();
});
