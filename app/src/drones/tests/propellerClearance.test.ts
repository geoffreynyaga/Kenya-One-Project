import { expect, test } from "vitest";

import { geometryOf } from "../model/designFields";
import { DESIGNS } from "../model/designs";
import { drawnSize, equipment, type Part } from "../model/equipment";
import type { Point } from "../model/mesh";
import { airframeHits } from "../model/propellerClearance";
import { startsOf } from "../model/starts";
import { createStudy } from "../model/study";

const { choices } = DESIGNS.find(({ id }) => id === "vtol-survey")!;
const { draft } = createStudy("Clearance", choices);
const geometry = geometryOf(draft);
const parts = equipment(draft, geometry, null);

const RADIUS_M = 0.2;
const hitsWith = (kind: Part["kind"], point: Point) =>
  airframeHits(geometry, [
    {
      ...parts[0],
      name: "Rotor",
      kind,
      point,
      sizeMm: [40, 40, 40],
      propDiameterMm: 2000 * RADIUS_M,
    },
  ]).map(({ message }) => message);

test("a lift rotor clears the wing until its tip reaches the leading edge", () => {
  // The disc lies 20 mm above the motor centre, here level with the leading edge.
  const { x, y } = geometry.wing!.stations[0];
  expect(y).toBe(0);
  const out = 0.8;
  const level =
    out * Math.tan((geometry.wing!.dihedralDeg * Math.PI) / 180) - 0.02;
  expect(hitsWith("lift", [x - RADIUS_M - 0.01, out, level])).toEqual([]);
  expect(hitsWith("lift", [x - RADIUS_M + 0.01, out, level])).toEqual([
    "Rotor has a propeller that hits the wing.",
  ]);
});

test("a lift rotor above the wing clears it, and a motor in it does not", () => {
  const middle = geometry.wing!.stations[0].x + 0.1;
  expect(hitsWith("lift", [middle, 0.8, 0.3])).toEqual([]);
  expect(hitsWith("lift", [middle, 0.8, 0.045])).toEqual([
    "Rotor touches the wing.",
  ]);
});

test("a propeller beside the fuselage hits it once its radius reaches the side", () => {
  const { body, wing } = geometry;
  const ahead = wing!.stations[0].x - 0.1;
  const side = body!.width / 2 + RADIUS_M;
  expect(hitsWith("motor", [ahead, side + 0.02, 0])).toEqual([]);
  expect(hitsWith("motor", [ahead, side - 0.02, 0])).toEqual([
    "Rotor has a propeller that hits the fuselage.",
  ]);
});

test("a lift rotor near the curved leading edge matches the smooth displayed wing", () => {
  const smoothWing = {
    ...geometry,
    body: null,
    surfaces: [],
    thickness: 0.12,
    wing: {
      ...geometry.wing!,
      dihedralDeg: 0,
      stations: [
        { y: 0, x: 0, chord: 0.4 },
        { y: 1, x: 0, chord: 0.4 },
      ],
    },
  };
  const check = (discZMm: number) =>
    airframeHits(smoothWing, [
      {
        ...parts[0],
        name: "Rotor",
        kind: "lift",
        // Blade tip overlaps the leading edge by 3 mm, where the smooth NACA 0012
        // rises ~5.4 mm while the coarse mesh only reached ~2.1 mm.
        point: [-RADIUS_M + 0.003, 0.5, discZMm / 1000 - 0.02],
        sizeMm: [40, 40, 40],
        propDiameterMm: 2000 * RADIUS_M,
      },
    ]).map(({ message }) => message);
  expect(check(3.75)).toEqual(["Rotor has a propeller that hits the wing."]);
  expect(check(7.0)).toEqual([]);
});

test.each(["h", "x"])("no suggested position puts a propeller of an %s layout into the airframe", (liftLayout) => {
  for (const design of DESIGNS) {
    const { preview } = startsOf(
      createStudy("Any", { ...design.choices, liftLayout }).draft
    );
    const plan = geometryOf(preview);
    const drawn = equipment(preview, plan, null).map((part) => ({
      ...part,
      sizeMm: drawnSize(part),
      propDiameterMm:
        part.propDiameterMm ?? part.estimate?.propDiameterMm ?? null,
    }));
    expect(airframeHits(plan, drawn), design.id).toEqual([]);
  }
});
