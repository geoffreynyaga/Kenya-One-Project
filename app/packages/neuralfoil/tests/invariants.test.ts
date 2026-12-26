/**
 * Physics invariants and scalar output contract tests.
 *
 * Adapted from upstream NeuralFoil v0.4.3 (https://github.com/peterdsharpe/NeuralFoil,
 * commit 8c6a6ed31d0c0cf5e20ea82e0ca624cea593e81c, MIT License, Copyright (c) 2023 Peter Sharpe):
 * - tests/inference/test_invariants.py:
 *     test_symmetric_airfoil_at_zero_alpha_is_exactly_zero,
 *     test_mirror_identity,
 *     test_output_contract
 * - tests/inference/test_spec.py:
 *     test_mach_is_even_under_airfoil_flip,
 *     test_fused_evaluation_clips_each_transition (observable clipping contract)
 *
 * See ../LICENSE.txt.
 */

import { describe, expect, it } from "vitest";
import fixture from "./fixtures/upstream-v0.4.3-small.json";
import {
  CAMBERED_KULFAN,
  SCALAR_OUTPUT_KEYS,
  SYMMETRIC_KULFAN,
  expectAllClose,
  getSmallModel,
  kulfanToCoordinates,
  linspace,
  makeCondition,
  mirrorCoordinates,
  mirrorKulfan,
} from "./helpers";

