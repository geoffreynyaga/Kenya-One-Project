import { expect, test } from "vitest";

import { cadAssembly } from "../model/cad";
import { cadStep } from "../model/cadStep";
import { geometryOf } from "../model/designFields";
import { DESIGNS } from "../model/designs";
import { equipment } from "../model/equipment";
import { writeChoices } from "../model/fields";
import { bodyWidthAt } from "../model/geometry";
import { fieldsOf } from "../model/requirements";
import {
  MAX_RIBS_PER_HALF,
  readRibs,
  RIB_GAP_BODY,
  RIB_GAP_TIP,
  RIB_MATERIAL,
  RIB_THICKNESS,
  ribPlaces,
  ribPlan,
  ribsKg,
  type Ribs,
} from "../model/ribs";
import { readSpar } from "../model/spar";
import { startsOf } from "../model/starts";
import { createStudy } from "../model/study";

const design = DESIGNS.find(({ id }) => id === "vtol-survey")!;
const { draft } = createStudy("Ribs", design.choices);
const geometry = geometryOf(draft);
const wing = geometry.wing!;
const parts = equipment(draft, geometry, null);
const reading = readRibs(draft);
const { ribs } = reading as { ribs: Ribs };

/** The places of a pair of ribs that touch both sides of a part. */
const besides = (y: number, widthMm: number, thicknessMm: number) =>
  [-1, 1].map((side) =>
    expect.closeTo(y + (side * (widthMm + thicknessMm)) / 2000, 6)
  );

test("a lift boom is held between two ribs that touch it", () => {
  const places = ribPlaces(wing, geometry.body, parts, ribs);
  const boom = parts.find(({ id }) => id === "lift2")!;
  const [inner, outer] = besides(boom.point[1], boom.boomMm!, ribs.thicknessMm);
  const at = places.findIndex((y) => y > boom.point[1]);
  expect(places.slice(at - 1, at + 1)).toEqual([inner, outer]);
});

test("a motor on the leading edge is held between two ribs", () => {
  for (const id of ["tail-sitter-inspection", "mfe-believer"]) {
    const { choices } = DESIGNS.find((other) => other.id === id)!;
    const { preview } = startsOf(createStudy("Any", choices).draft);
    const plan = geometryOf(preview);
    const fitted = equipment(preview, plan, null, false, preview, {
      Propulsion: 1,
    });
    const found = readRibs(preview) as { ribs: Ribs };
    const places = ribPlaces(plan.wing!, plan.body, fitted, found.ribs);
    const motor = fitted.find(
      ({ kind, point }) => kind === "motor" && point[1] > 0
    )!;
    const width = (motor.sizeMm ?? motor.estimate!.sizeMm)[1];
    const at = places.findIndex((y) => y > motor.point[1]);
    expect(places.slice(at - 1, at + 1), id).toEqual(
      besides(motor.point[1], width, found.ribs.thicknessMm)
    );
  }
});

test("a motor on the fuselage adds no ribs, and a servo only moves one", () => {
  const plain = ribPlaces(wing, geometry.body, [], ribs);
  const nose = parts.filter(({ kind }) => kind === "motor");
  expect(nose).toHaveLength(1);
  expect(ribPlaces(wing, geometry.body, nose, ribs)).toEqual(plain);
  const servo = {
    ...parts.find(({ id }) => id === "right")!,
    sizeMm: [23, 12, 24] as [number, number, number],
  };
  servo.point = [servo.point[0], plain[3] + 0.002, servo.point[2]];
  const moved = ribPlaces(wing, geometry.body, [servo], ribs);
  expect(moved).toHaveLength(plain.length);
  expect(moved.filter((y, i) => y !== plain[i])).toEqual([
    besides(servo.point[1], 12, ribs.thicknessMm)[0],
  ]);
});

test("ribs stand at the body and at the tip", () => {
  const places = ribPlaces(wing, geometry.body, parts, ribs);
  const half = ribs.thicknessMm / 2000;
  expect(places[0]).toBeCloseTo(0.075 + half, 6);
  expect(places[places.length - 1]).toBeCloseTo(geometry.spanM! / 2 - half, 6);
});

test("the first rib stands against the widest part of the body it crosses", () => {
  for (const { id, choices } of DESIGNS) {
    const { preview } = startsOf(createStudy("Any", choices).draft);
    const plan = geometryOf(preview);
    if (!plan.body || !plan.wing) continue;
    const [first] = ribPlaces(plan.wing, plan.body, [], ribs);
    const { chord } = plan.wing.stations[0];
    const inner = first - ribs.thicknessMm / 2000;
    for (const share of [0, 0.25, 0.5, 0.75, 1])
      expect(inner, id).toBeGreaterThanOrEqual(
        bodyWidthAt(plan.body, share * chord) / 2 - 1e-9
      );
    expect(inner, id).toBeLessThanOrEqual(plan.body.width / 2 + 1e-9);
  }
});

