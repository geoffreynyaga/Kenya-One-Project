import { cadAssembly } from "../model/cad";
import { cadStep } from "../model/cadStep";
import { formatSections, parseSections } from "../model/bodySections";
import { geometryOf, type Body } from "../model/designFields";
import { setupId, type Part } from "../model/equipment";
import {
  bodyCutAt,
  bodyTopAt,
  bodyVolume,
  bodyWettedArea,
  raisedTailX,
  type BodySection,
} from "../model/geometry";
import { normalOf, partFaces, SMOOTH, type Face } from "../model/mesh";
import {
  batteryTravel,
  bodyRail,
  bodyRails,
  clashes,
} from "../model/packaging";
import {
  addSection,
  editSection,
  isShaped,
  removeSection,
} from "../model/sectionEdits";
import { openStarts, startsOf } from "../model/starts";
import { FLYING_WING } from "./fixtures";
import { testStudy } from "./renderDrones";

const cut = (at: number, change: Partial<BodySection> = {}): BodySection => ({
  at,
  width: 1,
  height: 1,
  corner: 1,
  rise: 0,
  ...change,
});
const bodyWith = (sections: BodySection[]): Body => ({
  noseX: -0.5,
  length: 2,
  width: 0.3,
  height: 0.2,
  sections,
});
/** The same section all along. */
const tube = (corner: number) =>
  bodyWith([cut(0, { corner }), cut(1, { corner })]);

/** Volume enclosed by outward faces, by the divergence theorem. */
const volume = (faces: Face[]) =>
  faces.reduce((sum, face) => {
    const normal = normalOf(face);
    return (
      sum + normal.reduce((dot, n, axis) => dot + n * face[0][axis], 0) / 6
    );
  }, 0);

const PLANE = {
  ...FLYING_WING,
  layout: "conventional",
  dihedral: "2",
  thickness: "12",
  bodyShape: "sections",
  bodyLength: "1.6",
  bodyWidth: "0.16",
  bodyHeight: "0.2",
  bodyNose: "0.5",
  bodySections:
    "0 30 30 100 0; 20 100 100 50 0; 60 100 100 50 0; 100 20 20 100 40",
  tailplaneSpan: "0.6",
  tailplaneRoot: "0.15",
  tailplaneTip: "0.15",
  tailplaneSweep: "0",
  tailplanePosition: "0.9",
  finSpan: "0.3",
  finRoot: "0.15",
  finTip: "0.15",
  finSweep: "0",
  finPosition: "0.9",
};

const planeBody = (choices: Record<string, string> = PLANE) => {
  const { draft } = testStudy(choices);
  const { body } = geometryOf(draft);
  if (!isShaped(body)) throw Error("No cross-sections.");
  return { draft, body };
};

test("a box and a rounded box match their closed forms", () => {
  const box = tube(0);
  expect(bodyVolume(box)).toBeCloseTo(0.3 * 0.2 * 2, 10);
  expect(bodyWettedArea(box)).toBeCloseTo(1 * 2 + 2 * 0.3 * 0.2, 10);
  const rounded = tube(0.5);
  const radius = 0.05;
  const area = 0.2 * 0.2 + 2 * 0.05 * 0.1 + Math.PI * radius ** 2;
  expect(area).toBeCloseTo(0.057854, 6);
  expect(bodyVolume(rounded)).toBeCloseTo(area * 2, 10);
  expect(bodyWettedArea(rounded)).toBeCloseTo(
    2 * (2 * (0.2 + 0.1) + 2 * Math.PI * radius) + 2 * area,
    10
  );
});

test("the shape passes through every section and never swells between them", () => {
  const body = bodyWith([
    cut(0, { width: 0.2, height: 0.3 }),
    cut(0.2),
    cut(0.6),
    cut(1, { width: 0.1, height: 0.1, rise: 0.5 }),
  ]);
  expect(bodyCutAt(body, 0).width).toBeCloseTo(0.06, 12);
  expect(bodyCutAt(body, 0.4).height).toBeCloseTo(0.2, 12);
  expect(bodyCutAt(body, 2).centre).toBeCloseTo(0.1, 12);
  for (let along = 0.4; along <= 1.2; along += 0.05)
    expect(bodyCutAt(body, along).width).toBeCloseTo(0.3, 12);
  for (let along = 0; along <= 2; along += 0.01)
    expect(bodyCutAt(body, along).width).toBeLessThanOrEqual(0.3 + 1e-12);
});

