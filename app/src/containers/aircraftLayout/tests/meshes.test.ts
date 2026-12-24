import * as T from "three";
import { buildAircraft, disposeTree } from "../meshes";
import { checks, type SceneData, surfacePoint } from "../model";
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
