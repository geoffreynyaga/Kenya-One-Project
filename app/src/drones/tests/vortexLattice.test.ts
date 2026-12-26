import { geometryOf } from "../model/designFields";
import { DESIGNS } from "../model/designs";
import { loadIn, solveLattice } from "../model/vortexLattice";
import { testStudy } from "./renderDrones";

const wing = (choices: Record<string, string>) =>
  geometryOf(
    testStudy({
      layout: "flying-wing",
      outline: "straight",
      sweep: "0",
      dihedral: "0",
      thickness: "12",
      ...choices,
    }).draft
  );

// Bertin and Cummings, Aerodynamics for Engineers, the swept wing example:
// aspect ratio 5, 45 degrees of sweep, no taper, four uniform panels on each
// half and one along the chord give a lift slope of 3.443 per radian.
test("four panels on a swept wing repeat the published worked example", () => {
  const swept = wing({ span: "5", rootChord: "1", tipChord: "1", sweep: "45" });
  expect(solveLattice(swept, 4, 1, "uniform")!.liftSlope).toBeCloseTo(3.443, 2);
});

test("a slender wing approaches lifting-line theory", () => {
  const slender = wing({ span: "40", rootChord: "1", tipChord: "1" });
  const { liftSlope, neutralX, spanEfficiency } = solveLattice(slender)!;
  expect(liftSlope / ((2 * Math.PI) / (1 + 2 / 40))).toBeGreaterThan(0.93);
  expect(liftSlope / ((2 * Math.PI) / (1 + 2 / 40))).toBeLessThan(1.01);
  expect(neutralX).toBeCloseTo(0.25, 1);
  expect(spanEfficiency).toBeLessThan(1);
  expect(spanEfficiency).toBeGreaterThan(0.75);
});

test("sweep moves the neutral point aft and a finer lattice settles", () => {
  const plain = wing({ span: "3", rootChord: "0.4", tipChord: "0.2" });
  const swept = wing({
    span: "3",
    rootChord: "0.4",
    tipChord: "0.2",
    sweep: "30",
  });
  expect(solveLattice(swept)!.neutralX).toBeGreaterThan(
    solveLattice(plain)!.neutralX + 0.2
  );
  const [coarse, fine] = [24, 36].map((n) => solveLattice(swept, n, 6)!);
  expect(coarse.liftSlope / fine.liftSlope).toBeCloseTo(1, 1);
  expect(coarse.neutralX).toBeCloseTo(fine.neutralX, 2);
});

test("the lift on the strips adds up to the weight", () => {
  const plain = wing({ span: "3", rootChord: "0.4", tipChord: "0.2" });
  const lattice = solveLattice(plain)!;
  const { newtonsPerMetre, rootBendingNm } = loadIn(
    lattice,
    plain.areaM2!,
    80,
    0.5
  );
  const lift = lattice.strips.reduce(
    (sum, { width }, i) => sum + 2 * width * newtonsPerMetre[i],
    0
  );
  expect(lift).toBeCloseTo(80, 6);
  // The centre of lift of a tapered half lies 35 to 50% of the way out.
  expect(rootBendingNm / (40 * 1.5)).toBeGreaterThan(0.35);
  expect(rootBendingNm / (40 * 1.5)).toBeLessThan(0.5);
});

test("planar tapered wing span efficiency stays below 1 and converges across spanwise resolutions", () => {
  const tapered = wing({ span: "3", rootChord: "0.4", tipChord: "0.2" });
  const results = [12, 24, 48].map((n) => solveLattice(tapered, n, 6)!);
  for (const { spanEfficiency } of results) {
    expect(spanEfficiency).toBeLessThan(1);
    expect(spanEfficiency).toBeGreaterThan(0.99);
    expect(Math.abs(spanEfficiency - 0.9929)).toBeLessThan(0.001);
  }
  expect(results[0].spanEfficiency).toBeCloseTo(results[2].spanEfficiency, 3);
});

test("planar planforms stay below span efficiency 1", () => {
  const tailSitter = DESIGNS.find(({ id }) => id === "tail-sitter-inspection")!;
  const cases = [
    [
      "low aspect ratio",
      wing({ span: "1.6", rootChord: "0.5333", tipChord: "0.2667" }),
    ],
    [
      "cranked near-elliptic",
      wing({
        outline: "cranked",
        span: "3",
        rootChord: "0.4",
        breakShare: "75",
        breakChord: "0.2646",
        tipChord: "0.05",
        outerSweep: "0",
      }),
    ],
    [
      "forward-swept",
      wing({ span: "3", rootChord: "0.4", tipChord: "0.2", sweep: "-15" }),
    ],
    [
      "tail-sitter-inspection",
      geometryOf(testStudy(tailSitter.choices).draft),
    ],
    [
      "planar canard",
      geometryOf(
        testStudy({
          layout: "canard",
          outline: "straight",
          span: "3",
          rootChord: "0.4",
          tipChord: "0.2",
          sweep: "0",
          dihedral: "0",
          thickness: "12",
          foreplaneSpan: "1.2",
          foreplaneRoot: "0.2",
          foreplaneTip: "0.2",
          foreplaneSweep: "0",
          foreplanePosition: "0.8",
        }).draft
      ),
    ],
  ] as const;

  for (const [label, geometry] of cases) {
    const lattice = solveLattice(geometry)!;
    expect(lattice.spanEfficiency, label).toBeGreaterThan(0);
    expect(lattice.spanEfficiency, label).toBeLessThan(1);
  }
});

test("dihedral Trefftz-plane drag integrates over wake arc length", () => {
  const flat = solveLattice(
    wing({ span: "3", rootChord: "0.4", tipChord: "0.2", dihedral: "0" })
  )!;
  const moderate = solveLattice(
    wing({ span: "3", rootChord: "0.4", tipChord: "0.2", dihedral: "20" })
  )!;
  const steep = solveLattice(
    wing({ span: "3", rootChord: "0.4", tipChord: "0.2", dihedral: "30" })
  )!;

  expect(flat.spanEfficiency).toBeLessThan(1);
  expect(moderate.spanEfficiency).toBeGreaterThan(flat.spanEfficiency);
  expect(steep.spanEfficiency).toBeGreaterThan(moderate.spanEfficiency);
  // 30 deg dihedral raises non-planar span efficiency by ~5%, well below the
  // ~15.5% (1 / cos 30 deg) inflation from omitting wake-sheet arc length.
  expect(steep.spanEfficiency / flat.spanEfficiency).toBeGreaterThan(1.04);
  expect(steep.spanEfficiency / flat.spanEfficiency).toBeLessThan(1.06);
});