test("a raised tail lifts the surfaces on it, not the wing", () => {
  const { draft, body } = planeBody();
  const geometry = geometryOf(draft);
  const low = (id: string) =>
    Math.min(
      ...partFaces(geometry, 0.12)
        .find((part) => part.id === id)!
        .faces.flat()
        .map(([, , z]) => z)
    );
  expect(low("wing")).toBeCloseTo(
    (-0.12 * Number(geometry.wing!.stations[0].chord)) / 2,
    6
  );
  expect(low("tailplane")).toBeGreaterThan(0);
  expect(bodyTopAt(body, 0.9)).toBeGreaterThan(bodyCutAt(body, 1.4).centre);
});

test("the drawn body encloses its volume and exports as closed solids", () => {
  const { draft, body } = planeBody();
  const geometry = geometryOf(draft);
  const { faces } = partFaces(geometry, 0.12, SMOOTH).find(
    ({ id }) => id === "body"
  )!;
  expect(volume(faces) / bodyVolume(body)).toBeCloseTo(1, 2);
  const assembly = cadAssembly({ draft, geometry, parts: [], issues: [] });
  expect(assembly.bodies.map(({ name }) => name)).toEqual([
    "Fuselage",
    "Wing",
    "Tailplane",
    "Fin",
  ]);
  expect(cadStep(assembly)).toContain("MANIFOLD_SOLID_BREP('Fuselage'");
});

test.each([
  ["square", "0 100 100 0 0; 100 100 100 0 0"],
  ["round", "0 0 0 100 0; 50 100 100 100 0; 100 0 0 100 0"],
])("a %s body exports as a closed solid", (_, bodySections) => {
  const { draft } = testStudy({ ...PLANE, bodySections, bodyWidth: "0.2" });
  const geometry = geometryOf(draft);
  expect(() =>
    cadStep(cadAssembly({ draft, geometry, parts: [], issues: [] }))
  ).not.toThrow();
});

test("a box fits square corners that round ones would cut", () => {
  const box = {
    sizeMm: [200, 290, 190],
    point: [0, 0, 0],
  } as unknown as Part;
  expect(bodyRail(tube(0), box)).toEqual([-400, 1400]);
  expect(bodyRail(tube(1), box)).toBeNull();
});

test("a box stops where the ends close", () => {
  const body = bodyWith([
    cut(0, { width: 0, height: 0 }),
    cut(0.2),
    cut(0.7),
    cut(1, { width: 0, height: 0 }),
  ]);
  const box = {
    sizeMm: [200, 120, 120],
    point: [0, 0, 0],
  } as unknown as Part;
  const [low, high] = bodyRail(body, box)!;
  expect(low).toBeGreaterThan(-400);
  expect(low).toBeLessThan(0);
  expect(high).toBeGreaterThan(800);
  expect(high).toBeLessThan(1400);
});

test("a box fits in a second bay behind a narrow waist", () => {
  const { draft } = testStudy({
    ...PLANE,
    bodyLength: "1",
    bodyWidth: "0.2",
    bodyHeight: "0.2",
    bodySections:
      "0 100 100 0 0; 45 100 100 0 0; 55 25 25 0 0; 65 100 100 0 0; 100 100 100 0 0",
    cgForwardMm: "-500",
    cgAftMm: "500",
  });
  draft.choices.equipmentSetup = setupId(draft);
  const geometry = geometryOf(draft);
  const nose = geometry.body!.noseX;
  const cube = (
    id: string,
    alongM: number,
    kind: Part["kind"] = "battery"
  ): Part =>
    ({
      id,
      name: id,
      kind,
      group: kind === "battery" ? "Battery" : "Avionics",
      point: [nose + alongM, 0, 0],
      kg: 1,
      provisional: false,
      invalid: false,
      sizeMm: [100, 100, 100],
      propDiameterMm: null,
    }) as Part;
  const rails = bodyRails(geometry.body!, cube("battery", 0.75));
  expect(rails).toHaveLength(2);
  expect(rails[0][0]).toBeCloseTo(nose * 1000 + 50, 3);
  expect(rails[1][1]).toBeCloseTo(nose * 1000 + 950, 3);
  expect(clashes(draft, geometry, [cube("battery", 0.75)])).toEqual([]);
  expect(clashes(draft, geometry, [cube("battery", 0.55)])).toEqual([
    { ids: ["battery"], message: "battery extends outside the body." },
  ]);
  const travel = batteryTravel(draft, geometry, [
    [cube("battery", 0.75), cube("fc", 0.2, "computer")],
  ])!;
  expect(travel).toHaveLength(3);
  const rearX = (nose + 0.75) * 1000;
  expect(travel.some(([low, high]) => rearX >= low && rearX <= high)).toBe(
    true
  );
});

