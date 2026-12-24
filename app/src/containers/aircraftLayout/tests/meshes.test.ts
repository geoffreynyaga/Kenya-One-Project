import * as T from "three";
import { buildAircraft, disposeTree } from "../meshes";
import {
  checks,
  personInPropExclusion,
  PROP_EXCLUSION_TAN,
  propExclusionGuides,
  rad,
  type SceneData,
  surfacePoint,
  tankCorner,
  tankSlopes,
} from "../model";
const wing = {
  x: 2,
  y: 0,
  reach: 5,
  root: 2,
  taper: 0.5,
  ratio: 0.12,
  sweep: 0,
  incidence: 0,
  twist: 0,
  dihedral: 3,
  ribs: 7,
};
const aircraft: SceneData = {
  finish: "aluminium",
  body: { length: 8, depth: 1.5, width: 1.4 },
  wing,
  people: [
    { at: [2.5, -0.2, 0], height: 0.86, pilot: true, name: "Pilot", row: 0 },
  ],
  engines: [{ at: [0, 0, 0], size: [0.8, 0.6, 0.9], cylinders: 4 }],
  prop: { diameter: 2, hub: 0.2, blades: 3 },
  tanks: [{ at: [2.6, 0.06, 1.1], size: [0.3, 0.05, 0.5] }],
  gear: {
    nose: 1,
    main: 3,
    axle: -0.75,
    mainLeg: 0.5,
    noseLeg: 0.4,
    track: 2,
    width: 0.15,
    diameter: 0.4,
  },
};
test("projected span, taper and quarter chord survive rigging", () => {
  const t = surfacePoint(wing, 0.25, 0, 1, 1);
  expect(t[0]).toBe(2.5);
  expect(t[2]).toBe(5);
  expect(
    surfacePoint(wing, 1, 0, 1, -1)[0] - surfacePoint(wing, 0, 0, 1, -1)[0]
  ).toBe(1);
});
test.each(["solid", "transparent", "open"] as const)(
  "draws finite %s meshes to scale",
  (skin) => {
    const model = buildAircraft(aircraft, skin, true, null);
    const wingGroup = model.getObjectByName("wing")!;
    expect(
      new T.Box3().setFromObject(wingGroup).getSize(new T.Vector3()).z
    ).toBeCloseTo(10);
    if (skin === "open") {
      const ribs = wingGroup.children.filter(
        (o) =>
          o instanceof T.Mesh &&
          new T.Box3().setFromObject(o).getSize(new T.Vector3()).z === 0
      );
      expect(ribs).toHaveLength(14);
    }
    model.traverse((o) => {
      if (o instanceof T.Mesh)
        expect(
          o.geometry.attributes.position.array.every(Number.isFinite)
        ).toBe(true);
    });
    disposeTree(model);
  }
);
test("checks disc clearance and reports occupant limits only for defined envelopes", () => {
  expect(checks(aircraft)).toEqual([expect.stringContaining("ground")]);
  expect(
    checks({ ...aircraft, cabin: { width: 0.3, height: 0.5, floor: 0 } })
  ).toContainEqual(expect.stringContaining("Pilot"));
  expect(checks({ finish: null })).toEqual([]);
});

