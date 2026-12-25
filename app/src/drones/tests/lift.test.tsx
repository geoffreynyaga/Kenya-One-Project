import survey from "../model/designs/vtol-survey.json";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { geometryOf } from "../model/designFields";
import { boomPairs } from "../model/boom";
import {
  equipment,
  placement,
  setupId,
  type Part,
} from "../model/equipment";
import { evaluate, type Evaluation } from "../model/evaluate";
import { writeChoices } from "../model/fields";
import { HARDWARE } from "../model/hardware";
import { LIFT_ID, LIFT_SYSTEMS, thrustToWeight } from "../model/liftSystem";
import { clashes, drawnDiscClashes } from "../model/packaging";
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

const TILT = { ...VTOL, lift: "tilt", hardwareId: KIT, [LIFT_ID]: LIFT };

test("lift motors stand at every corner that the cruise motors leave", () => {
  expect(lifts(draftOf({}))).toEqual([]);
  expect(lifts(draftOf({ ...VTOL, lift: "tail-sitter" }))).toEqual([]);
  expect(lifts(draftOf(VTOL))).toHaveLength(4);
});

test("a tilting front pair replaces the cruise motors and the front lift motors", () => {
  const draft = draftOf({ ...TILT, motorCount: "4" });
  const geometry = geometryOf(draft);
  const result = solved(draft);
  const parts = equipment(draft, geometry, result);
  const rotors = parts.filter(({ propDiameterMm }) => propDiameterMm);
  expect(rotors.map(({ id }) => id)).toEqual([
    "tilt0",
    "lift1",
    "tilt1",
    "lift3",
  ]);
  const kit = HARDWARE.find(({ id }) => id === KIT)!;
  const system = LIFT_SYSTEMS.find(({ id }) => id === LIFT)!;
  expect(rotors.map(({ benchKg }) => benchKg)).toEqual([
    kit.motor.testThrustG / 1000,
    system.test.thrustKg,
    kit.motor.testThrustG / 1000,
    system.test.thrustKg,
  ]);
  expect(parts.reduce((sum, { kg }) => sum + kg!, 0)).toBeCloseTo(
    result.takeoffKg,
    8
  );
  expect(result.items.find(({ label }) => label === "Lift rotors")?.kg).toBe(
    2 * system.kg
  );
  expect(boomPairs(parts).map((pair) => pair.map(({ id }) => id))).toEqual([
    ["tilt0", "lift1"],
    ["tilt1", "lift3"],
  ]);
  const settled = parts.map((part) => ({ ...part, provisional: false }));
  expect(drawnDiscClashes(settled)).toEqual([]);
  const hits = clashes(draft, geometry, settled).filter(({ ids }) =>
    ids.some((id) => id.startsWith("tilt") || id.startsWith("lift"))
  );
  expect(hits).toEqual([]);
});

test("a tilting pair counts towards the hover only once it is chosen", () => {
  const { hardwareId, ...open } = TILT;
  const without = solved(draftOf(open));
  expect(found(without, "tilting-motors")).toBe("not-checked");
  expect(found(without, "lift-thrust")).toBeUndefined();
  const chosen = solved(draftOf({ ...open, hardwareId }));
  expect(found(chosen, "tilting-motors")).toBeUndefined();
  expect(found(chosen, "lift-thrust")).toBeDefined();
});

test.each(["1", "2", "3", "4"])(
  "lift and cruise propellers stay apart with %s cruise motors",
  (motorCount) => {
    for (const span of ["3", "4"])
      for (const lift of ["separate", "tilt"]) {
        const draft = draftOf({ ...TILT, lift, motorCount, span });
        const parts = equipment(draft, geometryOf(draft), null);
        const meeting = drawnDiscClashes(parts).filter(({ ids }) =>
          ids.some((id) => id.startsWith("lift"))
        );
        expect(meeting).toEqual([]);
      }
  }
);

