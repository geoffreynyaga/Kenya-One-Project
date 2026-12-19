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
  expect(screen.getByLabelText(/^Outbound altitude \[/)).toHaveValue("5205");
});

test("the time on the dial and the step's estimates are confirmed separately", async () => {
  const user = userEvent.setup();
  renderDrones("/time", testStudy({ profile: "one-way", role: "delivery" }));
  const dial = await screen.findByRole("slider", {
    name: "Required time on the dial",
  });
  dial.focus();
  await user.keyboard("{ArrowDown}");
  expect(screen.getByLabelText(/^Required time \[/)).toHaveValue("58");
  await user.click(screen.getByRole("button", { name: "Confirm 1 estimate" }));
  expect(screen.queryByText("PROVISIONAL")).toBeNull();
});
