import { mapTiles } from "../ui/RangeFigure";
import { vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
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
      {
        choices: { outboundKm: "200" },
        provisional: ["outboundKm"],
        locked: [],
        parent: null,
      },
      OUTBOUND_KM
    ).status
  ).toBe("provisional");
});

test("the return follows the outbound distance until it is entered", async () => {
  const user = userEvent.setup();
  renderDrones("/range", testStudy({ profile: "return" }));
  const out = await screen.findByLabelText(/^Outbound distance km$/);
  const back = screen.getByLabelText(/^Return distance km$/);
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
  expect(screen.getByLabelText(/^Outbound distance km$/)).toHaveValue("91");
});

test("the return marker changes only its leg and the original tabs stay separate", async () => {
  const user = userEvent.setup();
  renderDrones(
    "/range",
    testStudy({ profile: "return", outboundKm: "10", returnKm: "12" })
  );
  await user.click(
    await screen.findByRole("button", { name: "Return, 12 km" })
  );
  screen
    .getByRole("slider", { name: "Return distance on the drawing" })
    .focus();
  await user.keyboard("{ArrowUp}");
  expect(screen.getByLabelText(/^Return distance km$/)).toHaveValue("12.2");
  expect(screen.getByLabelText(/^Outbound distance km$/)).toHaveValue("10");
  await user.click(screen.getByRole("link", { name: "Altitude →" }));
  expect(screen.getByRole("link", { name: /^Altitude(, \d+ to (settle|fix))?$/ })).toHaveAttribute(
    "aria-current",
    "page"
  );
  await user.click(screen.getByRole("link", { name: /^Time(, \d+ to (settle|fix))?$/ }));
  expect(
    screen.getByRole("slider", { name: "Required time on the dial" })
  ).toBeVisible();
  expect(
    screen.queryByRole("navigation", { name: "Range and time" })
  ).toBeNull();
});

test("a local mission zooms closer than a regional one and extreme distances use the diagram", () => {
  const zoom = (reach: number) => Number(mapTiles(reach)[0].url.split("/")[3]);
  expect(zoom(10)).toBeGreaterThan(zoom(200));
  expect(mapTiles(0.000001)).toEqual([]);
  expect(mapTiles(1e8)).toEqual([]);
});

test("a city search moves the map, preserves distances and does not import elevation", async () => {
  const user = userEvent.setup();
  const study = testStudy({
    profile: "one-way",
    outboundKm: "10",
    launchElevation: "2300",
  });
  const city = {
    name: "Copenhagen",
    country: "Denmark",
    latitude: 55.67594,
    longitude: 12.56553,
  };
  const request = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      new Response(JSON.stringify({ results: [{ ...city, elevation: 14 }] }))
    );
  try {
    const { rows, container } = renderDrones("/range", study);
    const input = await screen.findByLabelText("Map start point");
    const firstTile = container.querySelector("img")?.src;
    await user.type(input, "Copenhagen{Enter}");
    await user.click(
      await screen.findByRole("button", { name: /Copenhagen · Denmark/ })
    );
    expect(await screen.findByText("Copenhagen")).toBeVisible();
    expect(container.querySelector("img")?.src).not.toBe(firstTile);
    await waitFor(() =>
      expect(rows.get(study.id)?.draft.choices).toEqual({
        ...study.draft.choices,
        mapOrigin: JSON.stringify({
          name: city.name,
          latitude: city.latitude,
          longitude: city.longitude,
          country: city.country,
        }),
      })
    );
    await user.click(screen.getByRole("button", { name: "Reset to Nairobi" }));
    expect(await screen.findByText("Nairobi")).toBeVisible();
  } finally {
    request.mockRestore();
  }
});