test("overlapping propellers are moved apart from Equipment", async () => {
  const user = userEvent.setup();
  const choices = { ...FLYING_WING, ...TILT, lift: "separate" };
  const { draft } = testStudy(choices);
  const parts = equipment(draft, geometryOf(draft), solved(draft));
  const drive = parts.find(({ id }) => id === "motor0")!;
  const lift = parts.find(({ id }) => id === "lift0")!;
  const study = testStudy({
    ...choices,
    ...placement("lift0", [drive.point[0], drive.point[1], lift.point[2]]),
  });
  const { rows } = renderDrones("/equipment", study);
  await screen.findByText(/Propellers overlap/);
  await user.click(
    screen.getByRole("button", { name: "Move the lift motors clear" })
  );
  await vi.waitFor(() =>
    expect(rows.get(study.id)?.draft.choices).not.toHaveProperty([
      "equipment.lift1.y",
    ])
  );
  expect(screen.queryByText(/Propellers overlap/)).toBeNull();
});

test("both motors of a boom stay the same distance out", () => {
  const across = (draft: Draft) =>
    boomPairs(equipment(draft, geometryOf(draft), null)).map((pair) =>
      pair.map(({ point }) => point[1])
    );
  const moved = {
    ...placement("lift1", [0.8, -0.9, 0.04]),
    ...placement("lift3", [0.8, 0.9, 0.04]),
  };
  const saved = [
    [-0.9, -0.9],
    [0.9, 0.9],
  ];
  expect(across(draftOf({ ...VTOL, hardwareId: KIT, ...moved }))).toEqual(saved);
  expect(across(draftOf({ ...TILT, ...moved }))).toEqual(saved);
  // A front position saved on its own by an older study.
  expect(
    across(draftOf({ ...TILT, ...moved, "equipment.tilt0.y": "-630.75" }))
  ).toEqual(saved);
  expect(
    across(draftOf({ ...TILT, ...placement("tilt0", [-0.3, -0.7, 0]) }))[0]
  ).toEqual([-0.7, -0.7]);
});

test.each(["1", "2", "3"])(
  "an X layout keeps the lift motors square with %s cruise motors",
  (motorCount) => {
    for (const layout of ["flying-wing", "conventional"])
      for (const lift of ["separate", "tilt"]) {
        const draft = draftOf({
          ...TILT,
          lift,
          layout,
          motorCount,
          liftLayout: "x",
          "equipment.lift1.y": "-1200",
        });
        const geometry = geometryOf(draft);
        const parts = equipment(draft, geometry, null);
        const [left, right] = boomPairs(parts);
        const [front, rear] = left.map(({ point }) => point);
        expect(rear[0] - front[0]).toBeCloseTo(-2 * front[1], 8);
        expect(rear[1]).toBe(front[1]);
        expect(right.map(({ point }) => point[1])).toEqual([-front[1], -front[1]]);
        expect(drawnDiscClashes(parts)).toEqual([]);
        const settled = parts.map((part) => ({ ...part, provisional: false }));
        const hits = clashes(draft, geometry, settled).filter(({ ids }) =>
          ids.some((id) => id.startsWith("tilt") || id.startsWith("lift"))
        );
        expect(hits).toEqual([]);
      }
  }
);

test.each(["1", "2", "3"])(
  "an H layout starts longer front to rear with %s cruise motors",
  (motorCount) => {
    for (const layout of ["flying-wing", "conventional"])
      for (const span of ["2", "3", "4"])
        for (const lift of ["separate", "tilt"]) {
          const draft = draftOf({ ...TILT, layout, lift, motorCount, span });
          const parts = equipment(draft, geometryOf(draft), null);
          const [front, rear] = boomPairs(parts)[0].map(({ point }) => point);
          expect(rear[0] - front[0]).toBeGreaterThan(-2 * front[1]);
          expect(drawnDiscClashes(parts)).toEqual([]);
        }
  }
);

test("moving a lift motor of an X layout moves all four out", () => {
  const x = { ...VTOL, hardwareId: KIT, liftLayout: "x" };
  const saved = lifts(draftOf(x)).map(({ id, point }) => ({ id, point }));
  const entries = Object.assign(
    {},
    ...saved.map(({ id, point }) => placement(id, point, ["x", "z"]))
  );
  for (const id of ["lift1", "lift3"])
    entries[`equipment.${id}.x`] = String(Number(entries[`equipment.${id}.x`]) + 200);
  const moved = lifts(draftOf({ ...x, ...entries }));
  moved.forEach(({ point, provisional }, i) => {
    expect(Math.abs(point[1]) - Math.abs(saved[i].point[1])).toBeCloseTo(0.1, 4);
    expect(provisional).toBe(false);
  });
});

