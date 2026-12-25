import { SECTIONS_FORMAT } from "./bodySections";
import { counts, changeDriveCount, changeEngineMount } from "./powerSystem";
import { ENGINE_MOUNT, isPetrol, ruledOut } from "./engine";
import { HARDWARE } from "./hardware";
import {
  hasLiftRotors,
  LIFT_ID,
  LIFT_SYSTEMS,
  tiltsFront,
} from "./liftSystem";
import { geometryOf } from "./designFields";
import {
  enteredAxes,
  coordinate,
  equipment,
  fittedKey,
  keyFor,
  OPTIONAL_PARTS,
  optionalParts,
} from "./equipment";
import { z } from "zod";

import { optionLabel, writeChoices, type FieldSpec } from "./fields";
import { judge, OBJECTIVES, weightOf } from "./objectives";
import {
  fieldsOf,
  missionConflicts,
  problemWith,
  unitOf,
} from "./requirements";
import { digestOf } from "./revisions";
import { PROPULSION_TYPE } from "./sizingFields";
import type { Draft } from "./study";

const FORMAT = "ostrich-drone-proposal";

const packetSchema = z.strictObject({
  format: z.literal(FORMAT),
  version: z.literal(1),
  /** Which choices the author was looking at. */
  base: z.string(),
  reason: z.string().trim().min(1),
  changes: z.record(
    z.string(),
    z.strictObject({
      value: z.union([z.string(), z.number()]),
      unit: z.string().default(""),
    })
  ),
});

/** Names the choices alone, so keeping a revision does not outdate a brief. */
const baseOf = (draft: Draft) => digestOf({ ...draft, parent: null });

const fieldUnit = (draft: Draft, field: FieldSpec): string =>
  field.kind === "number" ? unitOf(draft, field.step, field.unit) : "";

function proposalFields(draft: Draft): FieldSpec[] {
  const positions = equipment(draft, geometryOf(draft), null).flatMap((part) =>
    enteredAxes(part)
      .filter((axis) => keyFor(part.id, axis).startsWith(`equipment.${part.id}.`))
      .map(
        (axis): FieldSpec => ({
          id: keyFor(part.id, axis),
          kind: "number",
          label: part.name + " " + axis.toUpperCase(),
          unit: "mm",
          step: "equipment",
          schema: coordinate,
          hint: "Component centre from the wing root leading edge. X aft, Y right and Z up.",
        })
      )
  );
  return [
    ...fieldsOf(draft),
    { ...PROPULSION_TYPE, step: "equipment" },
    ...(tiltsFront(draft) || isPetrol(draft)
      ? []
      : [
          {
            id: "motorCount",
            kind: "choice" as const,
            step: "equipment" as const,
            label: "Motor count",
            hint: "Number of forward drives. Changing count can reset affected mounting positions.",
            options: counts.map((value) => ({
              value,
              label: value,
              note: "Forward drives",
            })),
          },
        ]),
    {
      id: "hardwareId",
      kind: "choice",
      step: "equipment",
      label: "Power system",
      hint: "One controller and propeller per motor, with one shared pack.",
      options: HARDWARE.map((kit) => ({
        value: kit.id,
        label: kit.name,
        note: kit.battery.name,
      })),
    },
    ...(hasLiftRotors(draft)
      ? [
          {
            id: LIFT_ID,
            kind: "choice" as const,
            step: "equipment" as const,
            label: "Lift motors",
            hint: "Motor, propeller and controller at each position that only lifts: four with separate lift rotors, the rear two when the front pair tilts. They share the one battery on board.",
            options: LIFT_SYSTEMS.map(({ id, name, test }) => ({
              value: id,
              label: name,
              note: `${test.thrustKg} kg static thrust each`,
            })),
          },
        ]
      : []),
    ...optionalParts.map(
      (id): FieldSpec => ({
        id: fittedKey(id),
        kind: "choice",
        step: "equipment",
        label: OPTIONAL_PARTS[id],
        hint: "Whether this part is fitted. Its mass comes out of the existing mass total.",
        options: [
          { value: "yes", label: "Fitted", note: "Needs a position" },
          { value: "no", label: "Not fitted", note: "Left out" },
        ],
      })
    ),
    ...positions,
  ];
}

