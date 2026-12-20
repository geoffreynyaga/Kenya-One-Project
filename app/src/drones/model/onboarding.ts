import {
  isLocked,
  optionLabel,
  readChoice,
  readNumber,
  readText,
  type ChoiceField,
  type NumberField,
} from "./fields";
import { LAUNCH } from "./launchFields";
import { SPAN_LIMIT } from "./limitFields";
import { BRIEF_ID, PROFILE, ROLE } from "./missionFields";
import { envelopeMm, MOUNT, PAYLOAD_MASS, payloadPlan } from "./payloadFields";
import { OUTBOUND_KM, PACK, RETURN_KM } from "./rangeFields";
import { AIRFRAMES } from "./referenceAirframes";
import type { Draft } from "./study";
import { REQUIRED_TIME, TIME_MEASURE, timeUnit } from "./timeFields";

export interface BriefSuggestion {
  id: string;
  label: string;
  value: string;
  display: string;
}

/**
 * Local shortcuts for explicit phrases only. Every suggestion has a visible
 * confirmation step. Repeated quantities and previously edited fields stay out.
 */
export function briefSuggestions(draft: Draft): BriefSuggestion[] {
  const text = draft.choices[BRIEF_ID] ?? "";
  const suggestions: BriefSuggestion[] = [];
  const available = (id: string) =>
    draft.choices[id] === undefined && !isLocked(draft, id);
  const offer = (field: ChoiceField, value: string) => {
    if (available(field.id))
      suggestions.push({
        id: field.id,
        label: field.label,
        value,
        display: optionLabel(field, value),
      });
  };
  const amount = (field: NumberField, value: string, unit = field.unit) => {
    if (available(field.id) && readText(value, field.schema).status === "ok")
      suggestions.push({
        id: field.id,
        label: field.label,
        value,
        display: value + " " + unit,
      });
  };
  const single = (pattern: RegExp) => {
    const found = Array.from(text.matchAll(pattern));
    return found.length === 1 ? found[0] : null;
  };

  const role = single(/\b(delivery|deliver|inspection|survey)\b/gi);
  if (role) offer(ROLE, role[1].toLowerCase().replace(/^deliver$/, "delivery"));
  const load = single(
    /\b(?:carry|deliver|payload[: ]*)\s*(\d+(?:\.\d+)?)\s*kg\b/gi
  );
  if (load) amount(PAYLOAD_MASS, load[1]);

  const route = single(
    /\b(out and back|each way|come back|one[ -]way|stay near launch)\b/gi
  );
  let profile = readChoice(draft, PROFILE);
  if (route && available(PROFILE.id)) {
    const phrase = route[1].toLowerCase();
    profile = "return";
    if (phrase === "stay near launch") profile = "overhead";
    if (phrase.startsWith("one")) profile = "one-way";
    offer(PROFILE, profile);
  }
  const leg = single(
    /(?<![\w.,+\-/])(\d+(?:\.\d+)?)\s*km\s+(each way|outbound|one[ -]way|away)\b/gi
  );
  if (leg && profile && profile !== "overhead") {
    amount(OUTBOUND_KM, leg[1]);
    if (profile !== "one-way" && leg[2].toLowerCase() === "each way")
      amount(RETURN_KM, leg[1]);
  }
  if (
    profile &&
    ["return", "station-return"].includes(profile) &&
    /\bsame (battery|pack)\b/i.test(text)
  )
    offer(PACK, "same");

  const duration = single(
    /\b(?:fly for|endurance[: ]*)\s*(\d+(?:\.\d+)?)\s*(hours?|h|minutes?|min)\b(?!\s*(?:and\s*)?\d)/gi
  );
  if (
    duration &&
    available(REQUIRED_TIME.id) &&
    (available(TIME_MEASURE.id) ||
      readChoice(draft, TIME_MEASURE) === "endurance")
  ) {
    const unit = timeUnit(draft);
    const minutes = Number(duration[1]) * (/^h/i.test(duration[2]) ? 60 : 1);
    const value = String(minutes / (unit === "h" ? 60 : 1));
    if (readText(value, REQUIRED_TIME.schema).status === "ok") {
      offer(TIME_MEASURE, "endurance");
      amount(REQUIRED_TIME, value, unit);
    }
  }
  const launch = single(/\b(hand launch|catapult|wheeled takeoff|vtol)\b/gi);
  if (launch)
    offer(
      LAUNCH,
      launch[1]
        .toLowerCase()
        .replace(" launch", "")
        .replace("wheeled takeoff", "wheels")
    );
  return suggestions;
}

/** Compare the published starting dimensions only. Passing these necessary
 * bounds does not establish clearance in the actual tapered body. */
export function referenceOptions(draft: Draft) {
  const limit = readNumber(draft, SPAN_LIMIT);
  const load =
    readChoice(draft, MOUNT) === "internal" && payloadPlan(draft).carriesLoad
      ? envelopeMm(draft)
      : null;
  const options = AIRFRAMES.map((frame) => {
    const reasons: string[] = [];
    if (limit.status === "ok" && frame.span > limit.value)
      reasons.push("The reference exceeds the span limit.");
    if (load && (frame.width * 1000 < load[1] || frame.height * 1000 < load[2]))
      reasons.push("The reference body is too narrow or shallow for the load.");
    return { frame, reasons };
  });
  return {
    options,
    first: options
      .filter((option) => !option.reasons.length)
      .sort((a, b) => a.frame.span - b.frame.span)[0]?.frame,
    limited: limit.status === "ok",
    internal: load !== null,
  };
}