test("gaps grow from the body to the tip and none is wider than allowed", () => {
  const gapsMm: [number, number] = [160, 320];
  const places = ribPlaces(wing, null, [], { ...ribs, gapsMm });
  const [side, tip] = [places[0], places[places.length - 1]];
  const gaps = places.slice(1).map((y, i) => (y - places[i]) * 1000);
  gaps.forEach((gap, i) => {
    if (i) expect(gap).toBeGreaterThan(gaps[i - 1]);
    const share = (places[i + 1] - side) / (tip - side);
    expect(gap).toBeLessThanOrEqual(160 + 160 * share);
  });
  const even = ribPlaces(wing, null, [], { ...ribs, gapsMm: [300, 300] });
  const step = even[1] - even[0];
  expect(step).toBeLessThanOrEqual(0.3);
  even.slice(1).forEach((y, i) => expect(y - even[i]).toBeCloseTo(step, 12));
});

test("rib mass is the section area less the spar hole, times the plate", () => {
  // The area of a NACA four-digit section of chord c is 0.6851 t c², and the
  // section drawn here has the same shape.
  const { chord } = wing.stations[0];
  const spar = readSpar(draft);
  const hole =
    spar.status === "ok" ? (Math.PI / 4) * (spar.tube.outerMm / 1000) ** 2 : 0;
  const area = 0.6851 * geometry.thickness! * chord ** 2 - hole;
  const plate = area * (ribs.thicknessMm / 1000) * ribs.material.density;
  const found = ribsKg(draft, wing, geometry.thickness!, [0.5, 1], ribs);
  expect(Math.abs(found / (4 * plate) - 1)).toBeLessThan(0.01);
});

test("a wing without ribs asks for nothing more", () => {
  const without = writeChoices(draft, { [RIB_MATERIAL.id]: "none" });
  expect(readRibs(without).status).toBe("none");
  const asked = fieldsOf(without).map(({ id }) => id);
  expect(asked).not.toContain(RIB_GAP_BODY.id);
  expect(asked).not.toContain(RIB_GAP_TIP.id);
  expect(asked).not.toContain(RIB_THICKNESS.id);
});

test("a built-up wing starts with gaps of half a chord and one chord", () => {
  const start = (material: string) => {
    const rest = Object.fromEntries(
      Object.entries(design.choices).filter(([id]) => !id.startsWith("rib"))
    );
    const { byId } = startsOf(createStudy("Any", { ...rest, material }).draft);
    return [RIB_MATERIAL, RIB_GAP_BODY, RIB_GAP_TIP].map(
      ({ id }) => byId.get(id)!.value
    );
  };
  expect(start("balsa and plywood")).toEqual(["birch", "164", "328"]);
  // Half of a 2.948 m span in four gaps.
  expect(start("EPO foam")).toEqual(["nylon", "369", "369"]);
});

