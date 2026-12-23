import { BODY_SECTIONS, formatSections } from "./bodySections";
import { BODY, type Body } from "./designFields";
import { isLocked, toText, writeChoices } from "./fields";
import { bodyCutAt, type BodySection } from "./geometry";
import type { Draft } from "./study";

/** One cross-section in metres, as a person draws it. */
export interface SectionSize {
  along: number;
  width: number;
  height: number;
  radius: number;
  centre: number;
}

export type ShapedBody = Body & { sections: BodySection[] };

/** Smallest section between the ends, and closest two may stand. */
const SMALLEST = 0.001;

export const sizeOf = (
  { length, width, height }: Body,
  { at, width: w, height: h, corner, rise }: BodySection
): SectionSize => ({
  along: at * length,
  width: w * width,
  height: h * height,
  radius: (corner * Math.min(w * width, h * height)) / 2,
  centre: rise * height,
});

/** Lowest and highest points of the body, in metres. */
export function heightsOf(body: ShapedBody): [number, number] {
  const sizes = body.sections.map((section) => sizeOf(body, section));
  return [
    Math.min(...sizes.map(({ centre, height }) => centre - height / 2)),
    Math.max(...sizes.map(({ centre, height }) => centre + height / 2)),
  ];
}

const clamp = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), high);

/**
 * Stores sections given in metres. The body takes the width and height of its
 * largest ones, so drawing a section wider widens the body. Returns the draft
 * as it was when that would change a locked size.
 */
function store(
  draft: Draft,
  { length, width, height }: Body,
  sizes: SectionSize[]
): Draft {
  const round = (metres: number) => Number(toText(metres));
  const wide = round(Math.max(...sizes.map((size) => size.width)));
  const tall = round(Math.max(...sizes.map((size) => size.height)));
  const changes: Record<string, string> = {};
  for (const [field, before, after] of [
    [BODY.width, width, wide],
    [BODY.height, height, tall],
  ] as const) {
    if (after === round(before)) continue;
    if (after <= 0 || isLocked(draft, field.id)) return draft;
    changes[field.id] = toText(after);
  }
  const share = (value: number, whole: number) =>
    Math.abs(value - whole) < 1e-4 ? 1 : Math.min(1, value / whole);
  const sections = sizes.map((size): BodySection => {
    const half = Math.min(size.width, size.height) / 2;
    return {
      at: share(size.along, length),
      width: share(size.width, wide),
      height: share(size.height, tall),
      corner: half > 0 ? Math.min(1, size.radius / half) : 1,
      rise: size.centre / tall,
    };
  });
  return writeChoices(draft, {
    ...changes,
    [BODY_SECTIONS.id]: formatSections(sections),
  });
}

const sizesOf = (body: ShapedBody) =>
  body.sections.map((section) => sizeOf(body, section));

/** Changes one section, keeping it between its neighbours. */
export function editSection(
  draft: Draft,
  body: ShapedBody,
  index: number,
  change: Partial<SectionSize>
): Draft {
  const sizes = sizesOf(body);
  const before = sizes[index];
  const last = sizes.length - 1;
  const end = index === 0 || index === last;
  const next = { ...before, ...change };
  const least = end ? 0 : SMALLEST;
  next.width = Math.max(least, next.width);
  next.height = Math.max(least, next.height);
  next.along = end
    ? before.along
    : clamp(
        next.along,
        sizes[index - 1].along + SMALLEST,
        sizes[index + 1].along - SMALLEST
      );
  const half = Math.min(next.width, next.height) / 2;
  const round = body.sections[index].corner === 1 && !("radius" in change);
  next.radius = round ? half : clamp(next.radius, 0, half);
  sizes[index] = next;
  return store(draft, body, sizes);
}

/** Adds a section halfway to the next one, without changing the outside. */
export function addSection(
  draft: Draft,
  body: ShapedBody,
  index: number
): Draft {
  const sizes = sizesOf(body);
  const along = (sizes[index].along + sizes[index + 1].along) / 2;
  const { width, height, radius, centre } = bodyCutAt(body, along);
  sizes.splice(index + 1, 0, { along, width, height, radius: radius!, centre });
  return store(draft, body, sizes);
}

/** Takes out a section. The two at the ends always stay. */
export function removeSection(
  draft: Draft,
  body: ShapedBody,
  index: number
): Draft {
  if (index === 0 || index === body.sections.length - 1) return draft;
  return store(
    draft,
    body,
    sizesOf(body).filter((_, at) => at !== index)
  );
}

export const isShaped = (body: Body | null): body is ShapedBody =>
  Boolean(body?.sections);
