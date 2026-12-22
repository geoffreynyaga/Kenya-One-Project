import { z } from "zod";

import { M_PER_FT } from "../../domain/constants";
import {
  readChoice,
  readNumber,
  readText,
  toText,
  type ChoiceField,
  type NumberField,
} from "./fields";
import { phasesOf, type PhaseId } from "./missionFields";
import type { Draft } from "./study";

const height = z.number();

const altitude = (id: string, label: string, hint: string): NumberField => ({
  id,
  kind: "number",
  label,
  unit: "m",
  step: "altitude",
  schema: height,
  hint,
});

export const LAUNCH_ELEVATION = altitude(
  "launchElevation",
  "Launch elevation",
  "Height of the launch point above mean sea level. Sea level is 0, and places below it are negative."
);
export const CEILING = altitude(
  "ceiling",
  "Maximum altitude",
  "The highest the aircraft may fly on this mission. It is a limit, so it does not set the cruise altitude."
);
export const CRUISE_ALTITUDES: Record<PhaseId, NumberField> = {
  outbound: altitude(
    "outboundAltitude",
    "Outbound altitude",
    "The level height held on the way to the site."
  ),
  station: altitude(
    "stationAltitude",
    "On-station altitude",
    "The level height held while working on station."
  ),
  return: altitude(
    "returnAltitude",
    "Return altitude",
    "The level height held on the way back. With the load gone it may differ from the outbound height."
  ),
};

export const ALTITUDE_UNIT: ChoiceField = {
  id: "altitudeUnit",
  kind: "choice",
  label: "Altitude unit",
  step: "altitude",
  hint: "Switching converts the heights already entered. One foot is 0.3048 m.",
  options: [
    { value: "m", label: "m", note: "Metres" },
    { value: "ft", label: "ft", note: "Feet" },
  ],
};

const DATUMS = [
  {
    value: "launch",
    label: "Above launch",
    note: "Measured from the launch point",
  },
  {
    value: "sea",
    label: "Above sea level",
    note: "Measured from mean sea level",
  },
] as const;

export const CEILING_DATUM: ChoiceField = {
  id: "ceilingDatum",
  kind: "choice",
  label: "Maximum measured",
  step: "altitude",
  hint: "Local airspace limits are usually given above the ground, and charted ones above sea level.",
  options: DATUMS,
};
export const CRUISE_DATUM: ChoiceField = {
  id: "cruiseDatum",
  kind: "choice",
  label: "Flight altitudes measured",
  step: "altitude",
  hint: "The reference for every level height below.",
  options: DATUMS,
};

export type AltitudeUnit = "m" | "ft";

export const altitudeUnit = (draft: Draft): AltitudeUnit =>
  readChoice(draft, ALTITUDE_UNIT) === "ft" ? "ft" : "m";

const toMetres = (value: number, unit: AltitudeUnit) =>
  unit === "ft" ? value * M_PER_FT : value;

/** Every entered height restated in `to`, with the unit change itself. */
export function convertAltitudes(
  draft: Draft,
  to: AltitudeUnit
): Record<string, string> {
  const from = altitudeUnit(draft);
  const changes: Record<string, string> = { [ALTITUDE_UNIT.id]: to };
  if (from === to) return changes;
  [LAUNCH_ELEVATION, CEILING, ...Object.values(CRUISE_ALTITUDES)].forEach(
    ({ id, schema }) => {
      const reading = readText(draft.choices[id] ?? "", schema);
      if (reading.status !== "ok") return;
      const metres = toMetres(reading.value, from);
      changes[id] = toText(to === "ft" ? metres / M_PER_FT : metres);
    }
  );
  return changes;
}

export interface AltitudeProfile {
  elevationM: number | null;
  /** Metres above launch, or null where that cannot be worked out yet. */
  ceilingM: number | null;
  phases: { id: PhaseId; label: string; heightM: number | null }[];
  conflicts: string[];
}

/**
 * Heights on one common reference. A height above sea level is only comparable
 * with one above launch once the launch elevation is known.
 */
export function altitudeProfile(draft: Draft): AltitudeProfile {
  const unit = altitudeUnit(draft);
  const metres = (field: NumberField) => {
    const reading = readNumber(draft, field);
    return reading.status === "ok" ? toMetres(reading.value, unit) : null;
  };
  const elevation = metres(LAUNCH_ELEVATION);
  const ceilingDatum = readChoice(draft, CEILING_DATUM);
  const cruiseDatum = readChoice(draft, CRUISE_DATUM);
  const aboveLaunch = (height: number | null, datum: string | null) => {
    if (height === null || datum === null) return null;
    if (datum === "launch") return height;
    return elevation === null ? null : height - elevation;
  };

  const ceiling = metres(CEILING);
  const ceilingM = aboveLaunch(ceiling, ceilingDatum);
  const conflicts: string[] = [];
  if (ceilingM !== null && ceilingM <= 0)
    conflicts.push("The maximum altitude is not above the launch point.");

  const phases = phasesOf(draft).map(({ id, label }) => {
    const entered = metres(CRUISE_ALTITUDES[id]);
    const heightM = aboveLaunch(entered, cruiseDatum);
    // Two heights on the same reference compare without the launch elevation.
    const overLimit =
      ceilingDatum !== null && ceilingDatum === cruiseDatum
        ? entered !== null && ceiling !== null && entered > ceiling
        : heightM !== null && ceilingM !== null && heightM > ceilingM;
    if (overLimit)
      conflicts.push(`${label} altitude is above the maximum altitude.`);
    if (heightM !== null && heightM <= 0)
      conflicts.push(`${label} altitude is not above the launch point.`);
    return { id, label, heightM };
  });

  return { elevationM: elevation, ceilingM, phases, conflicts };
}

/** What to enter, in the study's unit and reference, for a height above launch. */
export function altitudeEntry(
  draft: Draft,
  datum: ChoiceField,
  heightM: number
): number {
  const elevationM = altitudeProfile(draft).elevationM ?? 0;
  const metres =
    heightM + (readChoice(draft, datum) === "sea" ? elevationM : 0);
  return altitudeUnit(draft) === "ft" ? metres / M_PER_FT : metres;
}

/** A height in metres as text in the study's unit. */
export function heightLabel(metres: number, unit: AltitudeUnit): string {
  return `${toText(unit === "ft" ? metres / M_PER_FT : metres, 1)} ${unit}`;
}