describe("NeuralFoil v0.4.3 small — physics invariants & output contract", () => {
  const small = getSmallModel();

  it("symmetric airfoil at alpha=0 gives zero CL, zero CM, and equal surface transitions", () => {
    // Upstream: test_invariants.py::test_symmetric_airfoil_at_zero_alpha_is_exactly_zero
    const predict = small(kulfanToCoordinates(SYMMETRIC_KULFAN, 200));

    // Exact upstream condition holds to < 1e-14
    const baseline = predict(makeCondition({ alphaDeg: 0.0, reynolds: 1e6 }));
    expect(Math.abs(baseline.cl)).toBeLessThan(1e-14);
    expect(Math.abs(baseline.cm)).toBeLessThan(1e-14);
    expectAllClose(baseline.upperTransition, baseline.lowerTransition, {
      rtol: 0,
      atol: 1e-14,
      label: "Re=1e6, M=0 transition symmetry",
    });

    // Across broader Re / Mach / nCrit conditions (coordinate fitting adds ~1e-15 weight noise)
    for (const [reynolds, mach, nCrit] of [
      [5e5, 0.3, 7.0],
      [5e6, 0.65, 11.0],
    ] as const) {
      const aero = predict(
        makeCondition({ alphaDeg: 0.0, reynolds, mach, nCrit }),
      );
      expect(Math.abs(aero.cl)).toBeLessThan(1e-13);
      expect(Math.abs(aero.cm)).toBeLessThan(1e-13);
      expectAllClose(aero.upperTransition, aero.lowerTransition, {
        rtol: 0,
        atol: 1e-13,
        label: `Re=${reynolds}, M=${mach} transition symmetry`,
      });
    }
  });

  it("symmetric NACA 0012 at alpha=0 gives zero CL, zero CM, and equal transitions", () => {
    const predict = small(fixture.airfoils.naca0012);
    const aero = predict(makeCondition({ alphaDeg: 0.0, reynolds: 1e6 }));
    expect(Math.abs(aero.cl)).toBeLessThan(1e-14);
    expect(Math.abs(aero.cm)).toBeLessThan(1e-14);
    expectAllClose(aero.upperTransition, aero.lowerTransition, {
      rtol: 0,
      atol: 1e-14,
      label: "naca0012 transition symmetry",
    });
  });

  it("mirror identity holds to machine precision across alpha sweep (Kulfan cambered airfoil)", () => {
    // Upstream: test_invariants.py::test_mirror_identity
    const alphas = linspace(-8, 12, 5);
    const predict = small(kulfanToCoordinates(CAMBERED_KULFAN, 200));
    const predictMirror = small(
      kulfanToCoordinates(mirrorKulfan(CAMBERED_KULFAN), 200),
    );

    for (const alphaDeg of alphas) {
      const aero = predict({
        alphaDeg,
        reynolds: 5e5,
        mach: 0.3,
        nCrit: 8.0,
        xtrUpper: 0.7,
        xtrLower: 0.4,
      });
      const aeroMirror = predictMirror({
        alphaDeg: -alphaDeg,
        reynolds: 5e5,
        mach: 0.3,
        nCrit: 8.0,
        xtrUpper: 0.4,
        xtrLower: 0.7,
      });

      const tol = { rtol: 0, atol: 1e-12 };
      expectAllClose(aeroMirror.cl, -aero.cl, { ...tol, label: `alpha=${alphaDeg} cl` });
      expectAllClose(aeroMirror.cm, -aero.cm, { ...tol, label: `alpha=${alphaDeg} cm` });
      expectAllClose(aeroMirror.cd, aero.cd, { ...tol, label: `alpha=${alphaDeg} cd` });
      expectAllClose(aeroMirror.confidence, aero.confidence, {
        ...tol,
        label: `alpha=${alphaDeg} confidence`,
      });
      expectAllClose(aeroMirror.upperTransition, aero.lowerTransition, {
        ...tol,
        label: `alpha=${alphaDeg} upperTransition`,
      });
      expectAllClose(aeroMirror.lowerTransition, aero.upperTransition, {
        ...tol,
        label: `alpha=${alphaDeg} lowerTransition`,
      });
    }
  });

  it("mirror identity holds on mirrored real-airfoil coordinates and preserves even Mach symmetry", () => {
    // Upstream: test_invariants.py::test_mirror_identity + test_spec.py::test_mach_is_even_under_airfoil_flip
    for (const name of ["naca4412", "e387"] as const) {
      const coords = fixture.airfoils[name];
      const predict = small(coords);
      const predictMirror = small(mirrorCoordinates(coords));

      for (const mach of [0.0, 0.3, 0.65, 0.85]) {
        const aero = predict({
          alphaDeg: 5.5,
          reynolds: 8e5,
          mach,
          nCrit: 9.0,
          xtrUpper: 0.8,
          xtrLower: 0.35,
        });
        const mirrored = predictMirror({
          alphaDeg: -5.5,
          reynolds: 8e5,
          mach,
          nCrit: 9.0,
          xtrUpper: 0.35,
          xtrLower: 0.8,
        });

        const tol = { rtol: 0, atol: 1e-12 };
        expectAllClose(mirrored.cl, -aero.cl, { ...tol, label: `${name} M=${mach} cl` });
        expectAllClose(mirrored.cm, -aero.cm, { ...tol, label: `${name} M=${mach} cm` });
        expectAllClose(mirrored.cd, aero.cd, { ...tol, label: `${name} M=${mach} cd` });
        expectAllClose(mirrored.confidence, aero.confidence, {
          ...tol,
          label: `${name} M=${mach} confidence`,
        });
        expectAllClose(mirrored.upperTransition, aero.lowerTransition, {
          ...tol,
          label: `${name} M=${mach} upperTransition`,
        });
        expectAllClose(mirrored.lowerTransition, aero.upperTransition, {
          ...tol,
          label: `${name} M=${mach} lowerTransition`,
        });
      }
    }
  });

  it("scalar output contract returns exact keys within physical bounds", () => {
    // Upstream: test_invariants.py::test_output_contract (scalar subset)
    const predict = small(kulfanToCoordinates(CAMBERED_KULFAN, 200));
    const aero = predict(makeCondition({ alphaDeg: 3.0, reynolds: 1e6 }));

    expect(Object.keys(aero).sort()).toEqual([...SCALAR_OUTPUT_KEYS].sort());
    for (const key of SCALAR_OUTPUT_KEYS) {
      expect(Number.isFinite(aero[key]), `${key} must be finite`).toBe(true);
    }
    expect(aero.confidence).toBeGreaterThanOrEqual(0);
    expect(aero.confidence).toBeLessThanOrEqual(1);
    expect(aero.cd).toBeGreaterThan(0);
    expect(aero.upperTransition).toBeGreaterThanOrEqual(0);
    expect(aero.upperTransition).toBeLessThanOrEqual(1);
    expect(aero.lowerTransition).toBeGreaterThanOrEqual(0);
    expect(aero.lowerTransition).toBeLessThanOrEqual(1);
  });

  it("reusable section closure is stateless and does not mutate inputs", () => {
    // Scalar analogue of upstream batch consistency tests (test_vectorized_matches_scalar_loop)
    const coords = kulfanToCoordinates(CAMBERED_KULFAN, 100);
    const snapshot = structuredClone(coords);
    const predict = small(coords);

    const conditions = [
      makeCondition({ alphaDeg: -10, reynolds: 5e4, mach: 0.0 }),
      makeCondition({ alphaDeg: -2, reynolds: 2e5, mach: 0.15 }),
      makeCondition({ alphaDeg: 3, reynolds: 1e6, mach: 0.3 }),
      makeCondition({ alphaDeg: 8, reynolds: 5e6, mach: 0.45 }),
      makeCondition({ alphaDeg: 15, reynolds: 2e7, mach: 0.6 }),
    ];

    const fromReused = conditions.map((cond) => {
      const condCopy = { ...cond };
      const out = predict(cond);
      expect(cond).toEqual(condCopy);
      return out;
    });

    // Reverse sweep on the same closure and fresh closures must match identically
    const fromFresh = [...conditions]
      .reverse()
      .map((cond) => small(coords)(cond))
      .reverse();

    expect(coords).toEqual(snapshot);
    for (let i = 0; i < conditions.length; i++) {
      expect(fromReused[i]).toEqual(fromFresh[i]);
    }
  });

  it("transitions are clipped to [0, 1] even under extreme conditions", () => {
    // Observable contract corresponding to test_spec.py::test_fused_evaluation_clips_each_transition
    const predict = small(kulfanToCoordinates(CAMBERED_KULFAN, 100));
    const alphas = [-180, -90, -25, -5, 0, 5, 25, 90, 180];
    for (const alphaDeg of alphas) {
      for (const xtr of [0.0, 0.05, 1.0]) {
        const aero = predict(
          makeCondition({
            alphaDeg,
            reynolds: 1e6,
            xtrUpper: xtr,
            xtrLower: xtr,
          }),
        );
        expect(aero.upperTransition).toBeGreaterThanOrEqual(0);
        expect(aero.upperTransition).toBeLessThanOrEqual(1);
        expect(aero.lowerTransition).toBeGreaterThanOrEqual(0);
        expect(aero.lowerTransition).toBeLessThanOrEqual(1);
      }
    }
  });
});
