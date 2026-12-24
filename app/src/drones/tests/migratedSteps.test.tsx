import { screen } from "@testing-library/react";

import { selectedAirfoil, wingReynolds } from "../model/airfoil";
import { constraintAnalysis } from "../model/constraints";
import { controlAnalysis } from "../model/controls";
import { droneCostSummary } from "../model/cost";
import { geometryOf } from "../model/designFields";
import { dragBuildup } from "../model/dragBuildup";
import { flightEnvelope } from "../model/envelope";
import { setStudyStore } from "../storage/studyStore";
import { FLYING_WING } from "./fixtures";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

test("airfoil selection supports reflexed 5-digit NACA sections and computes cruise Reynolds numbers", () => {
  const { draft } = testStudy({
    ...FLYING_WING,
    airfoilDesignation: "23112",
  });
  const airfoil = selectedAirfoil(draft, 12);
  expect(airfoil.error).toBeNull();
  expect(airfoil.section?.designation).toBe("23112");
  expect(
    airfoil.section?.theory.momentCoefficientQuarterChord
  ).toBeGreaterThan(-0.02);

  const re = wingReynolds(draft, geometryOf(draft));
  expect(re).not.toBeNull();
  expect(re!.macRe).toBeGreaterThan(500_000);
  expect(re!.mach).toBeLessThan(0.1);
});

test("component drag build-up computes CD0 and equivalent Cfe without piston cooling drag", () => {
  const { draft } = testStudy(FLYING_WING);
  const result = dragBuildup(draft);
  expect(result.status).toBe("ok");
  if (result.status !== "ok") return;
  expect(result.totalCd0).toBeGreaterThan(0.005);
  expect(result.totalCd0).toBeLessThan(0.05);
  expect(result.equivalentCfe).toBeCloseTo(
    (result.totalCd0 * result.wingAreaM2) / result.wettedM2,
    8
  );
});

test("V-n flight envelope computes manoeuvre speeds and Pratt gust load factors", () => {
  const { draft } = testStudy(FLYING_WING);
  const env = flightEnvelope(draft);
  expect(env.status).toBe("ok");
  if (env.status !== "ok") return;
  expect(env.vsKmh).toBeLessThan(env.vaKmh);
  expect(env.vcKmh).toBeLessThan(env.vdKmh);
  expect(env.governingLimitG).toBeGreaterThanOrEqual(3.8);
  expect(env.ultimateLoadFactor).toBeCloseTo(1.5 * env.governingLimitG, 8);
});

test("SI constraint analysis derives UAV wing loading bounds from the design", () => {
  const { draft } = testStudy(FLYING_WING);
  const analysis = constraintAnalysis(draft);
  expect(analysis.status).toBe("ok");
  if (analysis.status !== "ok") return;
  expect(analysis.points.length).toBe(41);
  expect(analysis.points[0].wingLoadingKgM2).toBeLessThan(
    analysis.currentWingLoadingKgM2
  );
  expect(analysis.requiredAtDesign.bindingWPerKg).toBeGreaterThan(0);
});

test("control sizing computes roll rate, time to 45 deg bank, and VLM neutral point", () => {
  const { draft } = testStudy(FLYING_WING);
  const ctrl = controlAnalysis(draft);
  expect(ctrl.status).toBe("ok");
  if (ctrl.status !== "ok") return;
  expect(ctrl.rollDerivativeClDa).toBeGreaterThan(0);
  expect(ctrl.steadyRollRateDegS).toBeGreaterThan(20);
  expect(ctrl.timeTo45DegS).toBeGreaterThan(0);
  expect(ctrl.neutralPointMm).toBeGreaterThan(0);
});

test("drone BOM cost sums priced lines and calculates hourly battery depreciation", () => {
  const { draft } = testStudy({
    ...FLYING_WING,
    costAirframeUsd: "1200",
    costPropulsionUsd: "600",
    costAvionicsUsd: "800",
    costBatteryUsd: "400",
    costBatteryCycles: "200",
    costMaintenanceUsdHr: "15",
  });
  const cost = droneCostSummary(draft);
  expect(cost.flyawayUsd).toBe(3000);
  expect(cost.batteryPerFlightUsd).toBeCloseTo(2, 6);
  expect(cost.operatingPerHourUsd).toBeGreaterThan(15);
  expect(cost.operatingPerKmUsd).toBeGreaterThan(0);
});

test("new vertical steps render cleanly in the drone workspace", async () => {
  const study = testStudy(FLYING_WING);

  renderDrones("/drag", study);
  expect(
    await screen.findByText("Drag without lift, by component")
  ).toBeVisible();

  renderDrones("/envelope", study);
  expect(
    await screen.findByRole("img", { name: /^Load factor against airspeed/ })
  ).toBeVisible();

  renderDrones("/constraints", study);
  expect(
    await screen.findByRole("img", {
      name: /^Power needed against wing loading/,
    })
  ).toBeVisible();

  renderDrones("/controls", study);
  expect(
    await screen.findByText("Roll, longitudinal trim, and tail volumes")
  ).toBeVisible();

  renderDrones("/cost", study);
  expect(
    await screen.findByText(/^Enter part quotes to add up the unit cost/)
  ).toBeVisible();
});