test("the X layout is picked on Layout and only named on Equipment", async () => {
  const user = userEvent.setup();
  const study = testStudy({ ...FLYING_WING, ...VTOL, hardwareId: KIT });
  const { rows, unmount } = renderDrones("/layout", study);
  expect(await screen.findByRole("radio", { name: /H layout/ })).toBeChecked();
  await user.click(screen.getByRole("radio", { name: /X layout/ }));
  await vi.waitFor(() =>
    expect(rows.get(study.id)?.draft.choices.liftLayout).toBe("x")
  );
  unmount();
  renderDrones("/equipment", rows.get(study.id));
  expect(await screen.findByRole("link", { name: "X layout" })).toHaveAttribute(
    "href",
    `/drones/${study.id}/layout`
  );
});

test("the tilting pair is picked on Layout and only named on Equipment", async () => {
  const user = userEvent.setup();
  const study = testStudy({ ...FLYING_WING, ...VTOL, hardwareId: KIT });
  const { rows, unmount } = renderDrones("/layout", study);
  await user.click(
    await screen.findByRole("radio", { name: /Tilting front rotors/ })
  );
  await vi.waitFor(() =>
    expect(rows.get(study.id)?.draft.choices.lift).toBe("tilt")
  );
  unmount();
  renderDrones("/equipment", rows.get(study.id));
  await screen.findByLabelText("Rear lift motors");
  expect(
    screen.getByRole("link", { name: "Tilting front rotors" })
  ).toHaveAttribute("href", `/drones/${study.id}/layout`);
  expect(screen.queryByRole("radiogroup", { name: "Cruise motors" })).toBeNull();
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
      system.volts === kit.battery.volts &&
        4 * system.test.amps <= (kit.battery.pulseA ?? kit.battery.maxA)
        ? "met"
        : "not-met"
    );
    expect(result.comparable).toBe(false);
  }
});

test("lift motors are chosen on Equipment", async () => {
  const user = userEvent.setup();
  const study = testStudy({ ...FLYING_WING, ...VTOL, hardwareId: KIT });
  const { rows } = renderDrones("/equipment", study);
  await screen.findByText(/Choose the lift motors/);
  expect(screen.getByText("Takeoff mass (MTOW)")).toBeVisible();
  const select = screen.getByLabelText("Lift motors");
  const defaultValues = within(select)
    .getAllByRole("option")
    .map((option) => (option as HTMLOptionElement).value);
  expect(defaultValues).not.toContain("mn3508-580-14-4s");
  expect(defaultValues).toContain(LIFT);
  await user.selectOptions(select, LIFT);
  await screen.findByText(/times the takeoff weight/);
  expect(screen.queryByText(/Choose the lift motors/)).toBeNull();
  await vi.waitFor(() =>
    expect(rows.get(study.id)?.draft.choices[LIFT_ID]).toBe(LIFT)
  );
});

