import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { setStudyStore } from "../storage/studyStore";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

test("a height set on the drawing is entered in the study's unit and reference", async () => {
  const user = userEvent.setup();
  renderDrones(
    "/altitude",
    testStudy({
      profile: "one-way",
      altitudeUnit: "ft",
      launchElevation: "5000",
      ceiling: "400",
      ceilingDatum: "launch",
      cruiseDatum: "sea",
      outboundAltitude: "5200",
    })
  );
  const level = await screen.findByRole("slider", {
    name: "Outbound altitude on the drawing",
  });
  expect(level).toHaveAttribute("aria-valuetext", "200 ft");
  level.focus();
  await user.keyboard("{ArrowUp}");
  expect(screen.getByLabelText(/^Outbound altitude (m|ft)$/)).toHaveValue("5205");
});

test("the time on the dial and the step's estimates are confirmed separately", async () => {
  const user = userEvent.setup();
  renderDrones("/time", testStudy({ profile: "one-way", role: "delivery" }));
  const dial = await screen.findByRole("slider", {
    name: "Required time on the dial",
  });
  dial.focus();
  await user.keyboard("{ArrowDown}");
  expect(screen.getByLabelText(/^Required time (min|h)$/)).toHaveValue("58");
  await user.click(screen.getByRole("button", { name: "Confirm this estimate" }));
  expect(screen.queryByText(/^Estimate\. /)).toBeNull();
});

test("the landscape separates flight ASL from height over launch ground", async () => {
  const user = userEvent.setup();
  renderDrones(
    "/altitude",
    testStudy({
      profile: "return",
      launchElevation: "2400",
      ceiling: "740",
      ceilingDatum: "launch",
      cruiseDatum: "sea",
      outboundAltitude: "2500",
      returnAltitude: "2300",
    })
  );
  expect(await screen.findByText("2500 m")).toBeVisible();
  expect(screen.getByText("100 m")).toBeVisible();
  expect(screen.getByText("Launch, 2400 m ASL")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Return" }));
  expect(screen.queryByText("Above ground, AGL")).toBeNull();
  expect(screen.getByText(/Drag up to set return/)).toBeVisible();
  const marker = screen.getByRole("slider", {
    name: "Return altitude on the drawing",
  });
  marker.focus();
  await user.keyboard("{ArrowUp}");
  expect(screen.getByText("Above ground, AGL")).toBeVisible();
});
