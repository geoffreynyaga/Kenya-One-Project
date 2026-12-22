import { fireEvent, screen } from "@testing-library/react";

import {
  judge,
  OBJECTIVES,
  score,
  withShapeOf,
} from "../model/objectives";
import { setStudyStore } from "../storage/studyStore";
import { FLYING_WING } from "./fixtures";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

const draft = (changes: Record<string, string> = {}) =>
  testStudy({ ...FLYING_WING, mount: "belly", ...changes }).draft;
const BASE = [20, 800, 400, 15, 4];

test("the score is the weighted mean of the improvements", () => {
  const better = [10, 800, 400, 30, 4];
  expect(score(draft({ "weight.mass": "50" }), BASE, better)).toBeCloseTo(2, 12);
  expect(
    score(draft({ "weight.mass": "50", "weight.span": "50" }), BASE, better)
  ).toBeCloseTo(Math.SQRT2, 12);
  expect(score(draft({ "weight.glide": "5" }), BASE, better)).toBeCloseTo(2, 12);
});

test("only the proportion between weights matters, and zero drops out", () => {
  const other = [18, 900, 380, 16, 4.4];
  const low = score(draft({ "weight.mass": "10", "weight.energy": "20" }), BASE, other);
  const high = score(
    draft({ "weight.mass": "50", "weight.energy": "100", "weight.span": "0" }),
    BASE,
    other
  );
  expect(high).toBeCloseTo(low ?? NaN, 12);
  expect(score(draft(), BASE, other)).toBeNull();
});

test("no priority makes up for a failed check or limit", () => {
  const strong = { "weight.power": "100" };
  expect(judge(draft(strong)).refusal).toBeNull();
  expect(judge(draft({ ...strong, spanLimit: "3" })).refusal).toBe(
    "Not met: widest span allowed"
  );
  expect(judge(draft({ ...strong, massLimit: "5" })).refusal).toMatch(
    "heaviest take-off"
  );
  expect(judge(draft({ ...strong, launchSpeed: "10" })).refusal).toMatch(
    "launch above the stall"
  );
  expect(
    judge(draft({ ...strong, launch: "vtol", lift: "tilt", landing: "vertical" }))
      .refusal
  ).toMatch("Not checked");
  expect(judge(draft({ spanLimit: "" })).refusal).toBe("Entries missing");
});

test("another design lends its shape and nothing else", () => {
  const mixed = withShapeOf(
    draft(),
    draft({ span: "3", cruiseSpeed: "200", payloadMass: "9" })
  );
  expect(mixed.choices.span).toBe("3");
  expect(mixed.choices.cruiseSpeed).toBe("72");
  expect(mixed.choices.payloadMass).toBe("5");
});

test("every objective is positive for a solved design", () => {
  const { values } = judge(draft());
  expect(values).toHaveLength(OBJECTIVES.length);
  expect(values?.every((value) => value > 0)).toBe(true);
});

test("raising a priority leaves the reserve check in force", async () => {
  renderDrones(
    "/objectives",
    testStudy({ ...FLYING_WING, mount: "belly", launchSpeed: "10" })
  );
  fireEvent.change(await screen.findByLabelText("Endurance"), {
    target: { value: "100" },
  });
  expect(screen.getByText("1 of 5")).toBeVisible();
  expect(
    screen.getAllByText("Not met: launch above the stall").length
  ).toBeGreaterThan(0);
});
