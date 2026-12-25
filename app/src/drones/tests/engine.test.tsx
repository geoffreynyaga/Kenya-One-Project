import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { droneCostSummary } from "../model/cost";
import { geometryOf } from "../model/designFields";
import { ENGINES, FUEL_KG_PER_LITRE, installationKg } from "../model/engine";
import { equipment, placement } from "../model/equipment";
import { evaluate, liftThatCloses, type Evaluation } from "../model/evaluate";
import { writeChoices } from "../model/fields";
import { BATTERIES, HARDWARE, selectedHardware } from "../model/hardware";
import { LIFT_ID, LIFT_SYSTEMS } from "../model/liftSystem";
import { changeEngineMount } from "../model/powerSystem";
import { briefOf, reviewProposal } from "../model/proposals";
import { airframeHits } from "../model/propellerClearance";
import { startsOf } from "../model/starts";
import { setStudyStore } from "../storage/studyStore";
import { HardwarePicker } from "../ui/HardwarePicker";
import { FLYING_WING } from "./fixtures";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

const BSFC = 600;
const PETROL = {
  ...FLYING_WING,
  propulsionType: "reciprocating",
  engineId: "dle55ra",
  engineInstallKg: "1.2",
  bsfcGKwh: String(BSFC),
};
const VTOL = {
  launch: "vtol",
  lift: "separate",
  landing: "vertical",
  hoverTimeS: "60",
  hoverFm: "60",
  packPower: "1200",
  [LIFT_ID]: "vl6013-210-22-12s",
};
const draftOf = (changes: Record<string, string> = {}) =>
  testStudy({ ...PETROL, ...changes }).draft;
const solved = (changes: Record<string, string> = {}): Evaluation => {
  const result = evaluate(draftOf(changes));
  if (result.status !== "ok") throw new Error(JSON.stringify(result));
  return result;
};
const kgOf = ({ items }: Evaluation, name: string) =>
  items.find(({ label }) => label === name)?.kg;
const found = ({ evidence }: Evaluation, id: string) =>
  evidence.find((item) => item.id === id)?.finding;

test("identifiers in saved studies still name the same products", () => {
  const packs = ["3700", "5200", "16000"];
  const drives = ["920-11", "800-12", "920-12"];
  const saved = [
    ...packs.flatMap((pack) => drives.map((drive) => `x2820-${drive}-${pack}`)),
    "at5220-6s-380-18-16000",
    "at5220-12s-220-18-16000",
    "at5220-12s-220-18-22000",
  ];
  const ids = HARDWARE.map(({ id }) => id);
  expect(saved.filter((id) => !ids.includes(id))).toEqual([]);
  const lifts = LIFT_SYSTEMS.map(({ id }) => id);
  expect(lifts).toEqual(
    expect.arrayContaining([
      "mn3508-580-14-4s",
      "mn3508-380-15-6s",
      "mn5008-340-18-6s",
      "mn601-170-21-12s",
    ])
  );
});

test("every product has its own identifier, a source, a mass and a size", () => {
  const parts = [
    ...HARDWARE.flatMap(({ motor, esc, battery }) => [motor, esc, battery]),
    ...ENGINES.map((engine) => ({ ...engine, sizeMm: engine.boxMm })),
  ];
  for (const { name, kg, sizeMm, source } of parts) {
    expect([name, source]).toEqual([name, expect.stringMatching(/^https:/)]);
    expect([name, kg > 0, sizeMm.every((side) => side > 0)]).toEqual([
      name,
      true,
      true,
    ]);
  }
  for (const list of [HARDWARE, LIFT_SYSTEMS, ENGINES, BATTERIES])
    expect(new Set(list.map(({ id }) => id)).size).toBe(list.length);
  for (const { kg, sources } of LIFT_SYSTEMS)
    expect(sources.reduce((sum, { grams }) => sum + grams, 0)).toBeCloseTo(
      kg * 1000,
      6
    );
});

