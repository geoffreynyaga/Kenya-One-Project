import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Box3, Vector3 } from "three";
import { geometryOf } from "../model/designFields";
import {
  balance,
  drawnSize,
  equipment,
  fittedKey,
  overlaps,
  placement,
  setupId,
  type Kind,
} from "../model/equipment";
import { evaluate } from "../model/evaluate";
import { writeChoices } from "../model/fields";
import { clashes, pointMass } from "../model/packaging";
import { cadOmission } from "../model/cad";
import { AVIONICS_PARTS } from "../model/referenceParts";
import { LEGEND, PROPELLER } from "../ui/equipmentLegend";
import { bodyCutAt } from "../model/geometry";
import { startsOf } from "../model/starts";
import { setStudyStore } from "../storage/studyStore";
import { FLYING_WING } from "./fixtures";
import { testStudy, renderDrones } from "./renderDrones";
import { measuredModel, partModel } from "../ui/equipmentModels";
afterEach(() => setStudyStore(null));

test.each(["1", "2", "4"])("mass is conserved for %s motors", (motorCount) => {
  const { draft } = testStudy({ ...FLYING_WING, motorCount });
  const g = geometryOf(draft);
  const result = evaluate(draft);
  if (result.status !== "ok") throw Error(result.status);
  const initial = equipment(draft, g, result);
  expect(balance(initial)).toBeNull();
  expect(initial.filter((p) => p.kind === "esc")).toHaveLength(
    Number(motorCount)
  );
  const confirmed = writeChoices(
    draft,
    Object.assign({}, ...initial.map((p) => placement(p.id, p.point)))
  );
  const parts = equipment(confirmed, g, result);
  expect(parts.reduce((s, p) => s + p.kg!, 0)).toBeCloseTo(result.takeoffKg, 8);
  expect(
    equipment(confirmed, g, result, true).reduce((s, p) => s + p.kg!, 0)
  ).toBeCloseTo(result.takeoffKg - 5, 8);
  const x = balance(parts)![0];
  const moved = writeChoices(confirmed, {
    "equipment.battery.x": String(
      Number(confirmed.choices["equipment.battery.x"]) + 100
    ),
  });
  expect(balance(equipment(moved, g, result))![0] - x).toBeCloseTo(
    (0.1 * result.batteryKg) / result.takeoffKg,
    8
  );
  expect(
    balance(
      equipment(writeChoices(moved, { "equipment.battery.x": "" }), g, result)
    )
  ).toBeNull();
  expect(balance(equipment(moved, g, null))).toBeNull();
});

test("the equipment step confirms component stations and shows the CG", async () => {
  const user = userEvent.setup();
  renderDrones("/equipment", testStudy(FLYING_WING));
  await user.click(await screen.findByRole("button", { name: /Confirm layout/ }));
  expect(await screen.findByText("Centre of gravity")).toBeVisible();
  await user.click(screen.getByRole("button", { name: /Radio receiver/ }));
  expect(screen.getByLabelText("Aft mm")).toBeVisible();
});

const FITTED = {
  [fittedKey("companion")]: "yes",
  [fittedKey("powerboard")]: "yes",
};

test("every part has a true-scale model before any hardware is chosen", () => {
  const { draft } = testStudy({ ...FLYING_WING, ...FITTED, payloadLength: "" });
  const preview = writeChoices(draft, { payloadLength: "300" });
  const result = evaluate(testStudy({ ...FLYING_WING, ...FITTED }).draft);
  if (result.status !== "ok") throw Error(result.status);
  for (const mass of [result, null]) {
    const parts = equipment(draft, geometryOf(draft), mass, false, preview);
    expect(parts.map((p) => p.kind)).toEqual(
      expect.arrayContaining(["companion", "powerboard", "cargo", "motor"])
    );
    for (const part of parts.filter((p) => !pointMass(p))) {
      expect(part.sizeMm).toBeNull();
      expect(drawnSize(part)).not.toBeNull();
      expect(measuredModel(part, 1).children.length).toBeGreaterThan(1);
      expect(cadOmission(draft, part)).not.toBeNull();
    }
    const drawn = parts.map((p) => ({ ...p, sizeMm: drawnSize(p) }));
    for (const [i, a] of drawn.entries())
      for (const b of drawn.slice(i + 1))
        expect(overlaps(a, b), `${a.name} and ${b.name}`).toBe(false);
  }
  const pack = equipment(draft, geometryOf(draft), result).find(
    (p) => p.kind === "battery"
  )!;
  const { sizeMm } = pack.estimate!;
  // The packs in the catalogue lie between 2.0 and 2.5 g per cubic centimetre.
  const density = (1e6 * pack.kg!) / sizeMm.reduce((v, side) => v * side, 1);
  expect(density).toBeGreaterThan(2);
  expect(density).toBeLessThan(2.5);
});

test("each model fills exactly the box it is given", () => {
  const size: [number, number, number] = [0.08, 0.05, 0.02];
  for (const kind of Object.keys(LEGEND) as Kind[]) {
    if (kind === "structure" || kind === "systems") continue;
    const across = new Box3()
      .setFromObject(partModel(kind, size), true)
      .getSize(new Vector3())
      .toArray();
    across.forEach((side, axis) =>
      expect(side, kind).toBeLessThanOrEqual(size[axis] + 1e-6)
    );
    expect(across[0], kind).toBeCloseTo(size[0], 2);
  }
});

