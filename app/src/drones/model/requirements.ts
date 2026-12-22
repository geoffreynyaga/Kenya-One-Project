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
import { configurationConflicts, type Conflict } from "./components";
import {
  optionLabel,
  readChoice,
  readNumber,
  type FieldSpec,
} from "./fields";
import { LANDING, LAUNCH } from "./launchFields";
import { LAYOUT, LIFT } from "./layoutFields";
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
    LANDING,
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

export interface Requirement {
  field: FieldSpec;
  /** The entry as text with its unit, or null when it cannot be relied on. */
  value: string | null;
  /** What to do about it when `value` is null. */
  problem: string | null;
}

const unitOf = (draft: Draft, step: string, unit: string) => {
  if (step === ALTITUDE_UNIT.step) return altitudeUnit(draft);
  return step === REQUIRED_TIME.step ? timeUnit(draft) : unit;
};

export function requirementsOf(draft: Draft): Requirement[] {
  return requiredFields(draft).map((field) => {
    if (field.kind === "choice") {
      const choice = readChoice(draft, field);
      return {
        field,
        value: choice && optionLabel(field, choice),
        problem: choice ? null : "Choose one.",
      };
    }
    const reading = readNumber(draft, field);
    return reading.status === "ok"
      ? {
          field,
          value: `${reading.value} ${unitOf(draft, field.step, field.unit)}`,
          problem: null,
        }
      : { field, value: null, problem: reading.message };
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

/** Steps with something still to enter or a contradiction to settle. */
export function openSteps(draft: Draft): Set<string> {
  return new Set([
    ...requirementsOf(draft)
      .filter(({ problem }) => problem)
      .map(({ field }) => field.step),
    ...missionConflicts(draft).map(({ step }) => step),
  ]);
}
