import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { setStudyStore } from "../storage/studyStore";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

test("a blank name is refused and a named study opens", async () => {
  const user = userEvent.setup();
  const { rows } = renderDrones();
  await user.click(await screen.findByRole("link", { name: /Create study/ }));
  await user.click(screen.getByRole("button", { name: /Create study/ }));
  expect(screen.getByRole("alert")).toHaveTextContent("Enter a name");
  expect(rows.size).toBe(0);

  await user.type(screen.getByLabelText("Name this drone study"), "Clinic run");
  await user.click(screen.getByRole("button", { name: /Create study/ }));
  expect(await screen.findByText("Clinic run")).toBeVisible();
  expect(screen.getByRole("link", { name: /^Mission/ })).toHaveAttribute(
    "aria-current",
    "page"
  );
  expect([...rows.values()][0].draft.choices).toEqual({
    bodyShape: "sections",
  });
});

test("opening and editing a study leaves general aviation storage alone", async () => {
  window.localStorage.setItem("design:projectName", '"Kestrel"');
  const before = JSON.stringify(window.localStorage);
  renderDrones("", testStudy());
  await screen.findByText("Saved locally");
  expect(JSON.stringify(window.localStorage)).toBe(before);
});

test("an unknown link says so", async () => {
  renderDrones("/not-here");
  expect(await screen.findByRole("alert")).toHaveTextContent("no study");
});

test("describes the drone sizing workflow on the studies index", async () => {
  renderDrones();
  expect(
    await screen.findByRole("heading", { name: "Drone studies" })
  ).toBeVisible();
  expect(
    screen.getByRole("heading", { name: "Mission and launch" })
  ).toBeVisible();
  expect(
    screen.getByRole("heading", { name: "Mass, energy, and trade-offs" })
  ).toBeVisible();
});
