import { parseSections } from "../model/bodySections";
import { BODY } from "../model/designFields";
import { DESIGNS } from "../model/designs";
import { FUSELAGE_BASIS, FUSELAGES, type Fuselage } from "../model/fuselages";
import { referenceDimensions } from "../model/referenceAirframes";
import { sizeOf } from "../model/sectionEdits";
import { createStudy } from "../model/study";

export const FUSELAGES_PATH = "/agents/fuselages.json";

const mm = (metres: number) => Math.round(metres * 1000);

function published(fuselage: Fuselage) {
  const { id, widthM, heightM, basis, note, sections } = fuselage;
  const design = DESIGNS.find((d) => d.id === id)!;
  const { draft } = createStudy(design.name, design.choices);
  const lengthM = referenceDimensions(draft)?.get(BODY.length)?.value;
  return {
    id,
    name: design.name,
    source: design.source,
    basis: `${FUSELAGE_BASIS[basis]} ${note}`,
    lengthMm: lengthM === undefined ? null : mm(lengthM),
    widthMm: mm(widthM),
    heightMm: mm(heightM),
    bodySections: sections,
    crossSections: parseSections(sections).data!.map((section) => {
      const size = sizeOf(
        { noseX: 0, length: lengthM ?? 0, width: widthM, height: heightM },
        section
      );
      return {
        fromFrontPercent: Number((section.at * 100).toFixed(1)),
        fromFrontMm: lengthM === undefined ? null : mm(size.along),
        widthMm: mm(size.width),
        heightMm: mm(size.height),
        cornerRadiusMm: mm(size.radius),
        middleAboveWingRootMm: mm(size.centre),
      };
    }),
  };
}

/** The bodies of real aircraft in millimetres, for an agent to draw from. */
export const fuselageFile = (): string =>
  `${JSON.stringify(
    {
      about:
        "Bodies of real drones as cross-sections from front to back. Each is a rectangle with rounded corners. The outside runs smoothly from one to the next. A null length or distance is not published. Copy bodySections into a study file as it is, with bodyShape set to sections.",
      fuselages: FUSELAGES.map(published),
    },
    null,
    2
  )}\n`;