test("swept wing tanks shear along wing sweep and dihedral on both sides", () => {
  const sweptWing = {
    x: 4.5,
    y: -0.4,
    reach: 7.6,
    root: 2.6,
    taper: 0.4,
    ratio: 0.12,
    sweep: 18,
    incidence: 0,
    twist: 0,
    dihedral: 3,
    ribs: 9,
  };
  const sweepTan = Math.tan(rad(18));
  const dihedralTan = Math.tan(rad(3));
  const portTank = {
    at: [5.65 + 2 * sweepTan, -0.4 + 2 * dihedralTan, -2] as [
      number,
      number,
      number,
    ],
    size: [0.7, 0.12, 1.2] as [number, number, number],
  };
  const starboardTank = {
    at: [5.65 + 2 * sweepTan, -0.4 + 2 * dihedralTan, 2] as [
      number,
      number,
      number,
    ],
    size: [0.7, 0.12, 1.2] as [number, number, number],
  };
  const centreTank = {
    at: [5.65, -0.4, 0] as [number, number, number],
    size: [0.7, 0.12, 0.6] as [number, number, number],
  };

  expect(tankSlopes(0, sweptWing)).toEqual([0, 0]);
  expect(tankSlopes(2, sweptWing)[0]).toBeCloseTo(sweepTan);
  expect(tankSlopes(-2, sweptWing)[0]).toBeCloseTo(-sweepTan);

  // Port outboard face (k = -1, z = -2.6) sweeps aft (+x) and rises (+y) relative to inboard (k = +1, z = -1.4).
  const portIn = tankCorner(portTank, sweptWing, -1, 0, 1);
  const portOut = tankCorner(portTank, sweptWing, -1, 0, -1);
  expect(portOut[0] - portIn[0]).toBeCloseTo(1.2 * sweepTan);
  expect(portOut[1] - portIn[1]).toBeCloseTo(1.2 * dihedralTan);

  // Starboard outboard face (k = +1, z = +2.6) sweeps aft (+x) and rises (+y) relative to inboard (k = -1, z = +1.4).
  const stbdIn = tankCorner(starboardTank, sweptWing, -1, 0, -1);
  const stbdOut = tankCorner(starboardTank, sweptWing, -1, 0, 1);
  expect(stbdOut[0] - stbdIn[0]).toBeCloseTo(1.2 * sweepTan);
  expect(stbdOut[1] - stbdIn[1]).toBeCloseTo(1.2 * dihedralTan);

  // Mesh vertices on the outboard face sweep aft (+x) and rise (+y) relative to the inboard face.
  const sweptModel = buildAircraft(
    { finish: "aluminium", wing: sweptWing, tanks: [starboardTank] },
    "transparent",
    false,
    null
  );
  const bodyMesh = sweptModel.getObjectByName("tanks")!.children[0] as T.Mesh;
  bodyMesh.updateMatrixWorld(true);
  const pos = bodyMesh.geometry.getAttribute("position");
  const pt = new T.Vector3();
  const inboard: T.Vector3[] = [];
  const outboard: T.Vector3[] = [];
  for (let i = 0; i < pos.count; i++) {
    pt.fromBufferAttribute(pos, i).applyMatrix4(bodyMesh.matrixWorld);
    if (Math.abs(pt.z - 1.4) < 1e-4) inboard.push(pt.clone());
    if (Math.abs(pt.z - 2.6) < 1e-4) outboard.push(pt.clone());
  }
  expect(inboard.length).toBeGreaterThan(0);
  expect(outboard.length).toBeGreaterThan(0);
  const mean = (pts: T.Vector3[], axis: "x" | "y") =>
    pts.reduce((sum, p) => sum + p[axis], 0) / pts.length;
  expect(mean(outboard, "x") - mean(inboard, "x")).toBeCloseTo(
    1.2 * sweepTan,
    5
  );
  expect(mean(outboard, "y") - mean(inboard, "y")).toBeCloseTo(
    1.2 * dihedralTan,
    5
  );
  const bodySize = new T.Box3().setFromObject(bodyMesh).getSize(new T.Vector3());
  expect(bodySize.z).toBeCloseTo(1.2, 5);
  disposeTree(sweptModel);

  // Centre tank stays unsheared even with a swept wing.
  const centreModel = buildAircraft(
    { finish: "aluminium", wing: sweptWing, tanks: [centreTank] },
    "transparent",
    false,
    null
  );
  const centreBody = centreModel.getObjectByName("tanks")!
    .children[0] as T.Mesh;
  const centreSize = new T.Box3()
    .setFromObject(centreBody)
    .getSize(new T.Vector3());
  expect(centreSize.x).toBeCloseTo(0.7, 2);
  expect(centreSize.z).toBeCloseTo(0.6, 2);
  disposeTree(centreModel);
});

