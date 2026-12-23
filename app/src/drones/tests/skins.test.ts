import { cadAssembly } from "../model/cad";
import { cadStep } from "../model/cadStep";
import { geometryOf } from "../model/designFields";
import { DESIGNS } from "../model/designs";
import { bodyCutAt } from "../model/geometry";
import type { Point } from "../model/mesh";
import { partSkins, type Patch } from "../model/skins";
import { basisAt, fitSpline } from "../model/spline";
import { createStudy } from "../model/study";

const design = DESIGNS.find(({ id }) => id === "vtol-survey")!;
const { draft } = createStudy("Skins", design.choices);
const geometry = geometryOf(draft);

const blend = (weights: number[], points: Point[]): Point =>
  [0, 1, 2].map((axis) =>
    points.reduce((sum, point, i) => sum + weights[i] * point[axis], 0)
  ) as Point;

/** Points on a patch halfway between the ones it was made from. */
function between({ points, rows, columns }: Patch): Point[] {
  const [u, v] = [rows, columns].map(fitSpline);
  const halves = (at: number[]) => at.slice(1).map((t, i) => (t + at[i]) / 2);
  return halves(columns).flatMap((t) => {
    const across = points.map((row) =>
      blend(basisAt(v.knots, v.degree, t), v.through(row))
    );
    const along = u.through(across);
    return halves(rows).map((s) => blend(basisAt(u.knots, u.degree, s), along));
  });
}

test("a cubic passes through its points and keeps a straight row straight", () => {
  const at = [0, 0.1, 0.35, 0.6, 1];
  const row = at.map((t): Point => [t, Math.sin(3 * t), 0]);
  const { knots, degree, through } = fitSpline(at);
  at.forEach((t, i) => {
    const found = blend(basisAt(knots, degree, t), through(row));
    found.forEach((n, axis) => expect(n).toBeCloseTo(row[i][axis], 12));
  });
  const line = at.map((t): Point => [2 * t, t, 0]);
  const [x, y] = blend(basisAt(knots, degree, 0.47), through(line));
  expect([x, y]).toEqual([expect.closeTo(0.94, 12), expect.closeTo(0.47, 12)]);
});

test("the smooth body stays within a fifth of a millimetre of its sections", () => {
  const body = geometry.body!;
  const { patches } = partSkins(geometry, geometry.thickness!)[0];
  const off = patches.flatMap(between).map(([x, y, z]) => {
    const cut = bodyCutAt(body, x - body.noseX);
    const past = [
      Math.abs(y) - cut.width / 2 + cut.radius!,
      Math.abs(z - cut.centre) - cut.height / 2 + cut.radius!,
    ];
    const outside = Math.hypot(...past.map((n) => Math.max(0, n)));
    return Math.abs(outside + Math.min(0, Math.max(...past)) - cut.radius!);
  });
  expect(Math.max(...off) * 1000).toBeLessThan(0.2);
});

test("the airframe leaves as smooth faces that close", () => {
  const assembly = cadAssembly({ draft, geometry, parts: [], issues: [] });
  const step = cadStep(assembly);
  const ribs = assembly.bodies.filter(({ name }) => name.includes("rib"));
  // Four sides of the body, two of each half wing and tail, two of each rib.
  expect(step.match(/B_SPLINE_SURFACE/g)).toHaveLength(
    4 + 4 + 4 + 4 + 2 * ribs.length
  );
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
