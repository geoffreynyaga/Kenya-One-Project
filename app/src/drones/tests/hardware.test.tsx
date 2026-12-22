import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { evaluate } from "../model/evaluate";
import { writeChoices } from "../model/fields";
import { hardwareChecks, selectedHardware } from "../model/hardware";
import { compareHardware } from "../model/hardwareComparison";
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
