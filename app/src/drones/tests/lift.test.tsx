import survey from "../model/designs/vtol-survey.json";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { geometryOf } from "../model/designFields";
import { equipment, setupId, type Part } from "../model/equipment";
import { evaluate, type Evaluation } from "../model/evaluate";
import { writeChoices } from "../model/fields";
import { HARDWARE } from "../model/hardware";
import { LIFT_ID, LIFT_SYSTEMS, thrustToWeight } from "../model/liftSystem";
import { clashes } from "../model/packaging";
import type { Draft } from "../model/study";
import { setStudyStore } from "../storage/studyStore";
import { FLYING_WING } from "./fixtures";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

const VTOL = { launch: "vtol", lift: "separate", landing: "vertical" };
const KIT = "at5220-6s-380-18-16000";
const LIFT = "mn5008-340-18-6s";
const draftOf = (choices: Record<string, string>): Draft =>
  testStudy({ ...FLYING_WING, ...choices }).draft;
const solved = (draft: Draft) => {
  const result = evaluate(draft);
  expect(result.status).toBe("ok");
  return result as Evaluation;
};
const lifts = (draft: Draft, result: Evaluation | null = null): Part[] =>
  equipment(draft, geometryOf(draft), result).filter(
    ({ kind }) => kind === "lift"
  );
const found = ({ evidence }: Evaluation, id: string) =>
  evidence.find((item) => item.id === id)?.finding;

test("only an aircraft with separate lift rotors gets lift motors", () => {
  expect(lifts(draftOf({}))).toEqual([]);
  expect(lifts(draftOf({ ...VTOL, lift: "tilt" }))).toEqual([]);
  expect(lifts(draftOf(VTOL))).toHaveLength(4);
});

test("lift rotors start clear of the wing and of each other", () => {
  const draft = draftOf({ ...VTOL, hardwareId: KIT, [LIFT_ID]: LIFT });
  const geometry = geometryOf(draft);
  const parts = lifts(draft);
  const radius = parts[0].propDiameterMm! / 2000;
  const { chord, x } = geometry.wing!.stations[0];
  for (const { point, name } of parts)
    if (name.includes("front")) expect(point[0] + radius).toBeLessThan(x);
    else expect(point[0] - radius).toBeGreaterThan(x + chord / 2);
  const settled = parts.map((part) => ({ ...part, provisional: false }));
  expect(clashes(draft, geometry, settled)).toEqual([]);
  const [front, rear] = settled;
  expect(
    clashes(draft, geometry, [front, { ...rear, point: [...front.point] }])
  ).not.toEqual([]);
});

test("the mass of the lift motors is counted once they are chosen", () => {
  const without = draftOf({ ...VTOL, hardwareId: KIT });
  const before = solved(without);
  expect(found(before, "lift-motors")).toBe("not-checked");
  expect(lifts(without, before)[0].kg).toBeNull();

  const chosen = writeChoices(without, { [LIFT_ID]: LIFT });
  const after = solved(chosen);
  const { kg } = LIFT_SYSTEMS.find(({ id }) => id === LIFT)!;
  expect(after.items.find(({ label }) => label === "Lift rotors")?.kg).toBe(
    4 * kg
  );
  expect(after.loadedKg - before.loadedKg).toBeGreaterThan(4 * kg);
  expect(after.items.reduce((sum, item) => sum + item.kg, 0)).toBeCloseTo(
    after.loadedKg,
    8
  );
  expect(lifts(chosen, after).every((part) => part.kg === kg)).toBe(true);
  expect(found(after, "lift-motors")).toBeUndefined();
  expect(setupId(chosen)).not.toBe(setupId(without));
});

test("lift motors that are too weak or need another battery are not met", () => {
  const kit = HARDWARE.find(({ id }) => id === KIT)!;
  for (const system of LIFT_SYSTEMS) {
    const result = solved(
      draftOf({ ...VTOL, hardwareId: KIT, [LIFT_ID]: system.id })
    );
    expect(found(result, "lift-thrust")).toBe(
      thrustToWeight(system, result.takeoffKg) > 1 ? "met" : "not-met"
    );
    expect(found(result, "lift-supply")).toBe(
      system.volts === kit.battery.volts ? "met" : "not-met"
    );
    expect(result.comparable).toBe(false);
  }
});

test("lift motors are chosen on Equipment", async () => {
  const user = userEvent.setup();
  const study = testStudy({ ...FLYING_WING, ...VTOL, hardwareId: KIT });
  const { rows } = renderDrones("/equipment", study);
  await screen.findByText(/Choose the lift motors/);
  await user.selectOptions(screen.getByLabelText("Lift motors"), LIFT);
  await screen.findByText(/times the take-off weight/);
  expect(screen.queryByText(/Choose the lift motors/)).toBeNull();
  await vi.waitFor(() =>
    expect(rows.get(study.id)?.draft.choices[LIFT_ID]).toBe(LIFT)
  );
});

test("a confirmed layout with all lift rotors aft of the CG fails hover balance", () => {
  const draft = draftOf(survey);
  const fails = () => solved(draft).evidence.some(
    item => item.id === "hover-balance" && item.finding === "not-met"
  );
  expect(fails()).toBe(false);
  draft.choices["equipment.lift0.x"] = "450";
  draft.choices["equipment.lift2.x"] = "450";
  expect(fails()).toBe(true);
  expect(solved(draft).comparable).toBe(false);
});