test("the engine burns fuel for its shaft work and keeps a reserve", () => {
  const result = solved();
  const { fuel, packs } = result.energy;
  const shaftWh = packs
    .flatMap(({ phases }) => phases)
    .reduce(
      (sum, { engine, minutes }) => sum + (engine!.levelW * minutes) / 60,
      0
    );
  // Climb adds a little to level flight for the whole time.
  const levelKg = (shaftWh * BSFC) / 1e6;
  expect(fuel!.burnedKg).toBeGreaterThan(levelKg);
  expect(fuel!.burnedKg).toBeLessThan(levelKg * 1.1);
  expect(fuel!.reserveKg / fuel!.loadedKg).toBeCloseTo(0.2, 9);
  expect(fuel!.litres * FUEL_KG_PER_LITRE).toBeCloseTo(fuel!.loadedKg, 9);
  expect(kgOf(result, "Fuel")).toBe(fuel!.loadedKg);
  expect(kgOf(result, "Propulsion")).toBeCloseTo(1.62 + 1.2, 9);
  expect(result.items.reduce((sum, { kg }) => sum + kg, 0)).toBeCloseTo(
    result.loadedKg,
    7
  );
});

test("the battery of a petrol aircraft carries the electronics and the hover only", () => {
  const { energy } = solved();
  const [{ phases, drawnWh }] = energy.packs;
  expect(drawnWh).toBeCloseTo(
    phases.reduce((sum, { auxiliaryWh }) => sum + auxiliaryWh, 0),
    9
  );
  const hovering = solved(VTOL).energy;
  expect(hovering.hoverWh).toBeGreaterThan(0);
  const [pack] = hovering.packs;
  expect(pack.drawnWh - hovering.hoverWh).toBeCloseTo(
    pack.phases.reduce((sum, { auxiliaryWh }) => sum + auxiliaryWh, 0),
    6
  );
});

test("a chosen lift battery brings its mass, voltage and current", () => {
  const battery = BATTERIES.find(({ id }) => id === "12s-22000-1s2p")!;
  const fitted = solved({ ...VTOL, liftBatteryId: battery.id });
  expect(fitted.batteryKg).toBe(battery.kg);
  const { test: bench } = LIFT_SYSTEMS.find(({ id }) => id === VTOL[LIFT_ID])!;
  expect(4 * bench.amps <= battery.pulseA!).toBe(true);
  expect(found(fitted, "lift-supply")).toBe("met");
  expect(
    found(solved({ ...VTOL, liftBatteryId: "14s-22000" }), "lift-supply")
  ).toBe("not-met");
  expect(found(solved(VTOL), "lift-supply")).toBe("not-checked");
});

test("the longest hover uses the charge left after cruise and reserve", () => {
  const { energy } = solved({ ...VTOL, liftBatteryId: "12s-22000" });
  const hoverTimeS = String(energy.longestHoverMin! * 60);
  const longest = solved({
    ...VTOL,
    liftBatteryId: "12s-22000",
    hoverTimeS,
  });
  expect(longest.energy.packs[0].drawnWh).toBeCloseTo(
    longest.energy.usableWh - longest.energy.reserveWh,
    6
  );
});

test("an engine too small for the climb is not met", () => {
  expect(found(solved(), "engine-power")).toBe("met");
  expect(
    found(solved({ engineId: "dle20ra", climbRate: "15" }), "engine-power")
  ).toBe("not-met");
});

test("a petrol study waits for its engine, installation mass and consumption", () => {
  const missing = (changes: Record<string, string>) => {
    const result = evaluate(draftOf(changes));
    return result.status === "blocked"
      ? result.missing.map(({ id }) => id)
      : [];
  };
  expect(missing({ engineId: "" })).toContain("engineId");
  expect(missing({ engineInstallKg: "" })).toContain("engineInstallKg");
  expect(missing({ bsfcGKwh: "" })).toContain("bsfcGKwh");
  expect(evaluate(draftOf({ ...VTOL, lift: "tilt" }))).toMatchObject({
    status: "blocked",
    conflicts: [{ step: "equipment" }],
  });
});

