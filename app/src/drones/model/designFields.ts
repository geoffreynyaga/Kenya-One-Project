import { z } from "zod";

import {
  readChoice,
  readNumber,
  type ChoiceField,
  type FieldSpec,
  type NumberField,
} from "./fields";
import {
  bodyWettedArea,
  bodyWidthAt,
  meanChord,
  sideArea,
  stationsOf,
  trueArea,
  wettedFactor,
  type BodyLine,
  type Station,
} from "./geometry";
import { BODY_SECTIONS, readSections } from "./bodySections";
import { LAYOUT } from "./layoutFields";
import type { Draft } from "./study";

const number = (
  id: string,
  label: string,
  unit: string,
  schema: z.ZodType<number, number>,
  hint: string,
  advice: Pick<NumberField, "typical" | "cite"> = {}
): NumberField => ({
  id,
  kind: "number",
  label,
  unit,
  step: "design",
  schema,
  hint,
  ...advice,
});

const size = z.number().positive("Enter a size above zero.");
const angle = z
  .number()
  .gt(-90, "Keep the angle between -90 and 90.")
  .lt(90, "Keep the angle between -90 and 90.");

export const SPAN = number(
  "span",
  "Span",
  "m",
  size,
  "Tip to tip, measured flat as seen from above."
);
export const ROOT_CHORD = number(
  "rootChord",
  "Root chord",
  "m",
  size,
  "Wing depth from leading to trailing edge on the centreline, including any part hidden by the body."
);
export const TIP_CHORD = number(
  "tipChord",
  "Tip chord",
  "m",
  size,
  "Wing depth at the tip.",
  {
    typical:
      "0.4 to 0.5 of the root chord with little sweep, 0.2 to 0.3 when swept",
    cite: "Raymer, Aircraft Design, 6th ed., section 4.3, taper ratio",
  }
);
export const SWEEP = number(
  "sweep",
  "Leading-edge sweep",
  "°",
  angle,
  "Angle of the leading edge behind a line straight out from the side. Negative sweeps forward. With a break, this is the inner panel."
);
export const DIHEDRAL = number(
  "dihedral",
  "Dihedral",
  "°",
  angle,
  "Upward tilt of each half from level. Negative droops the tips.",
  {
    typical:
      "Unswept: 5 to 7 for a low wing, 0 to 2 for a high one. Swept: 3 to 7 low, -5 to -2 high",
    cite: "Raymer, Aircraft Design, 6th ed., Table 4.2",
  }
);
export const THICKNESS = number(
  "thickness",
  "Section thickness",
  "%",
  z
    .number()
    .positive("Enter a thickness above zero.")
    .lt(100, "Thickness is a share of the chord, so it stays under 100."),
  "Greatest thickness of the airfoil as a share of its chord. One value serves every wing and tail surface."
);

export const OUTLINE: ChoiceField = {
  id: "outline",
  kind: "choice",
  label: "Wing outline",
  step: "design",
  hint: "A break lets the inner and outer parts of each half taper and sweep differently.",
  options: [
    { value: "straight", label: "One panel a side", note: "Root to tip" },
    { value: "cranked", label: "Two panels a side", note: "With a break" },
  ],
};
export const BREAK_SHARE = number(
  "breakShare",
  "Break position",
  "%",
  z
    .number()
    .positive("Enter a share above zero.")
    .lt(100, "The break must lie inside the tip."),
  "Where the inner panel ends, as a share of the half-span. On a blended wing body this is the edge of the centre body."
);
export const BREAK_CHORD = number(
  "breakChord",
  "Break chord",
  "m",
  size,
  "Wing depth at the break."
);
export const OUTER_SWEEP = number(
  "outerSweep",
  "Outer sweep",
  "°",
  angle,
  "Leading-edge sweep from the break to the tip."
);

const bodyNumber = (...entry: Parameters<typeof number>): NumberField => ({
  ...number(...entry),
  step: "fuselage",
});

export const BODY = {
  length: bodyNumber(
    "bodyLength",
    "Body length",
    "m",
    size,
    "Nose to tail of the body, without tail surfaces.",
    {
      typical: "6 to 8 body diameters for the least drag around a fixed volume",
      cite: "Raymer, Aircraft Design, 6th ed., section 6.5, fineness ratio",
    }
  ),
  width: bodyNumber("bodyWidth", "Body width", "m", size, "At the widest point."),
  height: bodyNumber("bodyHeight", "Body height", "m", size, "At the tallest point."),
  nose: bodyNumber(
    "bodyNose",
    "Nose ahead of wing",
    "m",
    z.number(),
    "Distance from the nose back to the wing root leading edge."
  ),
};

