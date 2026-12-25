import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { dragBuildup } from "../model/dragBuildup";
import { evaluate } from "../model/evaluate";
import { payloadPlan } from "../model/payloadFields";
import { missionConflicts, openSteps } from "../model/requirements";
import { setStudyStore } from "../storage/studyStore";
import { FLYING_WING } from "./fixtures";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

const plan = (choices: Record<string, string>) =>
  payloadPlan(testStudy({ profile: "station-return", ...choices }).draft);
const masses = (choices: Record<string, string>) =>
  plan(choices).phases.map(({ massKg }) => massKg);

test("a delivery leaves once and stays gone", () => {
  expect(
    masses({ payloadMass: "5", payloadEvent: "deliver", deliveredMass: "5" })
  ).toEqual([5, 0, 0]);
});

test("a retained load is carried throughout", () => {
  expect(masses({ payloadMass: "5", payloadEvent: "retain" })).toEqual([
    5, 5, 5,
  ]);
});

test("an exchange subtracts and adds once each", () => {
  const swap = plan({
    payloadMass: "5",
    payloadEvent: "exchange",
    deliveredMass: "4",
    collectedMass: "6",
  });
  expect(swap.landingKg).toBe(7);
  expect(swap.heaviestKg).toBe(7);
});

test("more cannot be delivered than was loaded", () => {
  const over = {
    payloadMass: "5",
    payloadEvent: "exchange",
    deliveredMass: "6",
    collectedMass: "6",
  };
  expect(plan(over).landingKg).toBeNull();
  expect(missionConflicts(testStudy(over).draft)).toEqual([
    {
      step: "payload",
      message: "The mass delivered is more than the payload at launch.",
    },
  ]);
});

test("later phases stay unknown until the event is entered", () => {
  expect(masses({ payloadMass: "5" })).toEqual([5, null, null]);
  expect(masses({ payloadMass: "-5", payloadEvent: "retain" })).toEqual([
    null,
    null,
    null,
  ]);
});

test("an empty flight asks for no load size", () => {
  const { draft } = testStudy({ payloadMass: "0", payloadEvent: "retain" });
  expect(openSteps(draft)).not.toContain("payload");
});

test("switching to No payload clears payload drag, fit checks and inputs", async () => {
  const user = userEvent.setup();
  const study = testStudy({
    ...FLYING_WING,
    payloadMass: "2",
    payloadEvent: "deliver",
    deliveredMass: "2",
    mount: "belly",
  });
  const { rows } = renderDrones("/payload", study);
  await user.click(await screen.findByRole("button", { name: "No payload" }));
  expect(
    await screen.findByText(/This aircraft carries no payload/)
  ).toBeVisible();
  expect(screen.queryByLabelText(/Payload at launch/)).toBeNull();

  await vi.waitFor(() => {
    const next = rows.get(study.id)!.draft;
    expect(next.choices.payloadMass).toBe("0");
    expect(next.choices.payloadEvent).toBe("retain");
    expect(next.choices.deliveredMass).toBeUndefined();
    expect(openSteps(next).has("payload")).toBe(false);
    const drag = dragBuildup(next);
    expect(drag.status).toBe("ok");
    if (drag.status === "ok") {
      expect(drag.items.some(({ id }) => id === "external-payload")).toBe(false);
    }
    const result = evaluate(next);
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.evidence.some(({ id }) => id === "payload-fit")).toBe(
        false
      );
    }
  });

  await user.click(screen.getByRole("button", { name: "Carries a payload" }));
  expect(
    await screen.findByRole("textbox", { name: /^Payload at launch/ })
  ).toBeVisible();
});

const COMPLETE = {
  launch: "catapult",
  landing: "net",
  layout: "flying-wing",
  role: "delivery",
  profile: "return",
  outboundKm: "60",
  returnKm: "60",
  pack: "same",
  launchElevation: "0",
  ceiling: "120",
  ceilingDatum: "launch",
  cruiseDatum: "launch",
  outboundAltitude: "100",
  returnAltitude: "100",
  requiredTime: "90",
  timeMeasure: "deadline",
  payloadMass: "5",
  payloadEvent: "deliver",
  deliveredMass: "5",
  payloadLength: "300",
  payloadWidth: "200",
  payloadHeight: "150",
};

test("the review names what is open and links to its step", async () => {
  const user = userEvent.setup();
  renderDrones("/review", testStudy(COMPLETE));
  expect(
    await screen.findByText("1 of 23 requirements still open")
  ).toBeVisible();
  await user.click(
    within(screen.getByRole("table")).getByRole("link", { name: "Payload →" })
  );
  await user.click(screen.getByRole("radio", { name: /Inside the airframe/ }));
  await user.click(screen.getByRole("link", { name: "Review" }));
  expect(screen.getByText("All requirements entered")).toBeVisible();
  expect(
    screen.getByRole("link", { name: "Payload" })
  ).toBeVisible();
});
