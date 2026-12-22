import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Box3, Vector3 } from "three";
import { geometryOf } from "../model/designFields";
import {
  balance,
  equipment,
  placement,
  setupId,
  type Part,
} from "../model/equipment";
import { evaluate } from "../model/evaluate";
import { writeChoices } from "../model/fields";
import { HARDWARE } from "../model/hardware";
import { withAssemblyOf } from "../model/objectives";
import { batteryTravel, bodyRail, clashes, cgLimits } from "../model/packaging";
import { changeDriveCount } from "../model/powerSystem";
import { briefOf, reviewProposal } from "../model/proposals";
import { referenceDimensions } from "../model/referenceAirframes";
import { measuredModel } from "../ui/equipmentModels";
import { setStudyStore } from "../storage/studyStore";
import { FLYING_WING } from "./fixtures";
import { testStudy, renderDrones } from "./renderDrones";

afterEach(() => setStudyStore(null));
function example() {
  const study = testStudy({
    ...FLYING_WING,
    layout: "conventional",
    referenceAirframe: "decode1",
    motorCount: "3",
    hardwareId: HARDWARE[0].id,
    payloadLength: "100",
    payloadWidth: "50",
    payloadHeight: "70",
    payloadMass: "0.5",
    deliveredMass: "0.5",
    outboundKm: "2",
    returnKm: "2",
    cgForwardMm: "-100",
    cgAftMm: "270",
  });
  const { draft } = study;
  for (const [field, entry] of referenceDimensions(draft)!)
    draft.choices[field.id] = String(entry.value);
  const geometry = geometryOf(draft);
  for (const p of equipment(draft, geometry, null))
    Object.assign(draft.choices, placement(p.id, p.point));
  draft.choices.equipmentSetup = setupId(draft);
  return study;
}

test("the viewer, energy model and centre of gravity share one physical pack", () => {
  const { draft } = example();
  const geometry = geometryOf(draft);
  const result = evaluate(draft);
  if (result.status !== "ok") throw Error(result.status);
  const loads = [false, true].map((end) =>
    equipment(draft, geometry, result, end)
  );
  const [parts] = loads;
  expect(parts.reduce((sum, p) => sum + p.kg!, 0)).toBeCloseTo(
    result.takeoffKg,
    7
  );
  const pack = parts[0];
  const box = new Box3().setFromObject(measuredModel(pack, 10), true);
  box
    .getSize(new Vector3())
    .toArray()
    .forEach((x, i) =>
      // Vertices are stored in single precision.
      expect(x * 1000).toBeCloseTo(HARDWARE[0].battery.sizeMm[i], 4)
    );
  expect(box.getCenter(new Vector3()).length()).toBeLessThan(1e-8);
  expect(balance(parts)).not.toEqual(balance(loads[1]));
  expect(clashes(draft, geometry, parts)).toEqual([]);
  expect(
    batteryTravel(draft, geometry, loads)?.some(
      ([l, h]) => l <= pack.point[0] * 1000 && h >= pack.point[0] * 1000
    )
  ).toBe(true);
  const outside = writeChoices(draft, { "equipment.battery.y": "1000" });
  expect(
    bodyRail(geometry.body!, equipment(outside, geometry, result)[0])
  ).toBeNull();
  const bad = evaluate(outside);
  expect(bad).toMatchObject({
    comparable: false,
    evidence: expect.arrayContaining([
      expect.objectContaining({ id: "packaging", finding: "not-met" }),
    ]),
  });
  const conflict = writeChoices(draft, {
    "equipment.motor0.y": "0",
    "equipment.battery.x": draft.choices["equipment.payload.x"],
  });
  expect(
    clashes(conflict, geometry, equipment(conflict, geometry, result))
      .map((h) => h.message)
      .join()
  ).toMatch(/overlaps Payload.*propeller discs/);
});

