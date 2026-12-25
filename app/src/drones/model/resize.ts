import { BODY_SECTIONS } from "./bodySections";
import {
  BODY_SHAPE,
  BREAK_CHORD,
  designGroups,
  geometryOf,
  hasBreak,
  ROOT_CHORD,
  SPAN,
  TIP_CHORD,
} from "./designFields";
import { axisKeys } from "./equipment";
import { clearChoice, isLocked, readNumber, toText } from "./fields";
import { cgKeys } from "./packaging";
import { referenceDimensions, referenceFuselage } from "./referenceAirframes";
import type { Starts } from "./starts";
import type { Draft } from "./study";

const POSITION = new RegExp(`^equipment\\..+\\.[${axisKeys.join("")}]$`);

const positionsIn = (draft: Draft) =>
  Object.keys(draft.choices).filter((id) => POSITION.test(id));

/**
 * The study without the real aircraft it started from. Its published sizes and
 * the part positions that went with them become estimates from the mission.
 * Entries a person changed or locked stay.
 */
export function sizeFromMission(draft: Draft): Draft {
  const copied = [...(referenceDimensions(draft) ?? [])]
    .filter(([{ id }, { value }]) => draft.choices[id] === toText(value, 8))
    .map(([{ id }]) => id);
  const body = referenceFuselage(draft)
    ? [BODY_SHAPE.id, BODY_SECTIONS.id]
    : [];
  const next = [...copied, ...body, ...positionsIn(draft)]
    .filter((id) => !isLocked(draft, id))
    .reduce(clearChoice, draft);
  return {
    ...next,
    choices: { ...next.choices, referenceAirframe: "mission" },
  };
}

const wingLengths = (draft: Draft) => [
  SPAN,
  ROOT_CHORD,
  ...(hasBreak(draft) ? [BREAK_CHORD] : []),
  TIP_CHORD,
];

export const canResize = (draft: Draft, { preview }: Starts): boolean =>
  geometryOf(preview).spanM !== null &&
  !wingLengths(preview).some(({ id }) => isLocked(draft, id));

/**
 * The wing at a new span and its present shape. The body, the tail and the part
 * positions go back to estimates, which follow the size of the wing. Locked
 * entries stay.
 */
export function resizeWing(
  draft: Draft,
  { preview }: Starts,
  spanM: number
): Draft {
  const { spanM: before } = geometryOf(preview);
  if (before === null) return draft;
  const factor = spanM / before;
  const scaled = (id: string, decimals?: number) =>
    toText(Number(preview.choices[id]) * factor, decimals);

  const follows = designGroups(preview)
    .filter(({ title }) => title !== "Wing")
    .flatMap(({ fields }) => fields)
    // The shape is in shares of the size, so it holds at any size.
    .filter(({ id }) => id !== BODY_SHAPE.id && id !== BODY_SECTIONS.id)
    .map(({ id }) => id);
  let next = [...follows, ...positionsIn(draft)]
    .filter((id) => !isLocked(draft, id))
    .reduce(clearChoice, draft);

  const lengths = wingLengths(preview);
  const unconfirmed = lengths
    .filter((field) => readNumber(draft, field).status !== "ok")
    .map(({ id }) => id);
  next = {
    ...next,
    choices: {
      ...next.choices,
      ...Object.fromEntries(lengths.map(({ id }) => [id, scaled(id)])),
      ...Object.fromEntries(
        cgKeys
          .filter((id) => draft.choices[id]?.trim() && !isLocked(draft, id))
          .map((id) => [id, scaled(id, 2)])
      ),
      [SPAN.id]: toText(spanM),
      referenceAirframe: "mission",
    },
  };
  return {
    ...next,
    provisional: [
      ...next.provisional.filter(
        (id) => id in next.choices && !lengths.some((field) => field.id === id)
      ),
      ...unconfirmed.filter((id) => id !== SPAN.id),
    ],
  };
}