test("swept wing tank clearance accepts tanks inside the swept wingbox and flags protrusions", () => {
  const sweptWing = {
    x: 4.5,
    y: -0.4,
    reach: 7.6,
    root: 2.6,
    taper: 0.4,
    ratio: 0.12,
    sweep: 18,
    incidence: 0,
    twist: 0,
    dihedral: 3,
    ribs: 9,
  };
  const sweepTan = Math.tan(rad(18));
  const dihedralTan = Math.tan(rad(3));
  const fitTanks = [-2, 2].map((z) => ({
    at: [5.65 + Math.abs(z) * sweepTan, -0.4 + Math.abs(z) * dihedralTan, z] as [
      number,
      number,
      number,
    ],
    size: [0.7, 0.12, 1.2] as [number, number, number],
  }));
  expect(
    checks({ finish: "aluminium", wing: sweptWing, tanks: fitTanks })
  ).toEqual([]);

  // Tank left at the unswept root station juts ahead of the swept leading edge.
  const unsweptPos = [
    {
      at: [5.65, -0.4 + 2 * dihedralTan, 2] as [number, number, number],
      size: [0.7, 0.12, 1.2] as [number, number, number],
    },
  ];
  expect(
    checks({ finish: "aluminium", wing: sweptWing, tanks: unsweptPos })
  ).toEqual([expect.stringContaining("symmetric wing thickness envelope")]);

  // Tank crossing the centreline is flagged.
  const acrossRoot = [
    {
      at: [5.65 + 0.3 * sweepTan, -0.4 + 0.3 * dihedralTan, 0.3] as [
        number,
        number,
        number,
      ],
      size: [0.7, 0.12, 1.2] as [number, number, number],
    },
  ];
  expect(
    checks({ finish: "aluminium", wing: sweptWing, tanks: acrossRoot })
  ).toEqual([expect.stringContaining("symmetric wing thickness envelope")]);
});

test("enforces the FAR 23.771 ±5° propeller plane exclusion zone for pilots and flags passengers", () => {
  const twinEngines: SceneData["engines"] = [
    { at: [2.8, 0, -2.1], size: [0.8, 0.6, 0.9], cylinders: 4 },
    { at: [2.8, 0, 2.1], size: [0.8, 0.6, 0.9], cylinders: 4 },
  ];
  const twin: SceneData = {
    ...aircraft,
    gear: undefined,
    engines: twinEngines,
    prop: { diameter: 1.8, hub: 0.2, blades: 2 },
    people: [
      {
        at: [2.42, -0.2, -0.2],
        height: 0.88,
        pilot: true,
        name: "Pilot 1",
        row: 0,
      },
      {
        at: [3.52, -0.2, -0.2],
        height: 0.88,
        pilot: false,
        name: "Passenger 1",
        row: 1,
      },
    ],
  };
  const warnings = checks(twin);
  expect(warnings).toContainEqual(expect.stringMatching(/Pilot 1.*FAR 23\.771/));
  expect(warnings).toContainEqual(
    expect.stringMatching(/Passenger 1.*Avoid placing passenger seats/)
  );

  // Move pilot forward and passenger aft outside the ±5° cone (as in Fig. 8.18).
  const clear: SceneData = {
    ...twin,
    people: [
      { ...twin.people![0], at: [2.2, -0.2, -0.2] },
      { ...twin.people![1], at: [3.85, -0.2, -0.2] },
    ],
  };
  expect(personInPropExclusion(clear.people![0], twinEngines)).toBe(false);
  expect(personInPropExclusion(clear.people![1], twinEngines)).toBe(false);
  expect(checks(clear)).toEqual([]);
});

test("builds ±5° exclusion guide geometry at exact angle and disables shadows in see-through modes", () => {
  const twin: SceneData = {
    ...aircraft,
    engines: [
      { at: [2.0, 0, -2.1], size: [0.8, 0.6, 0.9], cylinders: 4 },
      { at: [2.0, 0, 2.1], size: [0.8, 0.6, 0.9], cylinders: 4 },
    ],
  };
  const guides = propExclusionGuides(twin)!;
  expect(guides.planLines).toHaveLength(4);
  expect(guides.planFills).toHaveLength(2);
  expect(guides.sideLines).toHaveLength(2);
  expect(guides.sideFill.length).toBeGreaterThan(4);
  for (const [start, end] of guides.planLines) {
    expect(Math.abs(end[0] - start[0]) / Math.abs(end[2] - start[2])).toBeCloseTo(
      PROP_EXCLUSION_TAN
    );
  }

  const transparent = buildAircraft(twin, "transparent", true, null);
  let casts = 0;
  transparent.traverse((o) => {
    if (o instanceof T.Mesh && o.castShadow) casts++;
  });
  expect(casts).toBe(0);
  disposeTree(transparent);
});
