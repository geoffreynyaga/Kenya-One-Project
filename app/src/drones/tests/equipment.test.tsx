import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { geometryOf } from "../model/designFields";
import { balance, equipment, placement } from "../model/equipment";
import { evaluate } from "../model/evaluate";
import { writeChoices } from "../model/fields";
import { setStudyStore } from "../storage/studyStore";
import { FLYING_WING } from "./fixtures";
import { testStudy, renderDrones } from "./renderDrones";
import { model } from "../ui/equipmentModels";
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
  for (const p of parts)
    expect(model(p.kind).children.length).toBeGreaterThan(0);
});

test("the X-ray editor confirms component stations and shows the CG", async () => {
  const user = userEvent.setup();
  renderDrones("/design", testStudy(FLYING_WING));
  await user.click(await screen.findByRole("button", { name: "X-ray" }));
  await user.click(screen.getByRole("button", { name: /Confirm layout/ }));
  expect(await screen.findByText(/Pink marker/)).toBeVisible();
  await user.click(screen.getByRole("button", { name: /Radio receiver/ }));
  expect(screen.getByLabelText(/Aft \[mm\]/)).toBeVisible();
});
