import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { readChoice } from "../model/fields";
import { LAUNCH } from "../model/launchFields";
import { setStudyStore } from "../storage/studyStore";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

test("a new study has no launch method", async () => {
  renderDrones("/launch", testStudy());
  expect((await screen.findAllByText("Choose one")).length).toBe(1);
  screen
    .getAllByRole("radio")
    .forEach((radio) => expect(radio).not.toBeChecked());
});

test("each launch card carries its own drawing", async () => {
  const { container } = renderDrones("/launch", testStudy());
  await screen.findByRole("radio", { name: /Hand launch/ });
  LAUNCH.options.forEach(({ value, label }) => {
    const drawing = container.querySelector(`[data-launch="${value}"]`);
    expect(drawing?.closest("label")).toHaveTextContent(label);
  });
});

test("launch and landing are stored separately", async () => {
  const user = userEvent.setup();
  const study = testStudy();
  const { rows } = renderDrones("/launch", study);
  await user.click(await screen.findByRole("radio", { name: /Catapult/ }));
  await user.click(screen.getByRole("radio", { name: /Net/ }));
  await user.click(screen.getByRole("radio", { name: /VTOL/ }));
  expect(screen.queryByText("Landing method")).toBeNull();
  expect(screen.getByText(/Landing · Vertical/)).toBeVisible();
  await waitFor(() =>
    expect(rows.get(study.id)?.draft.choices).toEqual({
      launch: "vtol",
      landing: "net",
    })
  );
});

test("an unknown or provisional option counts as not chosen", () => {
  expect(readChoice(testStudy({ launch: "rocket" }).draft, LAUNCH)).toBeNull();
  expect(
    readChoice(
      { choices: { launch: "hand" }, provisional: ["launch"], locked: [], parent: null },
      LAUNCH
    )
  ).toBeNull();
});

test("automatic landings ignore a previous catapult recovery", async () => {
  const user = userEvent.setup();
  renderDrones("/launch", testStudy({ launch: "catapult", landing: "parachute" }));
  expect(await screen.findByRole("radio", { name: /Parachute/ })).toBeChecked();
  for (const [launch, landing] of [
    [/Hand launch/, /Landing · Belly or skid/],
    [/Wheeled takeoff/, /Landing · Wheels/],
    [/VTOL/, /Landing · Vertical/],
  ]) {
    await user.click(screen.getByRole("radio", { name: launch }));
    expect(screen.getByText(landing)).toBeVisible();
    expect(screen.queryByRole("radio", { name: /Parachute/ })).toBeNull();
  }
});
