import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { phasesOf, PROFILE } from "../model/missionFields";
import { setStudyStore } from "../storage/studyStore";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

const ids = (profile: string) =>
  phasesOf(testStudy({ profile }).draft).map(({ id }) => id);

test("phases follow the chosen profile", () => {
  expect(ids("station-return")).toEqual(["outbound", "station", "return"]);
  expect(ids("one-way")).toEqual(["outbound"]);
  expect(phasesOf(testStudy().draft)).toEqual([]);
});

test("cancelling a brief edit keeps the applied text and earlier choices", async () => {
  const user = userEvent.setup();
  const study = testStudy({
    launch: "hand",
    layout: "canard",
    brief: "Carry 5 kg.",
  });
  const { rows } = renderDrones("/mission", study);
  const brief = await screen.findByLabelText("Brief");
  await user.type(brief, " Come back.");
  await user.click(screen.getByRole("button", { name: "Cancel edit" }));
  expect(brief).toHaveValue("Carry 5 kg.");
  expect(rows.get(study.id)?.draft.choices).toEqual(study.draft.choices);

  await user.type(brief, " Come back.");
  await user.click(screen.getByRole("button", { name: "Apply brief" }));
  await waitFor(() =>
    expect(rows.get(study.id)?.draft.choices).toEqual({
      ...study.draft.choices,
      brief: "Carry 5 kg. Come back.",
    })
  );
});

test("each profile has an illustrated, selectable route", async () => {
  const user = userEvent.setup();
  const study = testStudy();
  const { container, rows } = renderDrones("/mission", study);
  await screen.findByText("Flight profile");
  for (const { value, label } of PROFILE.options) {
    const route = container.querySelector(`[data-profile="${value}"]`);
    expect(route?.closest("label")).toHaveTextContent(label);
    const path = route?.querySelector("path");
    if (!path) throw new Error("Missing route for " + value);
    await user.click(path);
    await waitFor(() => expect(rows.get(study.id)?.draft.choices.profile).toBe(value));
  }
});
