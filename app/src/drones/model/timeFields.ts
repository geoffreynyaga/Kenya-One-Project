import { z } from "zod";

import {
  readChoice,
  readNumber,
  readText,
  toText,
  type ChoiceField,
  type NumberField,
} from "./fields";
import { hasPhase } from "./missionFields";
import { rangeSummary } from "./rangeFields";
import type { Draft } from "./study";

export const TIME_UNIT: ChoiceField = {
  id: "timeUnit",
  kind: "choice",
  label: "Time unit",
  step: "time",
  hint: "Switching converts the times already entered.",
  options: [
    { value: "min", label: "min", note: "Minutes" },
    { value: "h", label: "h", note: "Hours" },
  ],
};

export const TIME_MEASURE: ChoiceField = {
  id: "timeMeasure",
  kind: "choice",
  label: "What the time limits",
  step: "time",
  hint: "The same two hours is a different requirement in each case. Airborne time and time on station are minimums. A deadline is a maximum.",
  options: [
    {
      value: "endurance",
      label: "Time airborne, at least",
      note: "From launch to landing",
    },
    {
      value: "station",
      label: "Time on station, at least",
      note: "Travel to and from the site is extra",
    },
    {
      value: "deadline",
      label: "Whole flight, at most",
      note: "Landed before the time runs out",
    },
  ],
};

const duration = z.number().positive("Enter a time above zero.");

export const REQUIRED_TIME: NumberField = {
  id: "requiredTime",
  kind: "number",
  label: "Required time",
  unit: "min",
  step: "time",
  schema: duration,
  hint: "The time the choice below refers to.",
};
export const STATION_TIME: NumberField = {
  id: "stationTime",
  kind: "number",
  label: "Time on station",
  unit: "min",
  step: "time",
  schema: duration,
  hint: "How long the aircraft works at the site between the outbound and return legs.",
};

export type TimeUnit = "min" | "h";

export const timeUnit = (draft: Draft): TimeUnit =>
  readChoice(draft, TIME_UNIT) === "h" ? "h" : "min";

/** Every entered time restated in `to`, with the unit change itself. */
export function convertTimes(
  draft: Draft,
  to: TimeUnit
): Record<string, string> {
  const from = timeUnit(draft);
  const changes: Record<string, string> = { [TIME_UNIT.id]: to };
  if (from === to) return changes;
  [REQUIRED_TIME, STATION_TIME].forEach(({ id, schema }) => {
    const reading = readText(draft.choices[id] ?? "", schema);
    if (reading.status === "ok")
      changes[id] = toText(to === "h" ? reading.value / 60 : reading.value * 60);
  });
  return changes;
}

/** The profile has a station phase, but its time is not the required one. */
export const asksStationTime = (draft: Draft): boolean =>
  hasPhase(draft, "station") &&
  hasPhase(draft, "outbound") &&
  readChoice(draft, TIME_MEASURE) !== null &&
  readChoice(draft, TIME_MEASURE) !== "station";

export interface TimeRequirement {
  measure: "endurance" | "station" | "deadline" | null;
  requiredMin: number | null;
  /** Minutes on station. Zero when the profile has no station phase. */
  stationMin: number | null;
  /** Minutes left for travel under a deadline. */
  travelMin: number | null;
  /**
   * Mean speed over the ground needed to meet a deadline. Wind separates it
   * from airspeed, so it is not a cruise speed.
   */
  groundSpeedKmh: number | null;
  conflicts: string[];
}

export function timeRequirement(draft: Draft): TimeRequirement {
  const toMinutes = timeUnit(draft) === "h" ? 60 : 1;
  const minutes = (field: NumberField) => {
    const reading = readNumber(draft, field);
    return reading.status === "ok" ? reading.value * toMinutes : null;
  };
  const measure = readChoice(
    draft,
    TIME_MEASURE
  ) as TimeRequirement["measure"];
  const requiredMin = minutes(REQUIRED_TIME);
  const conflicts: string[] = [];

  if (measure === "station" && hasPhase(draft, "outbound") && !hasPhase(draft, "station"))
    conflicts.push(
      "This flight profile has no time on station. Choose a profile that stays at the site, or measure something else."
    );

  let stationMin: number | null = 0;
  if (measure === "station") stationMin = requiredMin;
  else if (asksStationTime(draft)) stationMin = minutes(STATION_TIME);
  else if (hasPhase(draft, "station")) stationMin = requiredMin;

  let travelMin: number | null = null;
  let groundSpeedKmh: number | null = null;
  if (
    measure === "deadline" &&
    hasPhase(draft, "outbound") &&
    requiredMin !== null &&
    stationMin !== null
  ) {
    const left = requiredMin - stationMin;
    if (left <= 0)
      conflicts.push(
        "Time on station uses the whole deadline, which leaves none for travel."
      );
    else {
      travelMin = left;
      const { totalKm } = rangeSummary(draft);
      if (totalKm !== null) groundSpeedKmh = totalKm / (left / 60);
    }
  }
  return {
    measure,
    requiredMin,
    stationMin,
    travelMin,
    groundSpeedKmh,
    conflicts,
  };
}

/** Minutes as hours and minutes, to the nearest minute. */
export function durationLabel(minutes: number): string {
  const whole = Math.round(minutes);
  if (whole < 1) return "under 1 min";
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  return [hours ? `${hours} h` : "", rest ? `${rest} min` : ""]
    .filter(Boolean)
    .join(" ");
}
