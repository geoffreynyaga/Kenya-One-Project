/**
 * Geometry fitting, frame invariance, paneling sensitivity, and malformed coordinate tests.
 *
 * Adapted from upstream NeuralFoil v0.4.3 (https://github.com/peterdsharpe/NeuralFoil,
 * commit 8c6a6ed31d0c0cf5e20ea82e0ca624cea593e81c, MIT License, Copyright (c) 2023 Peter Sharpe):
 * - tests/inference/test_entry_points.py:
 *     test_moment_does_not_depend_on_the_drawing_axes_or_units,
 *     test_every_entry_point_passes_on_every_condition,
 *     test_leading_edge_can_lie_between_two_points,
 *     test_points_from_kulfan_parameters_give_them_back,
 *     test_few_points_that_crowd_at_the_nose,
 *     test_leading_edge_at_a_corner,
 *     test_kulfan_airfoil_with_other_exponents,
 *     test_fit_matches_aerosandbox,
 *     test_coordinates_of_wrong_shape_raise (adapted to separate upper/lower nose-to-TE contract)
 *
 * See ../LICENSE.txt.
 */

import { describe, expect, it } from "vitest";
import fixture from "./fixtures/upstream-v0.4.3-small.json";
import {
  CAMBERED_KULFAN,
  type Coordinates,
  cosspace,
  expectAllClose,
  expectPredictionClose,
  getSmallModel,
  kulfanToCoordinates,
  linspace,
  makeCondition,
  resampleCoordinates,
  rotateCoordinates,
  scaleCoordinates,
  translateCoordinates,
} from "./helpers";

const ALPHA = 4.0;
const RE = 2e6;
const MACH = 0.4;

