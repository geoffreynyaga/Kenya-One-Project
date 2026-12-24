import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { batteryDistanceKm } from "../model/inputs";
import { firstEstimate } from "../model/sizing";
import { setStudyStore } from "../storage/studyStore";
import { FLYING_WING } from "./fixtures";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

const size = (changes: Record<string, string> = {}) =>
  firstEstimate(testStudy({ ...FLYING_WING, ...changes }).draft);
const solved = (changes: Record<string, string> = {}) => {
  const result = size(changes);
  if (result.status !== "ok")
    throw new Error(
      result.status === "failed" ? result.message : result.status
    );
  return result;
};

test("the estimate matches the electric sizing equation worked by hand", () => {
  // Raymer Eqs. 20.8 and 20.11 for the same aircraft, in metric units.
  const cd0 = 0.005 * (1.977 + 0.52 * 0.12);
  const liftToDrag = 0.5 * Math.sqrt((Math.PI * 8 * 0.8) / cd0);
  const battery = (120 * 9.80665) / (3.6 * 200 * 0.8 * 0.8 * liftToDrag);
  const takeoff = (5 + 1) / (1 - battery - 0.4);
  const result = solved();
  expect(result.liftToDrag).toBeCloseTo(liftToDrag, 10);
  expect(result.loadedKg).toBeCloseTo(takeoff, 8);
  expect(result.batteryKg).toBeCloseTo(battery * takeoff, 8);
});

test("the parts add up to the loaded mass", () => {
  const { items, loadedKg } = solved({ layout: "bwb", breakShare: "30", breakChord: "0.5", outerSweep: "0" });
  expect(items.reduce((sum, { kg }) => sum + kg, 0)).toBeCloseTo(loadedKg, 10);
});

test("a swapped battery covers the longer part only", () => {
  const distance = (changes: Record<string, string>) =>
    batteryDistanceKm(testStudy({ ...FLYING_WING, ...changes }).draft, 72);
  expect(distance({})).toBe(120);
  expect(distance({ pack: "replenished", returnKm: "80" })).toBe(80);
  expect(
    distance({ profile: "station-return", stationTime: "30" })
  ).toBeCloseTo(156, 10);
  expect(
    distance({ timeMeasure: "endurance", requiredTime: "150" })
  ).toBeCloseTo(180, 10);
});

test("a missing efficiency blocks the estimate and is named", () => {
  const result = size({ motorEfficiency: "" });
  expect(result).toMatchObject({
    status: "blocked",
    missing: [{ id: "motorEfficiency" }],
  });
});

test("a mission the battery cannot carry fails with a reason", () => {
  expect(size({ outboundKm: "900", returnKm: "900" }).status).toBe("failed");
});

test("an estimate stays provisional until it is confirmed", async () => {
  const user = userEvent.setup();
  const { friction: _, ...rest } = FLYING_WING;
  renderDrones("/sizing", testStudy(rest));
  expect(await screen.findByText("This result waits for:")).toBeVisible();
  expect(screen.getByLabelText(/^Friction coefficient \[?/)).toHaveValue(
    "0.0055"
  );
  expect(screen.getByText(/^Estimate\. /)).toBeVisible();
  expect(
    screen.getByRole("heading", { name: "1 estimate to confirm" })
  ).toBeVisible();
  await user.click(
    screen.getByRole("button", { name: "Confirm friction coefficient" })
  );
  expect(screen.queryByText(/^Estimate\. /)).toBeNull();
  expect(screen.getByText("Where the mass goes")).toBeVisible();
});

test("supports piston and jet Breguet sizing, P/W propulsion sizing, sweep curve, and Raymer check", () => {
  const piston = solved({
    propulsionType: "reciprocating",
    bsfcGKwh: "304.14",
    propulsionSizing: "ratio",
    aircraftPowerToWeight: "100",
    powerplantSpecificPower: "1500",
    raymerUasClass: "UAV_Small",
  });
  expect(piston.energyLabel).toBe("Fuel");
  expect(piston.propulsionType).toBe("reciprocating");
  expect(piston.requiredPowerW).toBeCloseTo(piston.loadedKg * 100, 3);
  expect(piston.sweep.length).toBe(101);
  expect(piston.emptyWeightCheck?.category).toBe("UAV_Small");

  const jet = solved({
    propulsionType: "jet",
    tsfcPerH: "1.2",
    propulsionSizing: "ratio",
    aircraftThrustToWeight: "0.35",
    powerplantThrustToWeight: "5",
    raymerUasClass: "UAV_Tac_Recce_or_UCAV",
  });
  expect(jet.energyLabel).toBe("Fuel");
  expect(jet.requiredThrustN).toBeGreaterThan(0);
  expect(jet.emptyWeightCheck?.category).toBe("UAV_Tac_Recce_or_UCAV");
});