test("the chosen engine suggests its installation mass and consumption", () => {
  const { engineInstallKg: _, bsfcGKwh: __, ...rest } = PETROL;
  const suggested = (engineId: string) =>
    startsOf(testStudy({ ...rest, engineId }).draft).byId;
  const small = suggested("dle20ra");
  const large = suggested("dle170");
  for (const starts of [small, large]) {
    expect(starts.get("bsfcGKwh")).toMatchObject({
      value: "517",
      basis: expect.stringContaining("Gundlach Table 8.1"),
    });
    expect(starts.get("engineInstallKg")?.basis).toContain("Keane");
  }
  const kg = (starts: typeof small) =>
    Number(starts.get("engineInstallKg")?.value);
  expect(kg(large)).toBeGreaterThan(kg(small));
  // 23 in and 5.42 hp by hand: a 0.25 kg propeller and 27% of 1.87 kg.
  const middle = ENGINES.find(({ id }) => id === "dle55ra")!;
  expect(installationKg(middle)).toBeCloseTo(0.75, 2);
  expect(startsOf(testStudy(FLYING_WING).draft).byId.has("bsfcGKwh")).toBe(
    false
  );
});

test("petrol and tilting motors cannot be chosen together", async () => {
  const tilting = { ...FLYING_WING, ...VTOL, lift: "tilt" };
  const first = renderDrones("/equipment", testStudy(tilting));
  expect(await screen.findByRole("button", { name: "Petrol" })).toBeDisabled();
  expect(
    screen.getByText(/A petrol engine cannot turn tilting motors/)
  ).toBeVisible();
  first.unmount();
  renderDrones("/layout", testStudy({ ...PETROL, ...VTOL }));
  expect(
    await screen.findByRole("radio", { name: /Tilting front rotors/ })
  ).toBeDisabled();

  const { draft } = testStudy(tilting);
  const { base } = (await briefOf(draft)).reply;
  const review = await reviewProposal(
    draft,
    JSON.stringify({
      format: "ostrich-drone-proposal",
      version: 1,
      base,
      reason: "Longer range",
      changes: { propulsionType: { value: "reciprocating", unit: "" } },
    })
  );
  expect(review).toMatchObject({
    status: "refused",
    problems: [expect.stringContaining("cannot turn tilting motors")],
  });
});

test("choosing petrol leaves the electric system out and electric brings it back", () => {
  const hardwareId = "at5220-6s-380-18-16000";
  const petrol = draftOf({ hardwareId });
  expect(selectedHardware(petrol)).toBeNull();
  const electric = writeChoices(petrol, { propulsionType: "battery" });
  expect(selectedHardware(electric)?.id).toBe(hardwareId);
});

test("a pusher engine has its propeller behind it", () => {
  const engineOf = (engineMount: string) => {
    const draft = draftOf({
      engineMount,
      "equipment.engine.length": "171",
      "equipment.engine.width": "90",
      "equipment.engine.height": "158",
    });
    const geometry = geometryOf(draft);
    const part = equipment(draft, geometry, null).find(
      ({ id }) => id === "engine"
    )!;
    return { draft, geometry, part };
  };
  const { part: front } = engineOf("tractor");
  const { draft, geometry, part } = engineOf("pusher");
  expect(part.point[0]).toBeGreaterThan(front.point[0]);
  expect(front.pusher).toBe(false);
  // Centred on the trailing edge, only blades ahead of the engine meet the wing.
  const { x, chord } = geometry.wing!.stations[0];
  const blades = (pusher: boolean) =>
    airframeHits(geometry, [
      { ...part, pusher, point: [x + chord, 0, 0] },
    ]).filter(({ message }) => message.includes("propeller"));
  expect(blades(true)).toEqual([]);
  expect(blades(false)).not.toEqual([]);
  const moved = equipment(
    writeChoices(draft, placement("engine", [1, 0, 0])),
    geometry,
    null
  ).find(({ id }) => id === "engine")!;
  expect(moved.point[0]).toBe(1);
});

test("a confirmed engine moves to the tail when the tail is chosen", () => {
  const placed = writeChoices(draftOf(), {
    ...placement("engine", [-0.1, 0, 0]),
    "equipment.engine.length": "171",
  });
  const engineX = (draft: typeof placed) =>
    equipment(draft, geometryOf(draft), null).find(({ id }) => id === "engine")!
      .point[0];
  expect(engineX(placed)).toBe(-0.1);
  const { x, chord } = geometryOf(placed).wing!.stations[0];
  const moved = changeEngineMount(placed, "pusher");
  expect(engineX(moved)).toBeGreaterThan(x + chord);
  expect(moved.choices["equipment.engine.length"]).toBe("171");
  expect(changeEngineMount(placed, "tractor").choices).toMatchObject(
    placed.choices
  );
});