describe("NeuralFoil v0.4.3 small — geometry fitting & coordinate invariance", () => {
  const small = getSmallModel();

  describe("named airfoil parity against upstream get_aero_from_coordinates (small)", () => {
    const names = [
      "naca4412",
      "naca0012",
      "naca2412",
      "s1223",
      "e387",
      "clarky",
      "atr72sm",
    ] as const;

    for (const name of names) {
      it(`matches upstream scalar outputs for ${name}`, () => {
        const actual = small(fixture.airfoils[name])(
          makeCondition({ alphaDeg: ALPHA, reynolds: RE, mach: MACH }),
        );
        expectPredictionClose(actual, fixture.airfoilOracles[name], {
          rtol: 1e-10,
          atol: 1e-12,
          context: name,
        });
      });
    }
  });

  it("moment and lift do not depend on drawing axes, rotation, or scale about (0.25, 0)", () => {
    // Upstream: test_entry_points.py::test_moment_does_not_depend_on_the_drawing_axes_or_units
    const offset = translateCoordinates(fixture.airfoils.naca4412, 0.3, 0.5);
    const base = small(offset)(makeCondition({ alphaDeg: ALPHA, reynolds: RE }));

    const turned = rotateCoordinates(offset, 25, 0.25, 0);
    const enlarged = scaleCoordinates(offset, 3, 0.25, 0);

    const fromTurned = small(turned)(
      makeCondition({ alphaDeg: ALPHA + 25, reynolds: RE }),
    );
    // Re is per unit length in coordinates, so 3x chord requires Re / 3
    const fromEnlarged = small(enlarged)(
      makeCondition({ alphaDeg: ALPHA, reynolds: RE / 3 }),
    );

    for (const [label, other] of [
      ["rotated +25 deg", fromTurned],
      ["scaled 3x", fromEnlarged],
    ] as const) {
      expectAllClose(other.cl, base.cl, { rtol: 1e-6, label: `${label} cl` });
      expectAllClose(other.cd, base.cd, { rtol: 1e-6, label: `${label} cd` });
      expectAllClose(other.cm, base.cm, { rtol: 1e-6, label: `${label} cm` });
      expectAllClose(other.confidence, base.confidence, {
        rtol: 1e-6,
        label: `${label} confidence`,
      });
    }
  });

  it("scaled and rotated airfoil passes every flow condition and matches upstream", () => {
    // Upstream: test_entry_points.py::test_every_entry_point_passes_on_every_condition
    const drawn = scaleCoordinates(
      rotateCoordinates(fixture.airfoils.naca4412, -3, 0, 0),
      2,
      0,
      0,
    );
    const cond = {
      alphaDeg: ALPHA,
      reynolds: RE,
      mach: 0.5,
      nCrit: 5.0,
      xtrUpper: 0.3,
      xtrLower: 0.2,
    };
    const actual = small(drawn)(cond);
    expectPredictionClose(actual, fixture.drawnNaca4412Oracle, {
      rtol: 1e-10,
      atol: 1e-12,
      context: "drawn naca4412 vs upstream",
    });

    // Also verify equivalence with the unscaled, unrotated airfoil at adjusted alpha & Re
    // Rotating airfoil by -3 deg CCW pitches nose down by 3 deg, equivalent to alpha + 3 deg;
    // scaling chord by 2x doubles chord Reynolds number.
    const unitExpected = small(fixture.airfoils.naca4412)({
      ...cond,
      alphaDeg: ALPHA + 3,
      reynolds: RE * 2,
    });
    expectAllClose(actual.cl, unitExpected.cl, { rtol: 1e-6, label: "cl" });
    expectAllClose(actual.cd, unitExpected.cd, { rtol: 1e-6, label: "cd" });
    expectAllClose(actual.upperTransition, unitExpected.upperTransition, {
      rtol: 1e-6,
      atol: 1e-6,
      label: "upperTransition",
    });
    expectAllClose(actual.lowerTransition, unitExpected.lowerTransition, {
      rtol: 1e-6,
      atol: 1e-6,
      label: "lowerTransition",
    });
  });

  it("leading edge can lie between two sampled points without degrading predictions", () => {
    // Upstream: test_entry_points.py::test_leading_edge_can_lie_between_two_points
    const dense = kulfanToCoordinates(fixture.e387Kulfan, 1000);
    // Reconstruct the closed loop TE -> upper -> LE -> lower -> TE (1999 pts)
    const loopX = [...dense.upperX.slice().reverse(), ...dense.lowerX.slice(1)];
    const loopY = [...dense.upperY.slice().reverse(), ...dense.lowerY.slice(1)];
    const n = loopX.length;

    const cond = makeCondition({ alphaDeg: ALPHA, reynolds: RE, mach: MACH });
    const expected = small(dense)(cond);

    for (const start of [0, 10, 20, 30]) {
      const idxSet = new Set<number>([0, n - 1]);
      for (let i = start; i < n; i += 40) idxSet.add(i);
      const indices = [...idxSet].sort((a, b) => a - b);

      const subX = indices.map((i) => loopX[i]);
      const subY = indices.map((i) => loopY[i]);
      const teX = (subX[0] + subX[subX.length - 1]) / 2;
      const teY = (subY[0] + subY[subY.length - 1]) / 2;

      // Split at the interior point farthest from TE to supply nose-to-TE upper/lower arrays
      let split = 1;
      let maxD2 = -1;
      for (let i = 1; i < subX.length - 1; i++) {
        const d2 = (subX[i] - teX) ** 2 + (subY[i] - teY) ** 2;
        if (d2 > maxD2) {
          maxD2 = d2;
          split = i;
        }
      }
      const subCoords: Coordinates = {
        upperX: subX.slice(0, split + 1).reverse(),
        upperY: subY.slice(0, split + 1).reverse(),
        lowerX: subX.slice(split),
        lowerY: subY.slice(split),
      };

      const actual = small(subCoords)(cond);
      expectAllClose(actual.cl, expected.cl, {
        rtol: 1e-2,
        atol: 5e-3,
        label: `e387 start=${start} cl`,
      });
      expectAllClose(actual.cd, expected.cd, {
        rtol: 2e-2,
        atol: 5e-4,
        label: `e387 start=${start} cd`,
      });
      expectAllClose(actual.cm, expected.cm, {
        rtol: 1e-2,
        atol: 5e-3,
        label: `e387 start=${start} cm`,
      });
    }
  });

  it.each([20, 200])(
    "points sampled from asymmetric-nose Kulfan parameters recover the Kulfan oracle (n=%i/side)",
    (nPointsPerSide) => {
      // Upstream: test_entry_points.py::test_points_from_kulfan_parameters_give_them_back
      const kp = {
        upperWeights: linspace(0.3, 0.2, 8),
        lowerWeights: linspace(-0.1, 0.05, 8),
        leadingEdgeWeight: 0.1,
        teThickness: 0.002,
      };
      const coords = kulfanToCoordinates(kp, nPointsPerSide);
      const actual = small(coords)(
        makeCondition({ alphaDeg: ALPHA, reynolds: RE, mach: 0.3 }),
      );
      const tol =
        nPointsPerSide >= 200
          ? { rtol: 1e-4, atol: 1e-5 }
          : { rtol: 5e-3, atol: 2e-3 };
      expectPredictionClose(actual, fixture.kulfanRoundtripOracle, {
        ...tol,
        context: `kulfan roundtrip n=${nPointsPerSide}`,
      });
    },
  );

  it.each(["clarky", "e387", "naca4412"] as const)(
    "few points crowded at the nose (%s, 12 pts/side) do not oscillate",
    (name) => {
      // Upstream: test_entry_points.py::test_few_points_that_crowd_at_the_nose
      // Adapted from 10 to 12 pts/side to respect TS fit.ts minimum of 12 points per side.
      const xCrowded = linspace(0, 1, 12).map((t) => t * t);
      const dense = fixture.airfoils[name];
      const crowded = resampleCoordinates(dense, xCrowded);

      const cond = makeCondition({ alphaDeg: ALPHA, reynolds: RE, mach: MACH });
      const expected = small(dense)(cond);
      const actual = small(crowded)(cond);

      expectAllClose(actual.cl, expected.cl, {
        rtol: 0.05,
        atol: 0.05,
        label: `${name} crowded cl`,
      });
      expectAllClose(actual.cd, expected.cd, {
        rtol: 0.15,
        atol: 1e-3,
        label: `${name} crowded cd`,
      });
      expectAllClose(actual.cm, expected.cm, {
        rtol: 0.1,
        atol: 0.02,
        label: `${name} crowded cm`,
      });
    },
  );

  it.each([12, 20])(
    "leading edge at a sharp corner succeeds and matches upstream (n_lower=%i)",
    (nLower) => {
      // Upstream: test_entry_points.py::test_leading_edge_at_a_corner
      // Adapted to nLower >= 12 (TS fit.ts enforces min(upper, lower) >= 12).
      const upperX = linspace(0, 1, 30);
      const upperY = upperX.map((x) => 0.4 * x * (1 - x));
      const lowerX = linspace(0, 1, nLower);
      const lowerY = lowerX.map(() => 0);

      const actual = small({ upperX, upperY, lowerX, lowerY })(
        makeCondition({ alphaDeg: ALPHA, reynolds: RE }),
      );
      expectPredictionClose(
        actual,
        fixture.cornerOracles[String(nLower) as "12" | "20"],
        {
          rtol: 1e-10,
          atol: 1e-12,
          context: `corner nLower=${nLower}`,
        },
      );
    },
  );

  it("refits a Kulfan airfoil generated with non-standard exponent N1=1.0 and matches upstream", () => {
    // Upstream: test_entry_points.py::test_kulfan_airfoil_with_other_exponents
    const coords = kulfanToCoordinates(CAMBERED_KULFAN, 100, 1.0, 1.0);
    const actual = small(coords)(
      makeCondition({ alphaDeg: ALPHA, reynolds: RE }),
    );
    expectPredictionClose(actual, fixture.nonStandardN1Oracle, {
      rtol: 1e-10,
      atol: 1e-12,
      context: "non-standard N1=1.0",
    });
  });

  describe("resampling sensitivity matches dense airfoil reference", () => {
    // Upstream: test_entry_points.py::test_fit_matches_aerosandbox
    // Adapted lower bound from 10 to 12 pts/side to satisfy TS fit.ts minimum length guard.
    const names = ["naca4412", "e387", "s1223", "naca0012"] as const;
    const panelCounts = ["12", "30"] as const;

    for (const name of names) {
      for (const panelKey of panelCounts) {
        it(`${name} repaneled to ${panelKey} pts/side matches native reference and upstream`, () => {
          const entry = fixture.repanelCases[name];
          const panelCase = entry.panels[panelKey];
          const cond = makeCondition({
            alphaDeg: ALPHA,
            reynolds: RE,
            mach: 0.0,
          });
          const actual = small(panelCase.coords)(cond);

          // Tight parity against upstream Python on the exact same repaneled coordinates
          expectPredictionClose(actual, panelCase.oracle, {
            rtol: 1e-10,
            atol: 1e-12,
            context: `${name} n=${panelKey} vs upstream`,
          });

          // Upstream test_fit_matches_aerosandbox tolerances against native airfoil
          expectAllClose(actual.cl, entry.nativeOracle.cl, {
            rtol: 0,
            atol: 0.05,
            label: `${name} n=${panelKey} cl vs native`,
          });
          expectAllClose(actual.cd, entry.nativeOracle.cd, {
            rtol: 0.15,
            atol: 0,
            label: `${name} n=${panelKey} cd vs native`,
          });
        });
      }

      it(`${name} resampled to 100 pts/side matches native reference`, () => {
        const dense = fixture.airfoils[name];
        const resampled = resampleCoordinates(dense, cosspace(0, 1, 100));
        const cond = makeCondition({
          alphaDeg: ALPHA,
          reynolds: RE,
          mach: 0.0,
        });
        const actual = small(resampled)(cond);
        const nativeOracle = fixture.repanelCases[name].nativeOracle;
        expectAllClose(actual.cl, nativeOracle.cl, {
          rtol: 0,
          atol: 0.05,
          label: `${name} n=100 cl vs native`,
        });
        expectAllClose(actual.cd, nativeOracle.cd, {
          rtol: 0.15,
          atol: 0,
          label: `${name} n=100 cd vs native`,
        });
      });
    }
  });

  it("accepts an open blunt trailing edge", () => {
    // Upstream: test_entry_points.py::test_points_that_do_not_go_around_the_airfoil_raise (blunt TE case)
    const blunt = kulfanToCoordinates(
      { ...CAMBERED_KULFAN, teThickness: 0.02 },
      60,
    );
    const aero = small(blunt)(makeCondition({ alphaDeg: ALPHA, reynolds: RE }));
    expect(Number.isFinite(aero.cl)).toBe(true);
    expect(aero.cd).toBeGreaterThan(0);
    expect(aero.confidence).toBeGreaterThanOrEqual(0);
    expect(aero.confidence).toBeLessThanOrEqual(1);
  });

  describe("malformed coordinates are rejected", () => {
    // Adapted from upstream test_entry_points.py::test_coordinates_of_wrong_shape_raise
    // and test_points_that_do_not_go_around_the_airfoil_raise
    const valid = kulfanToCoordinates(CAMBERED_KULFAN, 20);

    it.each([0, 2, 11])(
      "rejects fewer than 12 points per side (n=%i)",
      (n) => {
        const x = n === 0 ? [] : linspace(0, 1, n);
        const y = x.map(() => 0);
        expect(() =>
          small({ upperX: x, upperY: y, lowerX: x, lowerY: y }),
        ).toThrow("Invalid NACA coordinates");
      },
    );

    it("rejects fewer than 12 points on only the lower side", () => {
      expect(() =>
        small({
          upperX: valid.upperX,
          upperY: valid.upperY,
          lowerX: valid.lowerX.slice(0, 11),
          lowerY: valid.lowerY.slice(0, 11),
        }),
      ).toThrow("Invalid NACA coordinates");
    });

    it("rejects mismatched upperX / upperY lengths", () => {
      expect(() =>
        small({
          ...valid,
          upperY: valid.upperY.slice(0, -1),
        }),
      ).toThrow("Invalid NACA coordinates");
    });

    it("rejects mismatched lowerX / lowerY lengths", () => {
      expect(() =>
        small({
          ...valid,
          lowerY: valid.lowerY.slice(0, -1),
        }),
      ).toThrow("Invalid NACA coordinates");
    });

    it.each([
      ["upperX NaN", { upperX: valid.upperX.map((v, i) => (i === 5 ? Number.NaN : v)) }],
      ["upperY Infinity", { upperY: valid.upperY.map((v, i) => (i === 5 ? Number.POSITIVE_INFINITY : v)) }],
      ["lowerX -Infinity", { lowerX: valid.lowerX.map((v, i) => (i === 5 ? Number.NEGATIVE_INFINITY : v)) }],
      ["lowerY NaN", { lowerY: valid.lowerY.map((v, i) => (i === 5 ? Number.NaN : v)) }],
    ])("rejects non-finite coordinate (%s)", (_label, patch) => {
      expect(() => small({ ...valid, ...patch })).toThrow(
        "Invalid NACA coordinates",
      );
    });

    it("rejects degenerate zero-area coordinates", () => {
      const zeros = Array.from({ length: 15 }, () => 0);
      expect(() =>
        small({ upperX: zeros, upperY: zeros, lowerX: zeros, lowerY: zeros }),
      ).toThrow("Invalid NACA coordinates");
    });

    it("rejects surfaces that do not share the leading-edge point", () => {
      expect(() =>
        small({
          ...valid,
          lowerX: valid.lowerX.map((x, i) => (i === 0 ? x + 0.01 : x)),
        }),
      ).toThrow("Invalid NACA coordinates");
    });

    it("rejects swapped upper and lower surfaces (negative enclosed area)", () => {
      expect(() =>
        small({
          upperX: valid.lowerX,
          upperY: valid.lowerY,
          lowerX: valid.upperX,
          lowerY: valid.upperY,
        }),
      ).toThrow("Invalid NACA coordinates");
    });

    it("rejects an outline missing a piece near the trailing edge", () => {
      // Upstream: test_entry_points.py::test_points_that_do_not_go_around_the_airfoil_raise
      const dense = fixture.airfoils.naca4412;
      const keep = dense.upperX
        .map((x, i) => ({ x, y: dense.upperY[i] }))
        .filter((p) => p.x < 0.95);
      expect(() =>
        small({
          upperX: keep.map((p) => p.x),
          upperY: keep.map((p) => p.y),
          lowerX: dense.lowerX,
          lowerY: dense.lowerY,
        }),
      ).toThrow("Invalid NACA coordinates");
    });

    it("rejects coordinates running backwards (TE to nose instead of nose to TE)", () => {
      expect(() =>
        small({
          upperX: valid.upperX.slice().reverse(),
          upperY: valid.upperY.slice().reverse(),
          lowerX: valid.lowerX.slice().reverse(),
          lowerY: valid.lowerY.slice().reverse(),
        }),
      ).toThrow("Invalid NACA coordinates");
    });
  });
});
