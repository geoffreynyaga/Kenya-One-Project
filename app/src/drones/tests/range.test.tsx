import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { readNumber, readText } from "../model/fields";
import { OUTBOUND_KM, rangeSummary } from "../model/rangeFields";
import { setStudyStore } from "../storage/studyStore";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

const summary = (choices: Record<string, string>) =>
  rangeSummary(testStudy(choices).draft);

test("legs add up and may differ", () => {
  const range = summary({
    profile: "return",
    outboundKm: "200",
    returnKm: "180",
    pack: "same",
  });
  expect(range.totalKm).toBe(380);
  expect(range.farthestSiteKm).toBe(180);
  expect(range.samePack).toBe(true);
});

test("an unanswered return leaves the total unknown", () => {
  expect(summary({ profile: "return", outboundKm: "200" }).totalKm).toBeNull();
});

test("a one-way flight ignores a leftover return distance", () => {
  expect(
    summary({ profile: "one-way", outboundKm: "200", returnKm: "180" }).totalKm
  ).toBe(200);
});

test("blank is missing rather than zero, and bad text is refused", () => {
  const status = (text: string) => readText(text, OUTBOUND_KM.schema).status;
  expect(status("  ")).toBe("missing");
  expect(status("0")).toBe("invalid");
  expect(status("-4")).toBe("invalid");
  expect(status("12km")).toBe("invalid");
  expect(status("Infinity")).toBe("invalid");
  expect(status("12.5")).toBe("ok");
});

test("a provisional number is not usable", () => {
  expect(
    readNumber(
      { choices: { outboundKm: "200" }, provisional: ["outboundKm"], locked: [], parent: null },
      OUTBOUND_KM
    ).status
  ).toBe("provisional");
});

test("the return follows the outbound distance until it is entered", async () => {
  const user = userEvent.setup();
  renderDrones("/range", testStudy({ profile: "return" }));
  const out = await screen.findByLabelText(/^Outbound distance \[/);
  const back = screen.getByLabelText(/^Return distance \[/);
  await user.clear(out);
  expect(back).toHaveValue("10");
  await user.type(out, "200");
  expect(back).toHaveValue("200");
  expect(screen.queryByText("400 km")).toBeNull();
  await user.click(
    screen.getByRole("button", { name: "Confirm return distance" })
  );
  expect(screen.getByText("400 km")).toBeVisible();

  await user.clear(back);
  expect(screen.getByText("Return distance not entered")).toBeVisible();
  await user.click(
    screen.getByRole("button", { name: "Use the estimate for return distance" })
  );
  expect(back).toHaveValue("200");
});

test("the site on the drawing sets the distance", async () => {
  const user = userEvent.setup();
  renderDrones("/range", testStudy({ profile: "one-way", outboundKm: "90" }));
  const site = await screen.findByRole("slider", {
    name: "Outbound distance on the drawing",
  });
  site.focus();
  await user.keyboard("{ArrowUp}");
  expect(screen.getByLabelText(/^Outbound distance \[/)).toHaveValue("91");
});