export const BODY_SHAPE: ChoiceField = {
  id: "bodyShape",
  kind: "choice",
  label: "Body shape",
  step: "fuselage",
  hint: "Cross-sections give the body a nose, flat sides and a tail, which packs square equipment better than an ellipse.",
  fallback: "ellipse",
  options: [
    {
      value: "sections",
      label: "Cross-sections",
      note: "Rounded boxes from nose to tail",
    },
    { value: "ellipse", label: "One ellipse", note: "Nose to tail" },
  ],
};

interface SurfaceFields {
  id: string;
  label: string;
  vertical: boolean;
  span: NumberField;
  root: NumberField;
  tip: NumberField;
  sweep: NumberField;
  position: NumberField;
  /** +1 when `position` is measured aft of the wing, -1 when ahead of it. */
  side: 1 | -1;
}

const surface = (
  id: string,
  label: string,
  side: 1 | -1,
  vertical = false
): SurfaceFields => {
  const where = side === 1 ? "behind" : "ahead of";
  const spanLabel = vertical ? "height" : "span";
  return {
    id,
    label,
    vertical,
    side,
    span: number(
      `${id}Span`,
      `${label} ${spanLabel}`,
      "m",
      size,
      vertical ? "From the top of the body to the tip." : "Tip to tip."
    ),
    root: number(`${id}Root`, `${label} root chord`, "m", size, "At the base."),
    tip: number(`${id}Tip`, `${label} tip chord`, "m", size, "At the tip."),
    sweep: number(
      `${id}Sweep`,
      `${label} sweep`,
      "°",
      angle,
      "Leading-edge sweep, positive backwards."
    ),
    position: number(
      `${id}Position`,
      `${label} position`,
      "m",
      z.number(),
      `How far its root leading edge is ${where} the wing root leading edge.`
    ),
  };
};

export const FOREPLANE = surface("foreplane", "Foreplane", -1);
export const TAILPLANE = surface("tailplane", "Tailplane", 1);
export const FIN = surface("fin", "Fin", 1, true);

const EXTRA_SURFACES: Record<string, SurfaceFields[]> = {
  canard: [FOREPLANE, FIN],
  conventional: [TAILPLANE, FIN],
};

const extraSurfaces = (draft: Draft): SurfaceFields[] =>
  EXTRA_SURFACES[readChoice(draft, LAYOUT) ?? ""] ?? [];

const hasBody = (draft: Draft) => extraSurfaces(draft).length > 0;

export const hasSections = (draft: Draft): boolean =>
  hasBody(draft) && readChoice(draft, BODY_SHAPE) === "sections";

/** A blended wing body always has a break, at the edge of its centre body. */
export const asksOutline = (draft: Draft): boolean =>
  readChoice(draft, LAYOUT) !== "bwb";

export const hasBreak = (draft: Draft): boolean =>
  !asksOutline(draft) || readChoice(draft, OUTLINE) === "cranked";

export interface FieldGroup {
  title: string;
  fields: FieldSpec[];
}

/** The dimensions the chosen layout needs, grouped by part. */
export function designGroups(draft: Draft): FieldGroup[] {
  const groups: FieldGroup[] = [
    {
      title: "Wing",
      fields: [
        ...(asksOutline(draft) ? [OUTLINE] : []),
        SPAN,
        ROOT_CHORD,
        ...(hasBreak(draft) ? [BREAK_SHARE, BREAK_CHORD] : []),
        TIP_CHORD,
        SWEEP,
        ...(hasBreak(draft) ? [OUTER_SWEEP] : []),
        DIHEDRAL,
        THICKNESS,
      ],
    },
  ];
  if (hasBody(draft))
    groups.push({
      title: "Body",
      fields: [
        BODY_SHAPE,
        ...Object.values(BODY),
        ...(hasSections(draft) ? [BODY_SECTIONS] : []),
      ],
    });
  extraSurfaces(draft).forEach(({ label, span, root, tip, sweep, position }) =>
    groups.push({ title: label, fields: [span, root, tip, sweep, position] })
  );
  return groups;
}

export const designFields = (draft: Draft): FieldSpec[] =>
  designGroups(draft).flatMap(({ fields }) => fields);

export interface Surface {
  id: string;
  label: string;
  vertical: boolean;
  /** Root to tip along one side, or up the fin. */
  stations: Station[];
  dihedralDeg: number;
}

export type Body = BodyLine;

