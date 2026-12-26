/**
 * Golden fixture parity tests against upstream NeuralFoil v0.4.3 ``small``.
 *
 * Adapted from upstream NeuralFoil v0.4.3 (https://github.com/peterdsharpe/NeuralFoil,
 * commit 8c6a6ed31d0c0cf5e20ea82e0ca624cea593e81c, MIT License, Copyright (c) 2023 Peter Sharpe):
 * - tests/inference/test_golden_fixtures.py
 * - tests/fixtures/generate.py
 * - tests/fixtures/golden.npz (outputs/small/*)
 *
 * Fixture regenerated offline via ./fixtures/generate_oracle.py.
 * See ../LICENSE.txt.
 */

import { describe, expect, it } from "vitest";
import fixture from "./fixtures/upstream-v0.4.3-small.json";
import {
  expectPredictionClose,
  getSmallModel,
  kulfanToCoordinates,
} from "./helpers";

describe("NeuralFoil v0.4.3 small — upstream golden fixtures", () => {
  const small = getSmallModel();

  it("contains all 10 upstream golden cases for v0.4.3 small", () => {
    expect(fixture.meta.upstreamTag).toBe("v0.4.3");
    expect(fixture.meta.modelSize).toBe("small");
    expect(fixture.goldenCases).toHaveLength(10);
  });

  describe("matches upstream get_aero_from_coordinates (small) to near machine precision", () => {
    for (const [index, entry] of fixture.goldenCases.entries()) {
      it(`case ${index} (${entry.label})`, () => {
        const coords = kulfanToCoordinates(entry.kulfan, 200);
        const actual = small(coords)(entry.condition);
        expectPredictionClose(actual, entry.coordinates200Oracle, {
          rtol: 1e-10,
          atol: 1e-12,
          context: `golden[${index}:${entry.label}] (coordinates)`,
        });
      });
    }
  });

  describe("matches upstream golden.npz Kulfan-parameter oracle within coordinate-fit tolerance", () => {
    for (const [index, entry] of fixture.goldenCases.entries()) {
      it(`case ${index} (${entry.label})`, () => {
        const coords = kulfanToCoordinates(entry.kulfan, 200);
        const actual = small(coords)(entry.condition);
        // Fitting 200 pts/side back to Kulfan weights introduces ~1e-6..3e-5 discrepancy vs exact weights
        expectPredictionClose(actual, entry.kulfanOracle, {
          rtol: 5e-5,
          atol: 2e-5,
          context: `golden[${index}:${entry.label}] (kulfan golden.npz)`,
        });
      });
    }
  });
});
