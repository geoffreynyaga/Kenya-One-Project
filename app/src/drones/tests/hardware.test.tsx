import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import survey from "../model/designs/vtol-survey.json";
import { evaluate } from "../model/evaluate";
import { writeChoices } from "../model/fields";
import { HARDWARE, hardwareChecks, selectedHardware } from "../model/hardware";
import { compareHardware } from "../model/hardwareComparison";
import { LIFT_ID } from "../model/liftSystem";
import { HardwarePicker } from "../ui/HardwarePicker";
import { FLYING_WING } from "./fixtures";
import { testStudy } from "./renderDrones";

const shortMission = {
  ...FLYING_WING,
  outboundKm: "1",
  returnKm: "1",
  payloadHeight: "30",
  launchSpeed: "80",
  motorCount: "2",
  // These estimates are unnecessary when actual hardware is fitted.
  specificEnergy: "",
  propulsionShare: "",
  packPower: "",
};

test("a power system replaces estimated masses and screens each drive at the shared load", () => {
  const { draft } = testStudy({
    ...shortMission,
    hardwareId: "x2820-920-11-3700",
  });
  const kit = selectedHardware(draft)!;
  const result = evaluate(draft);
  if (result.status !== "ok") throw Error(result.status);
  expect(result.batteryKg).toBe(0.361);
  expect(result.energy.usableWh).toBeCloseTo(14.8 * 3.7 * 0.8);
  expect(
    result.items.find((item) => item.label === "Propulsion")?.kg
  ).toBeCloseTo(2 * (0.138 + 0.81 * 0.028349523125 + 0.068), 7);
  const third = evaluate(writeChoices(draft, { motorCount: "3" }));
  if (third.status !== "ok") throw Error(third.status);
  expect(third.takeoffKg).toBeGreaterThan(result.takeoffKg);
  // 552 W per drive after the electronics draw is removed, just inside
  // SunnySky's 552.04 W static test. At one drive it exceeds both limits.
  expect(hardwareChecks(kit, 2, 1124, 20).every((c) => c.passed)).toBe(true);
  expect(hardwareChecks(kit, 1, 1124, 20).some((c) => c.passed)).toBe(false);
  expect(evaluate({ ...draft, provisional: ["hardwareId"] }).status).toBe(
    "blocked"
  );
  expect(evaluate(writeChoices(draft, { hardwareId: "retired" })).status).toBe(
    "blocked"
  );
});

test("only feasible hardware gets suggested, and installing it keeps the user's other choices", async () => {
  const { draft } = testStudy(shortMission);
  const write = vi.fn();
  const user = userEvent.setup();
  const { rerender } = render(
    <HardwarePicker draft={draft} result={null} write={write} />
  );
  await user.click(
    screen.getByRole("button", { name: "Use suggested system" })
  );
  expect(write).toHaveBeenCalledWith({ hardwareId: "x2820-920-11-3700" });
  const installed = writeChoices(draft, write.mock.calls[0][0]);
  rerender(<HardwarePicker draft={installed} result={null} write={write} />);
  expect(screen.getByText(/Tattu 4S 3700 mAh 45C per charge/)).toBeVisible();
  await user.selectOptions(
    screen.getByRole("combobox", { name: "Power system" }),
    ""
  );
  expect(write).toHaveBeenLastCalledWith({ hardwareId: "" });
  expect(
    compareHardware(writeChoices(draft, { massLimit: "1" })).best
  ).toBeNull();
  expect(
    compareHardware({ ...draft, provisional: ["reserveShare"] }).best
  ).toBeNull();
  expect(
    compareHardware(writeChoices(draft, { outboundKm: "1000" })).best
  ).toBeNull();
});

test("the power system menu filters to options that fit until the user asks for all", async () => {
  const { draft } = testStudy({ ...shortMission, outboundKm: "20", returnKm: "20" });
  const { fitting, excluded } = compareHardware(draft);
  expect(fitting.length).toBeGreaterThan(0);
  expect(excluded.length).toBeGreaterThan(0);

  const user = userEvent.setup();
  render(<HardwarePicker draft={draft} result={null} write={vi.fn()} />);

  const select = screen.getByRole("combobox", { name: "Power system" });
  const defaultValues = within(select)
    .getAllByRole("option")
    .map((option) => (option as HTMLOptionElement).value);
  expect(defaultValues).toEqual(["", ...fitting.map(({ kit }) => kit.id)]);

  await user.click(
    screen.getByRole("checkbox", {
      name: `Show systems that do not fit (${excluded.length})`,
    })
  );
  const allValues = within(select)
    .getAllByRole("option")
    .map((option) => (option as HTMLOptionElement).value);
  expect(allValues).toHaveLength(1 + HARDWARE.length);
});

test("when nothing fits a VTOL with 6S lift motors, the closest 6S kit leads and other voltages collapse", async () => {
  const { draft } = testStudy({
    ...FLYING_WING,
    launch: "vtol",
    lift: "tilt",
    landing: "vertical",
    [LIFT_ID]: "mn5008-340-18-6s",
    outboundKm: "500",
    returnKm: "500",
  });
  const { fitting, excluded } = compareHardware(draft);
  expect(fitting).toHaveLength(0);
  const { kit: closest } = excluded[0];
  expect(closest.battery.volts).toBe(22.2);
  const others = HARDWARE.filter(({ battery }) => battery.volts !== 22.2);

  render(<HardwarePicker draft={draft} result={null} write={vi.fn()} />);

  const select = screen.getByRole("combobox", { name: "Power system" });
  expect(within(select).getAllByRole("option")).toHaveLength(1);
  expect(
    screen.getByText(`None of the ${HARDWARE.length} catalogue systems fit.`)
  ).toBeVisible();
  expect(
    screen.getByText((text) => text.startsWith(`Closest: ${closest.name}`))
  ).toBeVisible();
  expect(
    screen.getByText((text) =>
      new RegExp(
        `^${others.length} systems use .* batteries and do not match the 6S lift motors`
      ).test(text)
    )
  ).toBeInTheDocument();
  expect(
    screen.getByText("Not checked: vertical flight and transition.")
  ).toBeVisible();
});

test("a VTOL option that passes checked limits appears in the filtered list without being ranked as best", () => {
  const { draft } = testStudy({ ...FLYING_WING, ...survey });
  const { fitting, best } = compareHardware(draft);
  expect(fitting.map(({ kit }) => kit.id)).toContain("at5220-6s-380-18-16000");
  expect(best).toBeNull();

  render(<HardwarePicker draft={draft} result={null} write={vi.fn()} />);
  const select = screen.getByRole("combobox", { name: "Power system" });
  const values = within(select)
    .getAllByRole("option")
    .map((option) => (option as HTMLOptionElement).value);
  expect(values).toContain("at5220-6s-380-18-16000");
  expect(
    screen.queryByRole("button", { name: "Use suggested system" })
  ).toBeNull();
});

test("a selected out-of-limits power system stays selectable and lists its failed checks", () => {
  const { draft } = testStudy({
    ...shortMission,
    outboundKm: "1000",
    hardwareId: "x2820-920-11-3700",
  });
  render(<HardwarePicker draft={draft} result={null} write={vi.fn()} />);
  const select = screen.getByRole("combobox", {
    name: "Power system",
  }) as HTMLSelectElement;
  expect(select.value).toBe("x2820-920-11-3700");
  expect(screen.getByText("Selected system fails:")).toBeVisible();
  expect(screen.getByText("Reserve at landing")).toBeVisible();
});
