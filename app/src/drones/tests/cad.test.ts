import { cadAssembly, cadManifest, type CadInput } from "../model/cad";
import { cadDrawing } from "../model/cadDrawing";
import { cadStep } from "../model/cadStep";
import { geometryOf } from "../model/designFields";
import { DESIGNS } from "../model/designs";
import { HARDWARE } from "../model/hardware";
import { equipment, placement, setupId, type Part } from "../model/equipment";
import { referenceDimensions } from "../model/referenceAirframes";
import { readStudyFile } from "../model/revisions";
import { createStudy } from "../model/study";
import { FLYING_WING } from "./fixtures";

const battery: Part = {
  id: "battery",
  name: "Main battery",
  kind: "battery",
  group: "Battery",
  point: [-0.123, 0.008, 0.032],
  kg: 1.3,
  provisional: false,
  invalid: false,
  sizeMm: [160, 45, 50],
  propDiameterMm: null,
};

function example(): CadInput {
  const { draft } = createStudy("CAD test");
  draft.choices = {
    ...FLYING_WING,
    layout: "conventional",
    referenceAirframe: "decode1",
  };
  for (const [field, entry] of referenceDimensions(draft)!)
    draft.choices[field.id] = String(entry.value);
  Object.assign(draft.choices, {
    tipChord: "0.2",
    sweep: "15",
    dihedral: "4",
    finSweep: "10",
    tailplaneSweep: "9",
    equipmentSetup: setupId(draft),
  });
  return {
    draft,
    geometry: geometryOf(draft),
    parts: [battery],
    issues: ["Check cable access."],
  };
}