test("battery travel intersects launch and landing moments and removes obstacles", () => {
  const { draft } = example();
  const geometry = {
    ...geometryOf(draft),
    body: { noseX: -1, length: 2, width: 1, height: 1 },
  };
  const battery: Part = {
    id: "battery",
    name: "Pack",
    kind: "battery",
    point: [0, 0, 0],
    sizeMm: [100, 50, 50],
    kg: 1,
    propDiameterMm: null,
    invalid: false,
    provisional: false,
    group: "Battery",
  };
  const payload: Part = {
    ...battery,
    id: "payload",
    kind: "cargo",
    group: "Payload",
  };
  const loads = [
    [battery, payload],
    [battery, { ...payload, kg: 0 }],
  ];
  const limits = writeChoices(draft, { cgForwardMm: "-200", cgAftMm: "200" });
  expect(batteryTravel(limits, geometry, loads)).toEqual([
    [-200, -100],
    [100, 200],
  ]);
  expect(cgLimits(writeChoices(limits, { cgForwardMm: "250" }))).toBeNull();
  expect(
    batteryTravel({ ...limits, provisional: ["cgAftMm"] }, geometry, loads)
  ).toBeNull();
});

test("pinned revisions and reviewed proposals retain the actual drive configuration", async () => {
  const { draft } = example();
  const four = changeDriveCount(draft, "4");
  expect(four.choices["equipment.motor2.x"]).toBeUndefined();
  expect(four.choices["equipment.motor1.x"]).toBe(
    draft.choices["equipment.motor1.x"]
  );
  const old = withAssemblyOf(
    { ...four, choices: { ...four.choices, outboundKm: "7" } },
    draft
  );
  expect(old.choices).toMatchObject({
    outboundKm: "7",
    motorCount: "3",
    "equipment.motor2.x": draft.choices["equipment.motor2.x"],
  });
  const brief = await briefOf(draft);
  const review = await reviewProposal(
    draft,
    JSON.stringify({
      ...brief.reply,
      changes: {
        motorCount: { value: "2" },
        "equipment.battery.x": { value: 200, unit: "mm" },
      },
    })
  );
  if (review.status !== "ok") throw Error(review.problems.join());
  expect(review.next.choices["equipment.motor2.x"]).toBeUndefined();
  expect(review.next.choices["equipment.battery.x"]).toBe("200");
});

test("changing drive count keeps both revisions and requires a new layout check", async () => {
  const study = example();
  const user = userEvent.setup();
  const { rows } = renderDrones("/equipment", study);
  await user.selectOptions(
    await screen.findByRole("combobox", { name: "Motors" }),
    "2"
  );
  await waitFor(() =>
    expect(
      rows.get(study.id)?.revisions.map((r) => r.draft.choices.motorCount)
    ).toEqual(["3", "2"])
  );
  expect(screen.queryByText("Motor + propeller 3")).toBeNull();
  await user.click(screen.getByRole("button", { name: /Confirm layout/ }));
  expect(await screen.findByText("Centre of gravity")).toBeVisible();
  await user.click(screen.getByRole("link", { name: "Export" }));
  expect(screen.getByRole("button", { name: "STEP assembly" })).toBeEnabled();
});

test("3D reports confirmed physical depths and Front edits fuselage width", async () => {
  const study = example();
  study.draft.choices.tipChord = "0.2";
  const user = userEvent.setup();
  renderDrones("/design", study);
  expect(await screen.findByText("Root 39.31 mm · Tip 24 mm")).toBeVisible();
  expect(screen.getByText("1934.48 × 150 × 200 mm")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Front" }));
  await user.click(
    screen.getByRole("button", { name: "Body width dimension" })
  );
  const width = screen.getByLabelText("Edit Body width");
  await user.clear(width);
  await user.type(width, "0.18");
  await user.click(screen.getByRole("button", { name: "Apply" }));
  expect(screen.getByText("1934.48 × 180 × 200 mm")).toBeVisible();
});

test("a controller fits near mid-chord but protrudes at a thin tip", () => {
  const study = example();
  const draft = writeChoices(study.draft, { tipChord: "0.08" });
  const geometry = geometryOf(draft);
  const esc = equipment(draft, geometry, null).find((p) => p.kind === "esc")!;
  expect(clashes(draft, geometry, [esc])).toEqual([]);
  expect(
    clashes(draft, geometry, [{ ...esc, point: [0.04, 1.45, 0] }])[0]?.message
  ).toMatch(/outside the wing/);
});