test("fuel has a cost only with a petrol engine and a price", () => {
  const { burnedKg } = solved().energy.fuel!;
  const { minutes } = solved().energy;
  const priced = droneCostSummary(draftOf({ costFuelUsdL: "2" }));
  expect(priced.fuelPerHourUsd).toBeCloseTo(
    ((burnedKg / FUEL_KG_PER_LITRE) * 2) / (minutes / 60),
    9
  );
  expect(droneCostSummary(draftOf()).fuelPerHourUsd).toBeNull();
  expect(
    droneCostSummary(testStudy({ ...FLYING_WING, costFuelUsdL: "2" }).draft)
      .fuelPerHourUsd
  ).toBeNull();
});

test("a petrol engine is chosen on Equipment with its figures shown", async () => {
  const user = userEvent.setup();
  const study = testStudy(FLYING_WING);
  const { rows } = renderDrones("/equipment", study);
  await user.click(await screen.findByRole("button", { name: "Petrol" }));
  expect(screen.queryByRole("combobox", { name: "Power system" })).toBeNull();
  await user.selectOptions(
    screen.getByRole("combobox", { name: "Petrol engine" }),
    "dle55ra"
  );
  expect(screen.getByText(/55.6 cm³ two-stroke/)).not.toBeVisible();
  await user.click(screen.getByText("Engine and battery specs"));
  expect(screen.getByText(/55.6 cm³ two-stroke/)).toBeVisible();
  expect(screen.getByText("22×8, 22×10, 23×8, 23×10 inch")).toBeVisible();
  expect(
    screen.getByText("Engine 1330 g, exhaust 150 g, ignition 140 g")
  ).toBeVisible();
  await vi.waitFor(() =>
    expect(rows.get(study.id)?.draft.choices).toMatchObject({
      propulsionType: "reciprocating",
      engineId: "dle55ra",
    })
  );
});

test("a power system shows what its maker says, its propellers and each weight", () => {
  const kit = HARDWARE.find(({ id }) => id.startsWith("at8020-12s"))!;
  const { draft } = testStudy({ ...FLYING_WING, hardwareId: kit.id });
  const { container } = render(
    <HardwarePicker draft={draft} result={null} write={vi.fn()} />
  );
  const shown = within(container);
  expect(shown.getByText(kit.about!)).toBeVisible();
  expect(shown.getByText(`${kit.props} inch`)).toBeVisible();
  expect(
    shown.getByText("Motor 865 g, 70.8 × 90 × 90 mm. Propeller 84 g")
  ).toBeVisible();
});

test("a mass that never closes says what outgrows the aircraft", () => {
  const messageOf = (changes: Record<string, string>) => {
    const result = evaluate(draftOf(changes));
    return result.status === "failed" ? result.message : result.status;
  };
  expect(messageOf({ ...VTOL, packPower: "20" })).toMatch(
    /battery to supply [\d.]+ W .*A shorter hover does not help/
  );
  expect(
    messageOf({ outboundKm: "9000", returnKm: "9000", auxiliaryPower: "5" })
  ).toMatch(/kg of fuel\. Shorten the mission/);
});

test("lift motors that let a mass close are offered when the chosen ones do not", async () => {
  const user = userEvent.setup();
  const study = testStudy({
    ...PETROL,
    ...VTOL,
    engineId: "dle20ra",
    packPower: FLYING_WING.packPower,
    [LIFT_ID]: "mn3508-380-15-6s",
  });
  const better = liftThatCloses(study.draft)!;
  const { rows } = renderDrones("/equipment", study);
  await user.click(
    await screen.findByRole("button", { name: `Use ${better.system.name}` })
  );
  expect(screen.queryByText(/^No mass closes\./)).toBeNull();
  await vi.waitFor(() =>
    expect(rows.get(study.id)?.draft.choices[LIFT_ID]).toBe(better.system.id)
  );
});
