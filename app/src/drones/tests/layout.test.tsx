import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { componentsOf, configurationConflicts } from "../model/components";
import { setStudyStore } from "../storage/studyStore";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

const ids = (choices: Record<string, string>) =>
  componentsOf(testStudy(choices).draft).map(({ id }) => id);

test("a flying wing has no tail or body", () => {
  expect(ids({ layout: "flying-wing" })).toEqual(["wing", "elevons"]);
});

test("part IDs do not change when the launch method does", () => {
  const hand = ids({ layout: "canard", launch: "hand" });
  const vtol = ids({ layout: "canard", launch: "vtol" });
  expect(vtol.slice(0, hand.length)).toEqual(hand);
  expect(vtol).toContain("lift-system");
});

test("contradictory landings are reported", () => {
  const conflicts = (choices: Record<string, string>) =>
    configurationConflicts(testStudy(choices).draft).length;
  expect(conflicts({ launch: "catapult", landing: "vertical" })).toBe(1);
  expect(conflicts({ launch: "vtol", landing: "vertical" })).toBe(0);
  expect(
    conflicts({ launch: "vtol", lift: "tail-sitter", landing: "wheels" })
  ).toBe(0);
});

test("going back to change the launch keeps the layout", async () => {
  const user = userEvent.setup();
  const study = testStudy({ launch: "vtol" });
  const { rows } = renderDrones("/layout", study);
  await user.click(await screen.findByRole("radio", { name: /Canard/ }));
  expect(screen.getByText("Vertical lift, not chosen")).toBeVisible();

  await user.click(screen.getByRole("link", { name: "← Launch" }));
  await user.click(screen.getByRole("radio", { name: /Hand launch/ }));
  await user.click(screen.getByRole("link", { name: "Layout →" }));
  expect(screen.getByRole("radio", { name: /Canard/ })).toBeChecked();
  expect(screen.queryByText("Vertical lift arrangement")).toBeNull();
  await waitFor(() =>
    expect(rows.get(study.id)?.draft.choices).toEqual({
      launch: "hand",
      layout: "canard",
    })
  );
});

test("conventional layouts start with Decode-1 and remember a different reference", async () => {
  const user = userEvent.setup();
  const study = testStudy();
  const { rows } = renderDrones("/layout", study);
  await user.click(await screen.findByRole("radio", { name: /Conventional/ }));
  const picker = screen.getByLabelText("Starting geometry");
  expect(picker).toHaveValue("decode1");
  await user.selectOptions(picker, "spotter");
  await user.click(screen.getByRole("radio", { name: /Canard/ }));
  expect(screen.queryByLabelText("Starting geometry")).toBeNull();
  await user.click(screen.getByRole("radio", { name: /Conventional/ }));
  expect(screen.getByLabelText("Starting geometry")).toHaveValue("spotter");
  await waitFor(() =>
    expect(rows.get(study.id)?.draft.choices).toEqual({
      layout: "conventional",
      referenceAirframe: "spotter",
    })
  );
});
