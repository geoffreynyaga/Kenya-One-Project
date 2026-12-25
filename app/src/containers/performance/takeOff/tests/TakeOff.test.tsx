import { fireEvent, render, screen, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";

import {
  aspectRatioAtom,
  cd0Atom,
  clMaxAtom,
  committedStagesAtom,
  cruiseSpeedKnotsAtom,
  engineCountAtom,
  hubDiameterRatioAtom,
  mtowLbAtom,
  oswaldEfficiencyAtom,
  propellerDiameterFtAtom,
  propEfficiencyCruiseAtom,
  propEfficiencyTakeoffAtom,
  rollingFrictionAtom,
  selectedEngineAtom,
  stallSpeedKcasAtom,
  takeoffGearDragAtom,
  vmaxKnotsAtom,
  wingLoadingOverrideAtom,
} from "../../../../domain/atoms";
import { openHint } from "../../../../testing/openHint";
import TakeOff from "../TakeOff";
import { WORKBOOK_INPUTS } from "./fixture";

vi.mock("plotly.js-basic-dist", () => ({ default: {} }));
vi.mock("react-plotly.js/factory", () => ({
  __esModule: true,
  default: () => () => null,
}));

beforeEach(() => window.localStorage.clear());

const ENTRY_KEY = "kenya-one:takeoff:entry:v2";

function renderFreshTakeoff() {
  return render(
    <Provider store={createStore()}>
      <TakeOff />
    </Provider>
  );
}

function renderTakeoffWithSelectedEngine() {
  const store = createStore();
  store.set(selectedEngineAtom, {
    number: 1,
    name: "Example 180",
    ratedHp: 180,
    rpm: 2700,
  });
  return render(
    <Provider store={store}>
      <TakeOff />
    </Provider>
  );
}

function renderValidTakeoff() {
  window.localStorage.setItem(
    ENTRY_KEY,
    JSON.stringify({
      propEfficiencyMax: WORKBOOK_INPUTS.propEfficiencyMax,
      rollingCl: WORKBOOK_INPUTS.rollingCl,
      propEfficiencyRapid: WORKBOOK_INPUTS.propEfficiencyRapid,
      obstacleHeightFt: WORKBOOK_INPUTS.obstacleHeightFt,
    })
  );
  const store = createStore();
  store.set(mtowLbAtom, WORKBOOK_INPUTS.mtowLb);
  store.set(clMaxAtom, WORKBOOK_INPUTS.clMax);
  store.set(stallSpeedKcasAtom, WORKBOOK_INPUTS.stallSpeedKcas);
  store.set(aspectRatioAtom, WORKBOOK_INPUTS.aspectRatio);
  store.set(vmaxKnotsAtom, WORKBOOK_INPUTS.maxSpeedKcas);
  store.set(cruiseSpeedKnotsAtom, WORKBOOK_INPUTS.cruiseSpeedKcas);
  store.set(propEfficiencyCruiseAtom, WORKBOOK_INPUTS.propEfficiencyCruise);
  store.set(propEfficiencyTakeoffAtom, WORKBOOK_INPUTS.propEfficiencyTakeoff);
  store.set(engineCountAtom, WORKBOOK_INPUTS.engineCount);
  store.set(oswaldEfficiencyAtom, WORKBOOK_INPUTS.oswaldEfficiency);
  store.set(cd0Atom, WORKBOOK_INPUTS.cdMin);
  store.set(propellerDiameterFtAtom, WORKBOOK_INPUTS.propellerDiameterFt);
  store.set(hubDiameterRatioAtom, WORKBOOK_INPUTS.hubDiameterRatio);
  store.set(
    wingLoadingOverrideAtom,
    WORKBOOK_INPUTS.mtowLb / (WORKBOOK_INPUTS.wingAreaM2 * 10.7639)
  );
  store.set(rollingFrictionAtom, WORKBOOK_INPUTS.groundFrictionCoefficient);
  store.set(
    takeoffGearDragAtom,
    WORKBOOK_INPUTS.cdTakeoff - WORKBOOK_INPUTS.cdMin
  );
  store.set(selectedEngineAtom, {
    number: 4,
    name: "IO-540-D",
    ratedHp: WORKBOOK_INPUTS.maxRatedPowerBhp / WORKBOOK_INPUTS.engineCount,
    rpm: 2700,
  });
  store.set(committedStagesAtom, {
    mtow: true,
    sref: true,
    performance: false,
    wingAndAirfoil: false,
    drag: false,
    vn: false,
    detailedWeights: false,
    wingStructural: false,
    costs: false,
  });
  return render(
    <Provider store={store}>
      <TakeOff />
    </Provider>
  );
}

const result = (label: string) =>
  screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;

/** What the blocked result lists under one sheet. */
const needsUnder = (sheet: string) =>
  screen.getByText(sheet, { selector: "section dt" }).nextElementSibling;

describe("TakeOff", () => {
  it("withholds every result on a fresh install", () => {
    renderFreshTakeoff();

    expect(
      screen.getByRole("heading", { name: "This result waits for:" })
    ).toBeInTheDocument();
    expect(screen.queryByText("Ground run by three methods")).toBeNull();
    expect(screen.queryByText("Takeoff distance")).toBeNull();
    expect(
      document.querySelector("#to-propellerDiameterFt")
    ).toHaveAttribute("aria-invalid", "true");
  });

  it("sends the reader to the sheet that settles each missing quantity", () => {
    renderFreshTakeoff();

    // The run efficiency is entered on Wing area and is read-only here.
    expect(needsUnder("Wing area")).toHaveTextContent(/efficiency on the run/i);
    expect(needsUnder("Takeoff weight")).toHaveTextContent(/takeoff weight/i);
  });

  it("never shows the value of a carried input before it is confirmed", () => {
    renderFreshTakeoff();

    fireEvent.click(screen.getByText("From other sheets"));

    for (const label of [
      "Wing area",
      "Design weight",
      "Installed power",
      "Efficiency at cruise",
      "Efficiency on the run",
    ])
      expect(screen
          .getByText(label, { selector: "form span" })
          .closest(".shadow-carried")).toHaveTextContent(
        "Not confirmed"
      );
    expect(document.querySelector("#to-propEfficiencyCruise")).toBeNull();
    expect(document.querySelector("#to-propEfficiencyTakeoff")).toBeNull();
  });

  it("offers a selected-engine diameter estimate as provisional", () => {
    const { container } = renderTakeoffWithSelectedEngine();
    const input = container.querySelector<HTMLInputElement>(
      "#to-propellerDiameterFt"
    )!;
    const row = input.parentElement!.parentElement!;

    expect(Number(input.value)).toBeCloseTo(5.86, 2);
    expect(within(row).getByText("Estimate.")).toBeInTheDocument();
    expect(
      openHint(within(row).getByTestId("help-to-propellerDiameterFt"))
    ).toHaveTextContent("5.49–6.23 ft");

    fireEvent.click(
      within(row).getByRole("button", { name: "Confirm Propeller diameter" })
    );
    expect(within(row).queryByText("Estimate.")).toBeNull();
  });

  it("shows the three ground runs, integration first", () => {
    renderValidTakeoff();

    const rows = screen.getAllByRole("row").slice(1, 4);
    expect(
      within(rows[0]).getByText("Numerical integration")
    ).toBeInTheDocument();
    expect(within(rows[1]).getByText("Equation of motion")).toBeInTheDocument();
    expect(within(rows[2]).getByText("Rapid estimation")).toBeInTheDocument();
  });

  it("moves the takeoff distance when the propeller grows", () => {
    const { container } = renderValidTakeoff();

    const before = result("Takeoff distance");
    const diameter = container.querySelector("#to-propellerDiameterFt")!;
    fireEvent.change(diameter, { target: { value: "8" } });

    expect(result("Takeoff distance")).not.toEqual(before);
  });

  it("tabulates every integration step, and marks the one the run is read off", () => {
    const { container } = renderValidTakeoff();

    const table = container.querySelector("main > div details table")!;
    const rows = table.querySelectorAll("tbody tr");
    expect(rows.length).toBeGreaterThanOrEqual(37);

    const marked = table.querySelectorAll("tbody tr.bg-studio-fill");
    expect(marked).toHaveLength(1);

    const num = (text: string | null | undefined) =>
      Number((text ?? "").replace(/[^0-9.]/g, ""));
    const distance = num(marked[0].querySelectorAll("td")[4].textContent);
    const groundRun = num(result("Ground run"));
    // Summary rounds to feet; the table rounds to tenths.
    expect(distance).toBeCloseTo(groundRun, 0);
  });

  it("keeps every cell reference inside a tooltip", () => {
    const { container } = renderValidTakeoff();

    const tooltips = container.querySelectorAll('[role="tooltip"]');
    tooltips.forEach((tooltip) => tooltip.remove());

    expect(container.textContent ?? "").not.toMatch(/workbook/i);
  });

  it("marks missing entries and withholds results", () => {
    const { container } = renderValidTakeoff();
    const diameter = container.querySelector<HTMLInputElement>(
      "#to-propellerDiameterFt"
    )!;

    fireEvent.change(diameter, { target: { value: "0" } });

    expect(diameter).toHaveAttribute("aria-invalid", "true");
    expect(screen.getAllByText("Use a value greater than 0.").length).toBeGreaterThan(0);
    expect(
      screen.getByRole("heading", { name: "This result waits for:" })
    ).toBeInTheDocument();
    expect(screen.queryByText("Takeoff distance")).toBeNull();
    expect(screen.queryByText("Ground run by three methods")).toBeNull();
  });

  it("explains a chart in its tooltip", () => {
    renderValidTakeoff();

    expect(
      openHint(screen.getByTestId("help-to-thrust-explainer"))
    ).toHaveTextContent("fitted propeller model");
  });
});
