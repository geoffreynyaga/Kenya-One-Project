import { BOOM_FIELDS } from "./boom";
import { CONSTRAINT_FIELDS } from "./constraints";
import { CONTROLS_FIELDS } from "./controls";
import { costFieldsFor } from "./cost";
import { DRAG_FIELDS } from "./dragBuildup";
import { ENVELOPE_FIELDS } from "./envelope";
import { activeSizingGroups, powerFields } from "./powerSystem";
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
import { sectionsInvalid, sectionsProblem } from "./bodySections";
import { configurationConflicts, type Conflict } from "./components";
import { designFields } from "./designFields";
import { ENERGY_FIELDS, VTOL_ENERGY_FIELDS } from "./energyFields";
import { evidenceFields } from "./evidenceFields";
import { optionLabel, readChoice, readNumber, type FieldSpec } from "./fields";
import { landingField, landingOf, LAUNCH } from "./launchFields";
import { LAYOUT, LIFT, LIFT_LAYOUT } from "./layoutFields";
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
import { petrolFields } from "./engine";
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
    hasLiftRotors(draft) && LIFT_LAYOUT,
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
  ...activeSizingGroups(draft)
    .flatMap(({ fields }) => fields)
    .filter((field) => field.kind === "number"),
  ...petrolFields(draft).filter(({ step }) => step === "equipment"),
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

/** Whether an entry breaks a limit, rather than being absent or unconfirmed. */
const isInvalid = (draft: Draft, field: FieldSpec): boolean =>
  field.kind === "number"
    ? readNumber(draft, field).status === "invalid"
    : field.kind === "sections" && sectionsInvalid(draft);

export interface Attention {
  /** Entries to make or confirm. */
  waiting: number;
  /** Entries past a limit, and contradictions between entries. */
  problems: number;
}

/** Entries one step still waits for, leaving out those past a limit. */
export const waitingFields = (draft: Draft, step: string): FieldSpec[] =>
  fieldsOf(draft).filter(
    (field) =>
      field.step === step && problemWith(draft, field) && !isInvalid(draft, field)
  );

/** Steps with something to settle, and how much. */
export function openSteps(draft: Draft): Map<string, Attention> {
  const steps = new Map<string, Attention>();
  const count = (step: string, kind: keyof Attention) => {
    const at = steps.get(step) ?? { waiting: 0, problems: 0 };
    at[kind] += 1;
    steps.set(step, at);
  };
  const fields = new Map(fieldsOf(draft).map((field) => [field.id, field]));
  for (const field of fields.values()) {
    if (problemWith(draft, field))
      count(field.step, isInvalid(draft, field) ? "problems" : "waiting");
  }
  for (const { step } of missionConflicts(draft)) count(step, "problems");
  return steps;
}
