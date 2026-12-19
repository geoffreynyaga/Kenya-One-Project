import { evaluate } from "../model/evaluate";
import { readNumber, toText, writeChoices } from "../model/fields";
import { problemWith, fieldsOf } from "../model/requirements";
import { confirmStarts, openStarts, startsOf } from "../model/starts";
import { testStudy } from "./renderDrones";

const BATTERY = { usableShare: "80", packEfficiency: "95" };

const draftOf = (choices: Record<string, string>) =>
  testStudy({
    launch: "catapult",
    landing: "net",
    role: "delivery",
    profile: "return",
    ...choices,
  }).draft;

const confirmed = (choices: Record<string, string>) => {
  const draft = draftOf(choices);
  return confirmStarts(draft, openStarts(draft, startsOf(draft)));
};

const PROFILES = ["return", "station-return", "one-way", "overhead"];
const LAYOUTS = ["flying-wing", "canard", "bwb", "conventional"];

describe.each(LAYOUTS)("a %s", (layout) => {
  test.each(PROFILES)("flying %s starts from a design that closes", (profile) => {
    const draft = confirmed({ ...BATTERY, layout, profile });
    const open = fieldsOf(draft).filter((field) => problemWith(draft, field));
    expect(open.map(({ id }) => id)).toEqual([]);
    const result = evaluate(draft);
    if (result.status !== "ok") throw new Error(result.status);
    expect(
      result.evidence.filter(({ finding }) => finding === "not-met")
    ).toEqual([]);
  });

  test("launched by hand it starts smaller", () => {
    const avionics = (launch: string) =>
      Number(startsOf(draftOf({ ...BATTERY, layout, launch })).preview.choices.avionicsMass);
    expect(avionics("hand")).toBeLessThan(avionics("catapult"));
  });
});

test("only the figures without a published value stay blank", () => {
  const draft = confirmed({ layout: "conventional" });
  const open = fieldsOf(draft).filter((field) => problemWith(draft, field));
  expect(open.map(({ id }) => id)).toEqual(Object.keys(BATTERY));
});

test("estimates change nothing until confirmed", () => {
  const draft = draftOf({ layout: "conventional", ...BATTERY });
  startsOf(draft);
  expect(draft.choices.span).toBeUndefined();
  expect(evaluate(draft).status).toBe("blocked");
});

test("an entry is kept and the rest is estimated around it", () => {
  const span = (payloadMass: string) =>
    Number(
      startsOf(
        draftOf({ ...BATTERY, layout: "conventional", payloadMass })
      ).preview.choices.span
    );
  expect(span("8")).toBeGreaterThan(span("2"));
  const fixed = startsOf(draftOf({ layout: "conventional", span: "5" }));
  expect(fixed.preview.choices.span).toBe("5");
  expect(fixed.byId.has("rootChord")).toBe(true);
});

test("a cleared entry stays blank", () => {
  const draft = draftOf({ layout: "conventional", span: "" });
  const starts = startsOf(draft);
  expect(starts.preview.choices.span).toBe("");
  expect(openStarts(draft, starts).some(({ field }) => field.id === "span")).toBe(
    false
  );
});

test("estimates follow the units and references in use", () => {
  const { preview } = startsOf(
    draftOf({
      altitudeUnit: "ft",
      ceilingDatum: "sea",
      launchElevation: "5000",
      timeUnit: "h",
    })
  );
  expect(preview.choices.ceiling).toBe("5400");
  expect(preview.choices.outboundAltitude).toBe("400");
  expect(preview.choices.requiredTime).toBe("1");
});

test("every estimate is usable and says where it comes from", () => {
  LAYOUTS.forEach((layout) => {
    const { byId, preview } = startsOf(draftOf({ layout }));
    byId.forEach(({ field, value, basis }) => {
      expect(basis).not.toBe("");
      const draft = writeChoices(preview, { [field.id]: value });
      if (field.kind === "number")
        expect(readNumber(draft, field).status).toBe("ok");
      expect(value).toBe(
        field.kind === "number" ? toText(Number(value)) : value
      );
    });
  });
});

test("a fixed span with high launch loading uses a provisional aspect ratio", () => {
  const starts = startsOf(draftOf({layout:"conventional", launch:"hand",payloadMass:"10",span:"3"}));
  expect(Number(starts.preview.choices.tailplaneSpan)).toBeLessThan(3);
  expect(starts.byId.get("rootChord")?.basis).toContain("too small");
  const manual = startsOf(draftOf({layout:"conventional",launch:"hand",payloadMass:"10",span:"3",rootChord:"3.03"}));
  expect(manual.preview.choices.rootChord).toBe("3.03");
});