test("every rib leaves as a closed solid of its own with a spar cut-out", () => {
  const { bodies, checks } = cadAssembly({
    draft,
    geometry,
    parts,
    issues: [],
  });
  const places = ribPlaces(wing, geometry.body, parts, ribs);
  const ribSolids = bodies.filter(({ name }) => name.startsWith("Wing rib"));
  expect(ribSolids).toHaveLength(2 * places.length);
  expect(ribSolids.every((body) => body.hole?.radiusMm === 10)).toBe(true);
  expect(checks.join()).not.toContain("ribs");
  const step = cadStep({ bodies, components: [], checks });
  expect(step).toContain("MANIFOLD_SOLID_BREP('Wing rib 1, left'");
  expect(step).toContain("ELLIPSE(");
  const uses = new Map<string, string>();
  for (const [, id, way] of step.matchAll(
    /ORIENTED_EDGE\('',\*,\*,(#\d+),\.(T|F)\.\)/g
  ))
    uses.set(id, (uses.get(id) ?? "") + way);
  expect(uses.size).toBe(step.match(/ EDGE_CURVE/g)!.length);
  expect([...uses.values()].filter((ways) => !/^(TF|FT)$/.test(ways))).toEqual(
    []
  );
});

test("ribs stay clear of narrow-spacing booms and left-wing equipment", () => {
  const boomPart = {
    ...parts.find(({ id }) => id === "lift2")!,
    point: [0, 0.5, 0] as [number, number, number],
    boomMm: 25,
  };
  const tight = ribPlaces(wing, null, [boomPart], {
    ...ribs,
    thicknessMm: 4,
    gapsMm: [20, 20],
  });
  // Boom spans 487.5 to 512.5 mm; 4 mm ribs must stay outside (485.5, 514.5) mm.
  expect(tight.some((y) => y > 0.4855 + 1e-6 && y < 0.5145 - 1e-6)).toBe(false);
  for (let i = 1; i < tight.length; i++)
    expect(tight[i] - tight[i - 1]).toBeGreaterThanOrEqual(0.004 - 1e-9);

  // A servo placed on the left wing at -500 mm must also stay clear of mirrored ribs.
  const plain = ribPlaces(wing, geometry.body, [], ribs);
  const leftServo = {
    ...parts.find(({ id }) => id === "right")!,
    id: "left",
    point: [0.1, -(plain[3] + 0.002), 0] as [number, number, number],
    sizeMm: [23, 12, 24] as [number, number, number],
  };
  const cleared = ribPlaces(wing, geometry.body, [leftServo], ribs);
  const leftInner = Math.abs(leftServo.point[1]) - 0.006 - ribs.thicknessMm / 2000;
  const leftOuter = Math.abs(leftServo.point[1]) + 0.006 + ribs.thicknessMm / 2000;
  expect(
    cleared.some((y) => y > leftInner + 1e-6 && y < leftOuter - 1e-6)
  ).toBe(false);
});

test("impossible rib spacing and runaway rib counts are rejected before allocation", () => {
  const overlapping = writeChoices(draft, {
    [RIB_GAP_BODY.id]: "4",
    [RIB_THICKNESS.id]: "4",
  });
  expect(readRibs(overlapping).status).toBe("invalid");

  const tinyGap = writeChoices(draft, {
    [RIB_GAP_BODY.id]: "0.01",
    [RIB_GAP_TIP.id]: "0.01",
    [RIB_THICKNESS.id]: "0.005",
  });
  const reading = readRibs(tinyGap);
  expect(reading.status).toBe("ok");
  if (reading.status === "ok") {
    const plan = ribPlan(wing, null, [], reading.ribs);
    expect(plan.status).toBe("invalid");
    if (plan.status === "invalid")
      expect(plan.message).toContain(String(MAX_RIBS_PER_HALF));
    expect(ribPlaces(wing, null, [], reading.ribs)).toEqual([]);
  }
  const { bodies, checks } = cadAssembly({
    draft: tinyGap,
    geometry,
    parts,
    issues: [],
  });
  expect(bodies.some(({ name }) => name.startsWith("Wing rib"))).toBe(false);
  expect(checks.some((line) => line.includes("Too many ribs"))).toBe(true);
});

test("rib spar openings follow swept and inclined wings and match rib mass", () => {
  for (const [sweep, dihedral] of [
    ["0", "0"],
    ["25", "0"],
    ["0", "20"],
    ["0", "-20"],
  ]) {
    const tilted = writeChoices(draft, {
      sweep,
      dihedral,
      sparOuter: "16",
      sparWall: "1.5",
    });
    const plan = geometryOf(tilted);
    const { bodies, checks } = cadAssembly({
      draft: tilted,
      geometry: plan,
      parts: [],
      issues: [],
    });
    const ribBodies = bodies.filter(({ name }) => name.startsWith("Wing rib"));
    const sparBodies = bodies.filter(({ name }) => name.startsWith("Wing spar"));
    expect(ribBodies.length).toBeGreaterThan(0);
    expect(sparBodies).toHaveLength(2);
    for (const rib of ribBodies) {
      const side = rib.name.endsWith("left") ? -1 : 1;
      const sparBody = sparBodies.find(({ name }) =>
        name.endsWith(side < 0 ? "left" : "right")
      )!;
      expect(rib.hole).toBeDefined();
      expect(rib.hole!.radiusMm).toBeCloseTo(sparBody.tube!.outerMm / 2, 9);
      const len = Math.hypot(...sparBody.tube!.along);
      const sparAxis = sparBody.tube!.along.map((n) => n / len);
      rib.hole!.axis.forEach((n, k) => expect(n).toBeCloseTo(sparAxis[k], 9));
    }
    const step = cadStep({ bodies, components: [], checks });
    if (sweep === "0" && dihedral === "0") {
      expect(step).not.toContain("ELLIPSE(");
    } else {
      expect(step).toContain("ELLIPSE(");
    }
    const uses = new Map<string, string>();
    for (const [, id, way] of step.matchAll(
      /ORIENTED_EDGE\('',\*,\*,(#\d+),\.(T|F)\.\)/g
    ))
      uses.set(id, (uses.get(id) ?? "") + way);
    expect(uses.size).toBe(step.match(/ EDGE_CURVE/g)!.length);
    expect([...uses.values()].filter((ways) => !/^(TF|FT)$/.test(ways))).toEqual(
      []
    );
  }

  // Oblique spar cuts a larger elliptical hole, reducing rib mass accordingly.
  const flatDraft = writeChoices(draft, { sweep: "0", dihedral: "0", sparOuter: "16", sparWall: "1.5" });
  const sweptDraft = writeChoices(draft, { sweep: "30", dihedral: "0", sparOuter: "16", sparWall: "1.5" });
  const flatMass = ribsKg(flatDraft, geometryOf(flatDraft).wing!, geometry.thickness!, [0.5], ribs);
  const sweptMass = ribsKg(sweptDraft, geometryOf(sweptDraft).wing!, geometry.thickness!, [0.5], ribs);
  expect(sweptMass).toBeLessThan(flatMass);
});

test("CAD omits the rib set when the spar cannot pass through it", () => {
  const wide = writeChoices(draft, { sparOuter: "80" });
  const { bodies, checks } = cadAssembly({ draft: wide, geometry, parts, issues: [] });
  expect(checks.join()).toContain("spar does not fit through every rib");
  expect(bodies.some(body => body.name.startsWith("Wing rib"))).toBe(false);
});