test("cross-sections are kept as text a person or an agent can write", () => {
  const text = "0 30 30 100 0; 45.5 100 100 40 0; 100 20 25 100 -12.5";
  const parsed = parseSections(text);
  expect(parsed.success && formatSections(parsed.data)).toBe(text);
});

test.each([
  ["10 100 100 0 0; 100 100 100 0 0", "front of the body"],
  ["0 100 100 0 0; 0 100 100 0 0; 100 9 9 0 0", "behind the one before it"],
  ["0 50 100 0 0; 100 50 100 0 0", "full body width"],
  ["0 9 9 0 0; 50 0 0 0 0; 100 100 100 0 0", "close to a point"],
  ["0 100 100 0; 100 100 100 0", "five numbers"],
  ["0 100 100 0 0", "at least two"],
])("%s is refused and leaves the body undrawn", (bodySections, message) => {
  expect(parseSections(bodySections).error?.issues[0].message).toContain(
    message
  );
  const geometry = geometryOf(testStudy({ ...PLANE, bodySections }).draft);
  expect(geometry.body).toBeNull();
  expect(geometry.wettedM2).toBeNull();
});

test("drawing a section wider widens the body and leaves the others alone", () => {
  const { draft, body } = planeBody();
  const next = planeBody(editSection(draft, body, 1, { width: 0.2 }).choices);
  expect(next.draft.choices.bodyWidth).toBe("0.2");
  expect(next.body.sections[1].width).toBe(1);
  expect(next.body.width * next.body.sections[2].width).toBeCloseTo(0.16, 5);
  expect(next.body.width * next.body.sections[0].width).toBeCloseTo(0.048, 5);
  expect(bodyCutAt(next.body, 0.32).radius).toBeCloseTo(0.04, 5);
});

test("a locked width stays, and a section stays between its neighbours", () => {
  const { draft, body } = planeBody();
  const locked = { ...draft, locked: ["bodyWidth"] };
  expect(editSection(locked, body, 1, { width: 0.2 })).toBe(locked);
  const moved = planeBody(editSection(draft, body, 1, { along: 9 }).choices);
  expect(moved.body.sections[1].at).toBeLessThan(0.6);
  expect(moved.body.sections[1].at).toBeGreaterThan(0.59);
});

test("an added section keeps the outside, and comes out again", () => {
  const { draft, body } = planeBody();
  const added = planeBody(addSection(draft, body, 0).choices);
  expect(added.body.sections).toHaveLength(5);
  expect(bodyCutAt(added.body, 0.16).width).toBeCloseTo(
    bodyCutAt(body, 0.16).width,
    5
  );
  const removed = removeSection(added.draft, added.body, 1);
  expect(removed.choices.bodySections).toBe(draft.choices.bodySections);
  expect(removeSection(draft, body, 0)).toBe(draft);
});

test("an older study keeps its ellipse, and sections start as an estimate", () => {
  const { bodyShape: _, ...older } = PLANE;
  expect(geometryOf(testStudy(older).draft).body!.sections).toBeUndefined();
  const { bodySections: _sections, ...unshaped } = PLANE;
  const { draft } = testStudy(unshaped);
  const starts = startsOf(draft);
  expect(
    openStarts(draft, starts, "fuselage").map(({ field }) => field.id)
  ).toEqual(["bodySections"]);
  expect(geometryOf(draft).body).toBeNull();
  expect(isShaped(geometryOf(starts.preview).body)).toBe(true);
});

test("a tail counts as raised from where the body starts to climb", () => {
  const read = (sections: string) => ({
    noseX: -0.5,
    length: 2,
    width: 0.2,
    height: 0.2,
    sections: parseSections(sections).data,
  });
  expect(
    raisedTailX(read("0 50 50 50 0; 50 100 100 50 0; 100 20 20 50 0"))
  ).toBeNull();
  const x = raisedTailX(read("0 50 50 50 0; 50 100 100 50 0; 100 20 20 50 40"));
  expect(x).toBeGreaterThan(0.5);
  expect(x).toBeLessThan(1);
});
