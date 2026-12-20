import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { payloadPlan } from "../model/payloadFields";
import { missionConflicts, openSteps } from "../model/requirements";
import { setStudyStore } from "../storage/studyStore";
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
  await user.click(screen.getByRole("link", { name: "08 Review" }));
  expect(screen.getByText("All requirements entered")).toBeVisible();
  expect(
    screen.getByRole("link", { name: "05 Payload" })
  ).toBeVisible();
});