test("STEP places a swept aircraft and its local equipment solid in one millimetre assembly", () => {
  const assembly = cadAssembly(example());
  expect(assembly.bodies.map((body) => body.name)).toEqual([
    "Fuselage",
    "Wing",
    "Tailplane",
    "Fin",
    "Main battery",
  ]);
  const part = assembly.bodies[4];
  expect(part.origin).toEqual([-123, 8, 32]);
  expect(part.faces[0][0]).toEqual([-80, -22.5, 25]);
  const step = cadStep(assembly);
  expect(step).toContain("SI_UNIT(.MILLI.,.METRE.)");
  expect(step).toContain(
    "CARTESIAN_POINT('',(-1.23000000000E+2,8.00000000000E+0,3.20000000000E+1))"
  );
  expect(step.match(/NEXT_ASSEMBLY_USAGE_OCCURRENCE/g)).toHaveLength(5);
  expect(step.match(/MANIFOLD_SOLID_BREP/g)).toHaveLength(5);
  const entities = new Map(
    step
      .split("\n")
      .filter((line) => line.startsWith("#"))
      .map((line) => line.split(" = ") as [string, string])
  );
  const refs = step.match(/#\d+/g)!;
  expect(refs.every((id) => entities.has(id))).toBe(true);
  const usage = new Map<string, string[]>();
  for (const [, text] of entities) {
    const edge = /ORIENTED_EDGE\('',\*,\*,(#\d+),\.(T|F)\.\)/.exec(text);
    if (edge) usage.set(edge[1], [...(usage.get(edge[1]) ?? []), edge[2]]);
  }
  expect(usage.size).toBe(step.match(/EDGE_CURVE\(/g)?.length);
  expect([...usage.values()].every((values) => values.join("") === "TF")).toBe(
    true
  );
});

test("the editable manifest round trips and the drawing reports projected span in mm", async () => {
  const input = example();
  const assembly = cadAssembly(input);
  const file = cadManifest(
    { ...createStudy("Test"), draft: input.draft },
    assembly
  );
  expect(file.cad.openChecks).toContain("Check cable access.");
  expect(file.cad.components[0].centreMm).toEqual([-123, 8, 32]);
  const imported = await readStudyFile(JSON.stringify(file));
  expect(imported.draft).toEqual(input.draft);
  const svg = new DOMParser().parseFromString(
    cadDrawing(input.geometry, assembly),
    "image/svg+xml"
  );
  expect(svg.querySelector("parsererror")).toBeNull();
  expect(svg.documentElement.textContent).toContain("Wing span 2948.3");
  expect(svg.querySelectorAll("rect")).toHaveLength(2);
});

test("a viewer preview cannot substitute for confirmed airframe dimensions", () => {
  const input = example();
  input.draft.provisional = ["span"];
  expect(() => cadAssembly(input)).toThrow(/Confirm Span/);
});

test.each([{ provisional: true }, { invalid: true }, { sizeMm: null }])(
  "unresolved equipment is omitted with an explanation",
  (patch) => {
    const input = example();
    const assembly = cadAssembly({
      ...input,
      parts: [{ ...battery, ...patch }],
    });
    expect(assembly.bodies).toHaveLength(4);
    expect(assembly.checks.join()).toContain("Main battery omitted");
    expect(cadDrawing(input.geometry, assembly)).not.toContain("#73d3bd");
  }
);

test("changing the motor count requires a fresh layout confirmation", () => {
  const input = example();
  input.draft.choices.motorCount = "3";
  const assembly = cadAssembly(input);
  expect(assembly.components[0].omitted).toBe("PROVISIONAL layout");
});

test("switching three drives to two removes the centre drive and moves the real battery envelope", () => {
  const input = example();
  const { draft, geometry } = input;
  draft.choices.hardwareId = HARDWARE[0].id;
  for (const count of [3, 2]) {
    draft.choices.motorCount = String(count);
    for (const part of equipment(draft, geometry, null))
      Object.assign(draft.choices, placement(part.id, part.point));
    draft.choices.equipmentSetup = setupId(draft);
    const x = count === 3 ? 150 : 230;
    draft.choices["equipment.battery.x"] = String(x);
    input.parts = equipment(draft, geometry, null);
    const assembly = cadAssembly(input);
    const pack = assembly.bodies.find((b) => b.name === "Main battery")!;
    expect(pack.origin[0]).toBeCloseTo(x);
    expect(pack.faces[0][0][0] * -2).toBe(HARDWARE[0].battery.sizeMm[0]);
    expect(
      assembly.bodies.filter((b) => b.name.startsWith("Motor"))
    ).toHaveLength(count);
    expect(
      assembly.bodies.filter((b) => b.name.startsWith("ESC"))
    ).toHaveLength(count);
    expect(cadDrawing(geometry, assembly).match(/#c34f16/g)).toHaveLength(
      count
    );
  }
});

const vtol = (changes: Record<string, string> = {}): CadInput => {
  const design = DESIGNS.find(({ id }) => id === "vtol-survey")!;
  const { draft } = createStudy("VTOL", { ...design.choices, ...changes });
  const geometry = geometryOf(draft);
  return {
    draft,
    geometry,
    parts: equipment(draft, geometry, null),
    issues: [],
  };
};

test("each boom is a hollow tube from the front lift motor to the rear one", () => {
  const input = vtol();
  const assembly = cadAssembly(input);
  const booms = assembly.bodies.filter(({ name }) => /boom/.test(name));
  expect(booms.map(({ name }) => name)).toEqual([
    "Lift boom, left",
    "Lift boom, right",
  ]);
  const [front, rear] = input.parts.filter(({ kind }) => kind === "lift");
  const { origin, tube } = booms[0];
  expect(tube).toMatchObject({ outerMm: 25, innerMm: 22.2 });
  expect(tube!.along[0]).toBeCloseTo((rear.point[0] - front.point[0]) * 1000);
  expect(origin[2] + 12.5 + front.sizeMm![2] / 2).toBeCloseTo(
    front.point[2] * 1000
  );
  const step = cadStep(assembly);
  const ribHoles = assembly.bodies.filter(({ hole }) => hole).length;
  // An outer and an inner wall for both booms and both halves of the spar, plus one hole per rib.
  expect(step.match(/CYLINDRICAL_SURFACE/g)).toHaveLength(8 + ribHoles);
  expect(step.match(/,1\.25000000000E\+1\)/g)).toHaveLength(6);
  const uses = step.match(/ORIENTED_EDGE\('',\*,\*,#\d+/g)!;
  expect(uses).toHaveLength(2 * step.match(/ EDGE_CURVE/g)!.length);
  expect(cadDrawing(input.geometry, assembly).match(/data-tube/g)).toHaveLength(
    4
  );
});

test.each([
  [{ boomOuter: "" }, "Boom size not confirmed"],
  [{ boomWall: "20" }, "The wall is thicker than half the diameter"],
  [{ equipmentSetup: "" }, "PROVISIONAL layout"],
])("booms are left out of CAD with a reason: %o", (changes, reason) => {
  const { bodies, checks } = cadAssembly(vtol(changes));
  expect(bodies.some(({ name }) => /boom/.test(name))).toBe(false);
  expect(checks).toContain(`Lift booms omitted from CAD. ${reason}.`);
});
