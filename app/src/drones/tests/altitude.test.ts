import {
  altitudeProfile,
  convertAltitudes,
} from "../model/altitudeFields";
import { writeChoices } from "../model/fields";
import { testStudy } from "./renderDrones";

const draft = (choices: Record<string, string>) => testStudy(choices).draft;
const BASE = { profile: "one-way", launchElevation: "1600", ceiling: "3000" };

test("a maximum alone leaves the cruise height unset", () => {
  const profile = altitudeProfile(draft({ ...BASE, ceilingDatum: "launch" }));
  expect(profile.ceilingM).toBe(3000);
  expect(profile.phases[0].heightM).toBeNull();
});

test("heights on different references are compared above launch", () => {
  const mixed = {
    ...BASE,
    ceilingDatum: "sea",
    cruiseDatum: "launch",
  };
  expect(
    altitudeProfile(draft({ ...mixed, outboundAltitude: "1500" })).conflicts
  ).toHaveLength(1);
  expect(
    altitudeProfile(draft({ ...mixed, outboundAltitude: "1400" })).conflicts
  ).toHaveLength(0);
});

test("one shared reference compares without the launch elevation", () => {
  const profile = altitudeProfile(
    draft({
      profile: "one-way",
      ceiling: "3000",
      ceilingDatum: "sea",
      cruiseDatum: "sea",
      outboundAltitude: "3200",
    })
  );
  expect(profile.phases[0].heightM).toBeNull();
  expect(profile.conflicts).toEqual([
    "Outbound altitude is above the maximum altitude.",
  ]);
});

test("switching units converts entries and returns to the same numbers", () => {
  const start = draft({ ...BASE, outboundAltitude: "oops" });
  const feet = writeChoices(start, convertAltitudes(start, "ft"));
  expect(feet.choices.ceiling).toBe("9842.5197");
  expect(feet.choices.outboundAltitude).toBe("oops");
  const metres = writeChoices(feet, convertAltitudes(feet, "m"));
  expect(metres.choices.ceiling).toBe("3000");
  expect(metres.choices.launchElevation).toBe("1600");
});
