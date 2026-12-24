import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { briefSuggestions, referenceOptions } from "../model/onboarding";
import { setStudyStore } from "../storage/studyStore";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

test("a brief stays a note until the proposed choices are confirmed", async () => {
  const user = userEvent.setup();
  const study = testStudy();
  const { rows } = renderDrones("/mission", study);
  const note =
    "Carry 5 kg, fly 20 km each way on the same battery. Hand launch.";
  await user.type(await screen.findByLabelText("Brief"), note);
  await user.click(screen.getByRole("button", { name: "Apply brief" }));
  expect(screen.getByText("Suggested from your brief")).toBeVisible();
  await waitFor(() =>
    expect(rows.get(study.id)?.draft.choices).toEqual({ brief: note })
  );
  await user.click(
    screen.getByRole("button", { name: "Confirm suggested entries" })
  );
  expect(screen.getByRole("radio", { name: /Out and back/ })).toBeChecked();
  await waitFor(() =>
    expect(rows.get(study.id)?.draft.choices).toEqual({
      brief: note,
      payloadMass: "5",
      outboundKm: "20",
      returnKm: "20",
      pack: "same",
      launch: "hand",
      profile: "return",
    })
  );
  await user.click(
    screen.getByRole("link", { name: /Choose a layout directly/ })
  );
  await user.click(screen.getByRole("radio", { name: /Conventional/ }));
  expect(
    screen.getByRole("link", { name: /Place equipment/ })
  ).toHaveAttribute("href", `/drones/${study.id}/equipment`);
});

test("suggestions leave entered and locked fields alone and reject repeated quantities", () => {
  const study = testStudy({
    brief: "Carry 4 kg or carry 8 kg. Survey 12 km each way. Fly for 2 hours.",
    role: "custom",
    outboundKm: "30",
  });
  study.draft.locked = ["returnKm"];
  expect(
    Object.fromEntries(
      briefSuggestions(study.draft).map((x) => [x.id, x.value])
    )
  ).toEqual({
    profile: "return",
    requiredTime: "120",
    timeMeasure: "endurance",
  });
});

test("the guided route skips distance for a local flight without hiding the Range tab", async () => {
  const user = userEvent.setup();
  renderDrones("/mission", testStudy({ profile: "overhead" }));
  expect(await screen.findByRole("link", { name: /^Range(, \d+ to (settle|fix))?$/ })).toBeVisible();
  await user.click(screen.getByRole("link", { name: "Altitude →" }));
  expect(screen.getByRole("link", { name: "← Mission" })).toBeVisible();
});

const load = {
  mount: "internal",
  payloadLength: "250",
  payloadWidth: "200",
  payloadHeight: "140",
  payloadMass: "2",
  payloadEvent: "retain",
};

test("a wider internal load starts on Decode-2 and an entered span is retained", async () => {
  const user = userEvent.setup();
  const study = testStudy({ ...load, span: "4" });
  study.draft.locked = ["span"];
  const { rows } = renderDrones("/layout", study);
  await user.click(await screen.findByRole("radio", { name: /Conventional/ }));
  expect(screen.getByLabelText("Starting geometry")).toHaveValue("decode2");
  await waitFor(() => expect(rows.get(study.id)?.draft.choices.span).toBe("4"));
  expect(rows.get(study.id)?.draft.locked).toEqual(["span"]);
});

test("span and internal load constraints can rule out every published starter", () => {
  const study = testStudy({ ...load, spanLimit: "3" });
  expect(referenceOptions(study.draft).first).toBeUndefined();
  expect(
    referenceOptions({ ...study.draft, provisional: ["spanLimit"] }).first?.id
  ).toBe("decode2");
  expect(
    referenceOptions({ ...study.draft, provisional: ["payloadWidth"] }).first
      ?.id
  ).toBe("decode1");
});

test("a site distance is only the outbound leg, even on the same battery", () => {
  const study = testStudy({
    brief: "Fly 200 km away and come back with the same battery.",
  });
  expect(
    Object.fromEntries(
      briefSuggestions(study.draft).map(({ id, value }) => [id, value])
    )
  ).toEqual({
    profile: "return",
    outboundKm: "200",
    pack: "same",
  });
});