test("lift motors below MTOW stay hidden until the user asks to show them", async () => {
  const user = userEvent.setup();
  const study = testStudy({ ...FLYING_WING, ...VTOL, hardwareId: KIT });
  renderDrones("/equipment", study);
  const select = await screen.findByLabelText("Lift motors");
  const before = within(select)
    .getAllByRole("option")
    .map((option) => (option as HTMLOptionElement).value);
  expect(before).not.toContain("mn3508-580-14-4s");

  await user.click(
    screen.getByRole("checkbox", { name: /Show motors below MTOW/ })
  );
  const after = within(select)
    .getAllByRole("option")
    .map((option) => (option as HTMLOptionElement).value);
  expect(after).toContain("mn3508-580-14-4s");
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

test("VTOL layout adjusts H/X layout and independent front, rear and boom dimensions", async () => {
  const user = userEvent.setup();
  const study = testStudy({ ...FLYING_WING, ...VTOL, hardwareId: KIT, [LIFT_ID]: LIFT });
  const { rows } = renderDrones("/equipment", study);

  await user.click(await screen.findByRole("button", { name: "VTOL layout" }));
  expect(screen.getByRole("radiogroup", { name: "Cruise motors" })).toBeVisible();

  const frontInput = screen.getByRole("textbox", { name: /^Front motors/ });
  const rearInput = screen.getByRole("textbox", { name: /^Rear motors/ });
  const boomInput = screen.getByRole("textbox", { name: /^Boom from centre/ });

  await user.clear(frontInput);
  await user.type(frontInput, "-200");
  await user.clear(rearInput);
  await user.type(rearInput, "900");
  await user.clear(boomInput);
  await user.type(boomInput, "450");

  await vi.waitFor(() => {
    const choices = rows.get(study.id)?.draft.choices;
    expect(choices?.["equipment.lift0.x"]).toBe("-200");
    expect(choices?.["equipment.lift2.x"]).toBe("-200");
    expect(choices?.["equipment.lift1.x"]).toBe("900");
    expect(choices?.["equipment.lift3.x"]).toBe("900");
    expect(choices?.["equipment.lift1.y"]).toBe("-450");
    expect(choices?.["equipment.lift3.y"]).toBe("450");
  });

  await user.click(
    screen.getByRole("button", { name: "Reset suggested positions" })
  );
  await vi.waitFor(() => {
    const choices = rows.get(study.id)?.draft.choices;
    expect(choices?.["equipment.lift0.x"]).toBeUndefined();
    expect(choices?.["equipment.lift1.y"]).toBeUndefined();
  });

  await user.click(screen.getByRole("button", { name: "X layout" }));
  await vi.waitFor(() =>
    expect(rows.get(study.id)?.draft.choices.liftLayout).toBe("x")
  );
});

test("Motors falls back to initial sizing estimated MTOW when mission weights have not closed", async () => {
  // Missing reserveShare blocks evaluateFlight while firstEstimate still solves.
  const study = testStudy({
    ...FLYING_WING,
    ...VTOL,
    reserveShare: "",
  });
  renderDrones("/equipment", study);
  expect(await screen.findByText("Estimated MTOW")).toBeVisible();
  expect(
    screen.getByText(/Initial sizing estimate\. Updates once detailed mission weights close\./)
  ).toBeVisible();
  const select = screen.getByLabelText("Lift motors");
  const texts = within(select)
    .getAllByRole("option")
    .map((option) => option.textContent ?? "");
  expect(texts.some((text) => text.includes("est. MTOW"))).toBe(true);
});

test("suggested lift booms centre on the longitudinal CG and move with it", () => {
  const cleanSurvey = Object.fromEntries(
    Object.entries(survey).filter(([key]) => !key.startsWith("equipment.lift"))
  );
  const base = draftOf(cleanSurvey);
  const geometry = geometryOf(base);
  const result = solved(base);
  const parts = equipment(base, geometry, result);
  const nonLift = parts.filter(({ kind }) => kind !== "lift");
  const totalKg = nonLift.reduce((sum, part) => sum + part.kg!, 0);
  const cgX =
    nonLift.reduce((sum, part) => sum + part.point[0] * part.kg!, 0) / totalKg;
  const [front, rear] = boomPairs(parts)[0].map(({ point }) => point);
  expect((front[0] + rear[0]) / 2).toBeCloseTo(cgX, 5);

  // Move the battery 150 mm forward and check that the boom centre follows CG.
  const battery = parts.find(({ id }) => id === "battery")!;
  const shifted = writeChoices(base, {
    "equipment.battery.x": String((battery.point[0] - 0.15) * 1000),
  });
  const shiftedParts = equipment(shifted, geometry, result);
  const shiftedNonLift = shiftedParts.filter(({ kind }) => kind !== "lift");
  const shiftedCgX =
    shiftedNonLift.reduce((sum, part) => sum + part.point[0] * part.kg!, 0) /
    shiftedNonLift.reduce((sum, part) => sum + part.kg!, 0);
  expect(shiftedCgX).toBeLessThan(cgX);
  const [shiftedFront, shiftedRear] = boomPairs(shiftedParts)[0].map(
    ({ point }) => point
  );
  expect((shiftedFront[0] + shiftedRear[0]) / 2).toBeCloseTo(shiftedCgX, 5);
  expect(shiftedFront[0]).toBeLessThan(front[0]);
});

test("a hover estimate looks unresolved until it is confirmed", async () => {
  renderDrones("/energy", testStudy({ ...FLYING_WING, ...VTOL }));
  const hoverTime = await screen.findByRole("textbox", { name: /^Hover time/ });
  expect(hoverTime).toHaveAttribute("data-waiting", "true");
  await userEvent.click(
    screen.getByRole("button", { name: "Confirm hover time" })
  );
  expect(hoverTime).toHaveAttribute("data-waiting", "false");
});
