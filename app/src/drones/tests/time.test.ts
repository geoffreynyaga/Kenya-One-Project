import {
  convertTimes,
  durationLabel,
  timeRequirement,
} from "../model/timeFields";
import { testStudy } from "./renderDrones";

const time = (choices: Record<string, string>) =>
  timeRequirement(testStudy(choices).draft);
const LEGS = {
  profile: "station-return",
  outboundKm: "60",
  returnKm: "60",
  requiredTime: "2",
  timeUnit: "h",
};

test("two hours on station is not a two-hour deadline", () => {
  const station = time({ ...LEGS, timeMeasure: "station" });
  expect(station.stationMin).toBe(120);
  expect(station.travelMin).toBeNull();

  const deadline = time({
    ...LEGS,
    timeMeasure: "deadline",
    stationTime: "0.5",
  });
  expect(deadline.stationMin).toBe(30);
  expect(deadline.travelMin).toBe(90);
  expect(deadline.groundSpeedKmh).toBeCloseTo(80, 10);
});

test("a deadline without its station time gives no ground speed", () => {
  const open = time({ ...LEGS, timeMeasure: "deadline" });
  expect(open.stationMin).toBeNull();
  expect(open.groundSpeedKmh).toBeNull();
});

test("station time that fills the deadline is a conflict", () => {
  const full = time({ ...LEGS, timeMeasure: "deadline", stationTime: "2" });
  expect(full.conflicts).toHaveLength(1);
  expect(full.groundSpeedKmh).toBeNull();
});

test("station time needs a profile that stays", () => {
  expect(
    time({ ...LEGS, profile: "return", timeMeasure: "station" }).conflicts
  ).toHaveLength(1);
});

test("near launch the whole required time is spent on station", () => {
  expect(
    time({
      profile: "overhead",
      requiredTime: "45",
      timeMeasure: "endurance",
    }).stationMin
  ).toBe(45);
});

test("units convert and durations read as hours and minutes", () => {
  expect(
    convertTimes(testStudy({ requiredTime: "90" }).draft, "h").requiredTime
  ).toBe("1.5");
  expect(durationLabel(119.7)).toBe("2 h");
  expect(durationLabel(95)).toBe("1 h 35 min");
});
