import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { GUIDE_PATH } from "../guide/guidePath";
import { DESIGNS, designsFor } from "../model/designs";
import { setStudyStore } from "../storage/studyStore";
import { renderDrones } from "./renderDrones";

afterEach(() => setStudyStore(null));

test("a study begins from an existing design and opens on the drawing", async () => {
  const user = userEvent.setup();
  const { rows } = renderDrones("/create");
  await user.type(screen.getByLabelText("Name this drone study"), "Mapper");
  expect(screen.queryByRole("group", { name: "Design" })).toBeNull();

  await user.click(screen.getByRole("button", { name: "An existing design" }));
  await user.click(screen.getByRole("button", { name: "Hand launch" }));
  const list = within(screen.getByRole("group", { name: "Design" }));
  expect(list.getAllByRole("radio")).toHaveLength(
    designsFor("hand").length
  );
  await user.click(list.getByRole("radio", { name: /Raven/ }));
  await user.click(screen.getByRole("button", { name: /Create study/ }));

  await waitFor(() => expect(rows.size).toBe(1));
  const [study] = rows.values();
  expect(study.name).toBe("Mapper");
  expect(study.draft.choices).toEqual(
    DESIGNS.find(({ name }) => name.includes("Raven"))?.choices
  );
  expect(await screen.findByRole("link", { name: /^Design/ })).toHaveAttribute(
    "aria-current",
    "page"
  );
});

test("the study list links to the guide for agents", async () => {
  renderDrones();
  expect(
    await screen.findByRole("link", { name: "guide for agents" })
  ).toHaveAttribute("href", GUIDE_PATH);
});
