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

test("the study list links to the agent instructions", async () => {
  renderDrones();
  expect(
    await screen.findByRole("link", { name: "Agent instructions" })
  ).toHaveAttribute("href", GUIDE_PATH);
});

test("the selected design is reviewed beside the list with its figures", async () => {
  const user = userEvent.setup();
  renderDrones("/create");
  await user.click(screen.getByRole("button", { name: "An existing design" }));
  const list = within(screen.getByRole("group", { name: "Design" }));
  await user.click(list.getByRole("radio", { name: /Mugin EV350/ }));

  const review = within(
    screen.getByRole("complementary", { name: "Mugin EV350 review" })
  );
  expect(review.getByText("Take-off mass (kg)").nextSibling).toHaveTextContent(
    "23"
  );
  expect(review.getByText("Vertical lift arrangement")).toBeInTheDocument();
  expect(
    review.getByRole("button", { name: /Create study/ })
  ).toBeInTheDocument();
});

test("a design names its material once on its card, and only when known", async () => {
  const user = userEvent.setup();
  renderDrones("/create");
  await user.click(screen.getByRole("button", { name: "An existing design" }));
  const list = within(screen.getByRole("group", { name: "Design" }));
  const known = designsFor("vtol").filter(({ choices }) => choices.material);

  expect(known.length).toBeGreaterThan(0);
  known.forEach(({ name, choices }) => {
    const card = list.getByText(name).closest("label")!;
    expect(within(card).getAllByText(choices.material)).toHaveLength(1);
  });
  expect(list.getAllByText(/fibre|foam|composite|Kevlar/)).toHaveLength(
    known.length
  );
});

test("a design drawn from above shows its motors where it places them", async () => {
  const user = userEvent.setup();
  renderDrones("/create");
  await user.click(screen.getByRole("button", { name: "An existing design" }));
  const list = within(screen.getByRole("group", { name: "Design" }));
  const motorsOf = (name: string) =>
    [
      ...list
        .getByRole("img", { name: `${name} from above` })
        .querySelectorAll("[data-drive]"),
    ].map((motor) => motor.getAttribute("data-drive"));

  expect(motorsOf("Standard VTOL survey")).toEqual([
    "motor0",
    "lift0",
    "lift1",
    "lift2",
    "lift3",
  ]);
  expect(motorsOf("Tail-sitter inspection")).toEqual(["motor0", "motor1"]);
});
