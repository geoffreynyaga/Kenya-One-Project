import { BOOM_FIELDS } from "./boom";
import { CONSTRAINT_FIELDS } from "./constraints";
import { CONTROLS_FIELDS } from "./controls";
import { costFieldsFor } from "./cost";
import { DRAG_FIELDS } from "./dragBuildup";
import { ENVELOPE_FIELDS } from "./envelope";
import { powerFields } from "./powerSystem";
import {
  ALTITUDE_UNIT,
  altitudeProfile,
  altitudeUnit,
  CEILING,
  CEILING_DATUM,
  CRUISE_ALTITUDES,
  CRUISE_DATUM,
  LAUNCH_ELEVATION,
} from "./altitudeFields";
import { sectionsProblem } from "./bodySections";
import { configurationConflicts, type Conflict } from "./components";
import { designFields } from "./designFields";
import { ENERGY_FIELDS, VTOL_ENERGY_FIELDS } from "./energyFields";
import { evidenceFields } from "./evidenceFields";
import { optionLabel, readChoice, readNumber, type FieldSpec } from "./fields";
import { landingField, landingOf, LAUNCH } from "./launchFields";
import { LAYOUT, LIFT } from "./layoutFields";
import { hasLiftRotors } from "./liftSystem";
import { LIMITS } from "./limitFields";
import { hasPhase, phasesOf, PROFILE, ROLE } from "./missionFields";
import {
  collects,
  COLLECTED_MASS,
  DELIVERED_MASS,
  delivers,
  ENVELOPE,
  MOUNT,
  PAYLOAD_EVENT,
  PAYLOAD_MASS,
  payloadPlan,
} from "./payloadFields";
import { OUTBOUND_KM, PACK, RETURN_KM } from "./rangeFields";
import { sizingFieldsFor } from "./sizingFields";
import { installedPower } from "./powerSystem";
import { ribFields } from "./ribs";
import { sparFields } from "./spar";
import type { Draft } from "./study";
import {
  asksStationTime,
  REQUIRED_TIME,
  STATION_TIME,
  TIME_MEASURE,
  timeRequirement,
  timeUnit,
} from "./timeFields";

/** Every field this mission needs, given the choices made so far. */
export function requiredFields(draft: Draft): FieldSpec[] {
  const fields: (FieldSpec | false)[] = [
    LAUNCH,
    landingField(draft) ?? false,
    LAYOUT,
    readChoice(draft, LAUNCH) === "vtol" && LIFT,
    ROLE,
    PROFILE,
    hasPhase(draft, "outbound") && OUTBOUND_KM,
    hasPhase(draft, "return") && RETURN_KM,
    hasPhase(draft, "return") && PACK,
    LAUNCH_ELEVATION,
    CEILING,
    CEILING_DATUM,
    CRUISE_DATUM,
    ...phasesOf(draft).map(({ id }) => CRUISE_ALTITUDES[id]),
    REQUIRED_TIME,
    TIME_MEASURE,
    asksStationTime(draft) && STATION_TIME,
    PAYLOAD_MASS,
    PAYLOAD_EVENT,
    delivers(draft) && DELIVERED_MASS,
    collects(draft) && COLLECTED_MASS,
    ...(payloadPlan(draft).carriesLoad
      ? [...Object.values(ENVELOPE), MOUNT]
      : []),
  ];
  return fields.filter((field) => field !== false);
}

/** What has to be done before `field` can be relied on, or null. */
export function problemWith(draft: Draft, field: FieldSpec): string | null {
  if (field.kind === "choice")
    return readChoice(draft, field) ? null : "Choose one.";
  if (field.kind === "sections") return sectionsProblem(draft);
  const reading = readNumber(draft, field);
  if (field.optional && reading.status === "missing") return null;
  return reading.status === "ok" ? null : reading.message;
}

export interface Requirement {
  field: FieldSpec;
  /** The entry as text with its unit, or null when it cannot be relied on. */
  value: string | null;
  /** What to do about it when `value` is null. */
  problem: string | null;
}

/** The unit an entry is in now, which for height and time is a choice. */
export const unitOf = (draft: Draft, step: string, unit: string) => {
  if (step === ALTITUDE_UNIT.step) return altitudeUnit(draft);
  return step === REQUIRED_TIME.step ? timeUnit(draft) : unit;
};

export function requirementsOf(draft: Draft): Requirement[] {
  return requiredFields(draft).map((field) => {
    const problem = problemWith(draft, field);
    if (problem) return { field, value: null, problem };
    const text = draft.choices[field.id];
    let value = text;
    if (field.kind === "choice")
      value = optionLabel(field, readChoice(draft, field));
    else if (field.kind === "number")
      value = `${Number(text)} ${unitOf(draft, field.step, field.unit)}`;
    return { field, value, problem };
  });
}

/** Entries that are each valid but contradict one another. */
export function missionConflicts(draft: Draft): Conflict[] {
  const at = (step: string, messages: string[]) =>
    messages.map((message) => ({ step, message }));
  return [
    ...configurationConflicts(draft),
    ...at("altitude", altitudeProfile(draft).conflicts),
    ...at("time", timeRequirement(draft).conflicts),
    ...at("payload", payloadPlan(draft).conflicts),
  ];
}

/** Every entry this study has in use, given the choices made so far. */
export const fieldsOf = (draft: Draft): FieldSpec[] => [
  ...requiredFields(draft),
  ...designFields(draft),
  ...(hasLiftRotors(draft) ? BOOM_FIELDS : []),
  ...sparFields(draft),
  ...ribFields(draft),
  ...CONTROLS_FIELDS,
  ...powerFields(draft, sizingFieldsFor(draft, Boolean(installedPower(draft)))),
  ...DRAG_FIELDS,
  ...CONSTRAINT_FIELDS,
  ...powerFields(draft, ENERGY_FIELDS),
  ...(readChoice(draft, LAUNCH) === "vtol" || landingOf(draft) === "vertical"
    ? VTOL_ENERGY_FIELDS
    : []),
  ...ENVELOPE_FIELDS,
  ...evidenceFields(draft),
  ...LIMITS,
  ...costFieldsFor(draft),
];

/** Steps with something still to enter or a contradiction to settle. */
export function openSteps(draft: Draft): Set<string> {
  return new Set([
    ...fieldsOf(draft)
      .filter((field) => problemWith(draft, field))
      .map(({ step }) => step),
    ...missionConflicts(draft).map(({ step }) => step),
  ]);
}