test("a colour stands for one kind of part", () => {
  const entries = [...Object.values(LEGEND), PROPELLER];
  const labels = new Set(entries.map(({ label }) => label));
  expect(new Set(entries.map(({ color }) => color)).size).toBe(labels.size);
});

test("optional parts divide the same mass and need a new layout check", () => {
  const { draft } = testStudy(FLYING_WING);
  const result = evaluate(draft);
  if (result.status !== "ok") throw Error(result.status);
  const fitted = writeChoices(draft, FITTED);
  const parts = equipment(fitted, geometryOf(fitted), result);
  expect(parts.reduce((sum, p) => sum + p.kg!, 0)).toBeCloseTo(
    result.takeoffKg,
    8
  );
  expect(setupId(fitted)).not.toBe(setupId(draft));
  const sized = writeChoices(fitted, {
    ...placement("companion", [5, 0, 0]),
    "equipment.companion.length": String(AVIONICS_PARTS.companion.sizeMm[0]),
    "equipment.companion.width": "58",
    "equipment.companion.height": "11.5",
  });
  expect(
    clashes(
      sized,
      geometryOf(sized),
      equipment(sized, geometryOf(sized), result)
    ).map((hit) => hit.message)
  ).toEqual(["Companion computer extends outside the wing section."]);
});

test("the parts list selects parts, and reference sizes can be confirmed", async () => {
  const user = userEvent.setup();
  const study = testStudy(FLYING_WING);
  const { rows } = renderDrones("/equipment", study);
  await user.click(await screen.findByRole("button", { name: "Electronics" }));
  await user.click(screen.getByLabelText("Companion computer"));
  const list = await screen.findByRole("list", { name: "Parts" });
  expect(
    within(list).getByRole("button", { name: /Companion computer/ })
  ).toHaveAttribute("aria-pressed", "true");
  await user.click(within(list).getByRole("button", { name: /Motor \+ propeller 1/ }));
  expect(screen.getByText(/Choose a power system to fix it/)).toBeVisible();
  await user.click(
    screen.getByRole("button", { name: "Confirm reference sizes" })
  );
  await waitFor(() =>
    expect(rows.get(study.id)?.draft.choices).toMatchObject({
      [fittedKey("companion")]: "yes",
      "equipment.companion.length": "82",
      "equipment.computer.length": "84.8",
      "equipment.left.width": "30",
    })
  );
  expect(
    screen.queryByRole("button", { name: "Confirm reference sizes" })
  ).toBeNull();
});

test("a menu over the drawing shows one group of entries at a time", async () => {
  const user = userEvent.setup();
  renderDrones("/equipment", testStudy(FLYING_WING));
  const menu = await screen.findByRole("group", { name: "Equipment sections" });
  const names = within(menu).getAllByRole("button").map((b) => b.textContent);
  expect(names).toEqual(
    ["Motors", "Battery", "Payload", "Electronics", "Spar", "Ribs", "Balance"]
  );
  expect(screen.getByRole("radio", { name: "Twin" })).toBeChecked();
  await user.click(within(menu).getByRole("button", { name: "Ribs" }));
  expect(screen.getByRole("heading", { name: "Wing ribs" })).toBeVisible();
  expect(screen.queryByRole("radio", { name: "Twin" })).toBeNull();
  const list = screen.getByRole("list", { name: "Parts" });
  await user.click(within(list).getByRole("button", { name: /Main battery/ }));
  expect(within(menu).getByRole("button", { name: "Battery" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  expect(screen.getByRole("heading", { name: "Main battery" })).toBeVisible();
});

test("a load goes where it is carried, even after a layout was confirmed", () => {
  const inside = startsOf(
    testStudy({
      ...FLYING_WING,
      layout: "conventional",
      ...placement("payload", [0, 0, 0]),
    }).draft
  ).preview;
  const loads = (mount: string) => {
    const draft = writeChoices(inside, { mount });
    const geometry = geometryOf(draft);
    return {
      geometry,
      parts: equipment(draft, geometry, null).filter(
        ({ group }) => group === "Payload"
      ),
    };
  };
  expect(loads("internal").parts[0].point).toEqual([0, 0, 0]);

  const { geometry, parts } = loads("belly");
  expect(parts).toHaveLength(1);
  const { body } = geometry;
  if (!body) throw Error("no body");
  const top = parts[0].point[2] + parts[0].sizeMm![2] / 2000;
  const { centre, height } = bodyCutAt(body, parts[0].point[0] - body.noseX);
  expect(top).toBeLessThanOrEqual(centre - height / 2 + 1e-9);
  expect(top).toBeGreaterThan(centre - height / 2 - 0.1);

  const pair = loads("wing").parts;
  expect(pair.map(({ point }) => Math.sign(point[1]))).toEqual([-1, 1]);
  for (const { point, sizeMm } of pair) {
    expect(sizeMm).toEqual([300, 100, 150]);
    expect(point[2] + 0.075).toBeLessThan(0);
  }
});

test("a study without an airframe points to Design", async () => {
  renderDrones("/equipment", testStudy());
  expect(
    await screen.findByText(/goes inside the airframe/)
  ).toBeVisible();
  expect(screen.getAllByRole("link", { name: "Go to Design" })[0]).toBeVisible();
});