export interface Geometry {
  /** Null until the outline of the wing is fully entered. */
  wing: Surface | null;
  /** Null when not entered yet, or when the layout has no separate body. */
  body: Body | null;
  surfaces: Surface[];
  spanM: number | null;
  /** The main wing alone. */
  areaM2: number | null;
  /** The main wing and any foreplane. Null until a foreplane is entered. */
  liftingM2: number | null;
  /** Span squared over the lifting area, Raymer section 4.3. */
  aspectRatio: number | null;
  mac: { chord: number; x: number } | null;
  /** Section thickness as a share of the chord. */
  thickness: number | null;
  /** Every part that touches the air. Null until all of them are entered. */
  wettedM2: number | null;
}

/** Area of both sides, leaving out the strip that the body covers. */
function exposedArea(part: Surface, body: Body | null): number {
  if (part.vertical) return sideArea(part.stations);
  const [root] = part.stations;
  const covered = body ? bodyWidthAt(body, root.x + root.chord / 2) / 2 : 0;
  return 2 * trueArea(sideArea(part.stations, covered), part.dihedralDeg);
}

/** Everything that follows from the dimensions entered so far. */
export function geometryOf(draft: Draft): Geometry {
  const read = (field: NumberField) => {
    const reading = readNumber(draft, field);
    return reading.status === "ok" ? reading.value : null;
  };
  /** The values in order, or null when any one cannot be used. */
  const all = (...fields: NumberField[]): number[] | null => {
    const values = fields.map(read);
    return values.every((value) => value !== null) ? values : null;
  };

  const dihedral = read(DIHEDRAL);
  const outlineKnown = !asksOutline(draft) || readChoice(draft, OUTLINE);
  const basic = all(SPAN, ROOT_CHORD, TIP_CHORD, SWEEP);
  const inner = hasBreak(draft)
    ? all(BREAK_SHARE, BREAK_CHORD, OUTER_SWEEP)
    : [];
  let wing: Surface | null = null;
  if (outlineKnown && basic && inner) {
    const [span, root, tip, sweep] = basic;
    const [share, chord, outerSweep] = inner;
    const tipY = span / 2;
    wing = {
      id: "wing",
      label: "Wing",
      vertical: false,
      dihedralDeg: dihedral ?? 0,
      stations: stationsOf(
        { x: 0, chord: root },
        inner.length
          ? [
              { y: (tipY * share) / 100, chord, sweepDeg: sweep },
              { y: tipY, chord: tip, sweepDeg: outerSweep },
            ]
          : [{ y: tipY, chord: tip, sweepDeg: sweep }]
      ),
    };
  }

  const sizes = hasBody(draft)
    ? all(BODY.length, BODY.width, BODY.height, BODY.nose)
    : null;
  const sections = hasSections(draft) ? readSections(draft) : undefined;
  const body: Body | null =
    sizes && sections !== null
      ? {
          length: sizes[0],
          width: sizes[1],
          height: sizes[2],
          noseX: -sizes[3],
          ...(sections && { sections }),
        }
      : null;

  const wanted = extraSurfaces(draft);
  const surfaces = wanted.flatMap((part) => {
    const values = all(part.span, part.root, part.tip, part.sweep, part.position);
    if (!values) return [];
    const [span, root, tip, sweep, position] = values;
    return [
      {
        id: part.id,
        label: part.label,
        vertical: part.vertical,
        dihedralDeg: 0,
        stations: stationsOf({ x: position * part.side, chord: root }, [
          { y: part.vertical ? span : span / 2, chord: tip, sweepDeg: sweep },
        ]),
      },
    ];
  });

  const areaM2 = wing && 2 * sideArea(wing.stations);
  const foreplane = surfaces.find(({ id }) => id === FOREPLANE.id);
  let liftingM2 = areaM2;
  if (areaM2 && wanted.includes(FOREPLANE))
    liftingM2 = foreplane ? areaM2 + 2 * sideArea(foreplane.stations) : null;
  const percent = read(THICKNESS);
  const thickness = percent === null ? null : percent / 100;
  let wettedM2: number | null = null;
  if (
    readChoice(draft, LAYOUT) &&
    wing &&
    dihedral !== null &&
    thickness !== null &&
    surfaces.length === wanted.length &&
    (body || !hasBody(draft))
  )
    wettedM2 =
      wettedFactor(thickness) *
        [wing, ...surfaces].reduce(
          (sum, part) => sum + exposedArea(part, body),
          0
        ) +
      (body ? bodyWettedArea(body) : 0);

  const spanM = read(SPAN);
  return {
    wing,
    body,
    surfaces,
    spanM,
    areaM2,
    liftingM2,
    aspectRatio: liftingM2 && spanM ? spanM ** 2 / liftingM2 : null,
    mac: wing && meanChord(wing.stations),
    thickness,
    wettedM2,
  };
}