/** What an outside author needs to write a proposal, and nothing personal. */
export async function briefOf(draft: Draft) {
  const base = await baseOf(draft);
  const { values, refusal } = judge(draft);
  return {
    format: "ostrich-drone-brief",
    version: 1,
    instructions:
      "Reply with one JSON object shaped like `reply`. List only the entries to change, by ID, each in the unit shown. Locked entries cannot change. One unusable entry refuses the whole proposal.",
    reply: {
      format: FORMAT,
      version: 1,
      base,
      reason: "Why these changes help",
      changes: { "<entry ID>": { value: "<new value>", unit: "<its unit>" } },
    },
    entries: proposalFields(draft).map((field) => ({
      id: field.id,
      label: field.label,
      meaning: field.hint,
      value: draft.choices[field.id] ?? null,
      confirmed: problemWith(draft, field) === null,
      locked: draft.locked.includes(field.id),
      ...(field.kind === "choice" && { options: field.options }),
      ...(field.kind === "sections" && { accepts: SECTIONS_FORMAT }),
      ...(field.kind === "number" && {
        unit: fieldUnit(draft, field),
        accepts: z.toJSONSchema(field.schema),
        typical: field.typical,
        source: field.cite,
      }),
    })),
    outcome: OBJECTIVES.map((objective, index) => ({
      quantity: objective.quantity,
      unit: objective.unit,
      value: values?.[index] ?? null,
      better: objective.better > 0 ? "higher" : "lower",
      priority: weightOf(draft, objective),
    })),
    notRankedBecause: refusal,
  };
}

export interface Change {
  id: string;
  label: string;
  before: string;
  after: string;
}

export type Review =
  | { status: "refused"; problems: string[] }
  | {
      status: "ok";
      reason: string;
      changes: Change[];
      /** Contradictions the changes would bring in. */
      conflicts: string[];
      /** The draft with every change entered. */
      next: Draft;
    };

const refused = (...problems: string[]): Review => ({
  status: "refused",
  problems,
});

const shown = (draft: Draft, field: FieldSpec): string => {
  const value = draft.choices[field.id];
  if (!value) return "Blank";
  return field.kind === "choice"
    ? optionLabel(field, value)
    : `${value} ${fieldUnit(draft, field)}`.trim();
};

/**
 * Checks a proposal against the current choices with the same rules as typed
 * entries. It is taken whole or not at all.
 */
export async function reviewProposal(
  draft: Draft,
  text: string
): Promise<Review> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return refused("This is not a proposal. It should be one JSON object.");
  }
  const packet = packetSchema.safeParse(raw);
  if (!packet.success)
    return refused(
      ...packet.error.issues.map(({ path, message }) =>
        path.length ? `${path.join(" › ")}: ${message}` : message
      )
    );
  const { base, reason, changes } = packet.data;
  if (base !== (await baseOf(draft)))
    return refused(
      "The study has changed since this was written. Send a new brief."
    );

  const count = String(changes.motorCount?.value ?? "");
  const counted = counts.some((n) => n === count)
    ? changeDriveCount(draft, count)
    : draft;
  const mount = changes[ENGINE_MOUNT.id]?.value;
  const baseDraft =
    mount === undefined ? counted : changeEngineMount(counted, String(mount));
  const next = writeChoices(
    baseDraft,
    Object.fromEntries(
      Object.entries(changes).map(([id, { value }]) => [id, String(value)])
    )
  );
  // A changed layout brings its own entries, so both sets count as known.
  const fields = new Map(
    [...proposalFields(draft), ...proposalFields(next)].map((field) => [
      field.id,
      field,
    ])
  );
  const problems: string[] = [];
  const rows: Change[] = [];
  Object.entries(changes).forEach(([id, { unit }]) => {
    const field = fields.get(id);
    if (!field) {
      problems.push(`${id}: This study has no such entry.`);
      return;
    }
    const expected = fieldUnit(draft, field);
    const problem =
      problemWith(next, field) ?? ruledOut(next, id, next.choices[id]);
    if (draft.locked.includes(id)) problems.push(`${field.label}: Locked.`);
    else if (unit !== expected)
      problems.push(
        `${field.label}: ${expected ? `Give this in ${expected}` : "This has no unit"}, not "${unit}".`
      );
    else if (problem) problems.push(`${field.label}: ${problem}`);
    else if (draft.choices[id] !== next.choices[id])
      rows.push({
        id,
        label: field.label,
        before: shown(draft, field),
        after: shown(next, field),
      });
  });
  if (problems.length) return refused(...problems);
  if (rows.length === 0) return refused("This changes nothing.");

  const already = missionConflicts(draft).map(({ message }) => message);
  return {
    status: "ok",
    reason,
    changes: rows,
    conflicts: missionConflicts(next)
      .map(({ message }) => message)
      .filter((message) => !already.includes(message)),
    next,
  };
}
