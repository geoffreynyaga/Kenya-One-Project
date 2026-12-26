/**
 * Out-of-distribution robustness, Mach confidence decay, physical limits, and binary validation tests.
 *
 * Adapted from upstream NeuralFoil v0.4.3 (https://github.com/peterdsharpe/NeuralFoil,
 * commit 8c6a6ed31d0c0cf5e20ea82e0ca624cea593e81c, MIT License, Copyright (c) 2023 Peter Sharpe):
 * - tests/inference/test_robustness.py:
 *     test_always_returns_an_answer,
 *     test_confidence_falls_beyond_the_mach_numbers_of_the_training_data,
 *     test_values_beyond_physical_limits_count_as_the_limit (adapted for TS validation contract),
 *     test_invalid_model_size_raises (adapted to binary artifact header/length checks)
 * - tests/inference/test_encode_decode.py:
 *     test_confidence_does_not_change_up_to_the_largest_mach_number_of_the_training_data
 *
 * See ../LICENSE.txt.
 */

import { describe, expect, it } from "vitest";
import { loadSmall } from "../src/neuralfoil";
import fixture from "./fixtures/upstream-v0.4.3-small.json";
import {
  CAMBERED_KULFAN,
  SCALAR_OUTPUT_KEYS,
  expectAllClose,
  expectPredictionClose,
  getSmallModel,
  kulfanToCoordinates,
  linspace,
  makeCondition,
  readModelBytes,
} from "./helpers";

describe("NeuralFoil v0.4.3 small — robustness, limits, and artifact validation", () => {
  const small = getSmallModel();
  const camberedCoords = kulfanToCoordinates(CAMBERED_KULFAN, 100);
  const predictCambered = small(camberedCoords);

  describe("always returns a finite, physically bounded answer far out of distribution", () => {
    // Upstream: test_robustness.py::test_always_returns_an_answer
    for (const entry of fixture.oodGrid) {
      it(`alpha=${entry.alphaDeg} deg, Re=${entry.reynolds}, mach=${entry.mach}`, () => {
        const aero = predictCambered(
          makeCondition({
            alphaDeg: entry.alphaDeg,
            reynolds: entry.reynolds,
            mach: entry.mach,
          }),
        );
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

        expectPredictionClose(aero, entry.oracle, {
          rtol: 1e-10,
          atol: 1e-12,
          context: `OOD alpha=${entry.alphaDeg} Re=${entry.reynolds}`,
        });
      });
    }
  });

  it("confidence falls below 0.02 beyond the Mach numbers of the training data", () => {
    // Upstream: test_robustness.py::test_confidence_falls_beyond_the_mach_numbers_of_the_training_data
    const alphas = linspace(-10, 10, 11);
    const machs = [1.2, 2.0, 3.0];
    const airfoilNames = ["naca2412", "atr72sm", "e387"] as const;

    for (const name of airfoilNames) {
      const predict = small(fixture.airfoils[name]);
      for (const mach of machs) {
        for (const alphaDeg of alphas) {
          const aero = predict(
            makeCondition({ alphaDeg, reynolds: 1e5, mach }),
          );
          expect(
            aero.confidence,
            `${name} alpha=${alphaDeg} M=${mach} confidence=${aero.confidence}`,
          ).toBeLessThan(0.02);
        }
      }
    }
  });

  it("matches upstream Mach sweep and applies post-0.7 confidence decay", () => {
    // Upstream: test_encode_decode.py + test_robustness.py Mach decay behavior
    const confidences: Record<number, number> = {};
    for (const entry of fixture.machSweep) {
      const aero = predictCambered(
        makeCondition({ alphaDeg: 3.0, reynolds: 1e6, mach: entry.mach }),
      );
      expectPredictionClose(aero, entry.oracle, {
        rtol: 1e-10,
        atol: 1e-12,
        context: `mach=${entry.mach}`,
      });
      confidences[entry.mach] = aero.confidence;
    }

    // Confidence decays sharply above the 0.7 training-Mach cutoff
    expect(confidences[0.7]).toBeGreaterThan(0.5);
    expect(confidences[0.93]).toBeLessThan(confidences[0.7]);
    expect(confidences[1.2]).toBeLessThan(0.02);
    expect(confidences[2.0]).toBeLessThan(1e-10);
  });

  describe("physical limits and strict flow-condition validation", () => {
    // Upstream clamps TE_thickness < 0 to 0 in both fit and inference; TS does the same.
    it("negative trailing-edge thickness (crossed TE) projects to closed-TE fit matching upstream", () => {
      const crossed = kulfanToCoordinates(
        { ...CAMBERED_KULFAN, teThickness: -0.001 },
        150,
      );
      const cond = makeCondition({ alphaDeg: 3.0, reynolds: 1e6, mach: 0.0 });
      const actual = small(crossed)(cond);
      expectPredictionClose(actual, fixture.crossedTeOracle, {
        rtol: 1e-10,
        atol: 1e-12,
        context: "crossed TE (TE_thickness=-0.001)",
      });
    });

    it("accepts exact boundary values (mach=0, nCrit=0, xtr in {0, 1}) and matches upstream", () => {
      for (const entry of fixture.boundaryConditions) {
        const aero = predictCambered({
          alphaDeg: entry.alphaDeg,
          reynolds: entry.reynolds,
          mach: entry.mach,
          nCrit: entry.nCrit,
          xtrUpper: entry.xtrUpper,
          xtrLower: entry.xtrLower,
        });
        expectPredictionClose(aero, entry.oracle, {
          rtol: 1e-10,
          atol: 1e-12,
          context: entry.label,
        });
      }
    });

    // Note: Unlike upstream Python (which clamps negative n_crit and out-of-[0,1] xtr),
    // the TypeScript port intentionally throws "Invalid flow condition" on out-of-range inputs.
    it.each([
      ["reynolds = 0", { reynolds: 0 }],
      ["reynolds < 0", { reynolds: -1e5 }],
      ["mach < 0", { mach: -0.01 }],
      ["nCrit < 0", { nCrit: -5.0 }],
      ["xtrUpper > 1", { xtrUpper: 2.0 }],
      ["xtrUpper < 0", { xtrUpper: -0.1 }],
      ["xtrLower < 0", { xtrLower: -0.5 }],
      ["xtrLower > 1", { xtrLower: 1.01 }],
      ["alphaDeg = NaN", { alphaDeg: Number.NaN }],
      ["reynolds = Infinity", { reynolds: Number.POSITIVE_INFINITY }],
      ["mach = NaN", { mach: Number.NaN }],
      ["nCrit = Infinity", { nCrit: Number.POSITIVE_INFINITY }],
      ["xtrUpper = NaN", { xtrUpper: Number.NaN }],
      ["xtrLower = -Infinity", { xtrLower: Number.NEGATIVE_INFINITY }],
    ])("rejects invalid flow condition: %s", (_label, overrides) => {
      expect(() => predictCambered(makeCondition(overrides))).toThrow(
        "Invalid flow condition",
      );
    });
  });

  describe("binary model artifact validation (loadSmall)", () => {
    it("rejects wrong magic header", () => {
      const bad = readModelBytes().slice(0);
      new Uint8Array(bad)[0] = 0x58; // 'X' instead of 'N'
      expect(() => loadSmall(bad)).toThrow("Wrong model");
    });

    it("rejects empty buffer", () => {
      expect(() => loadSmall(new ArrayBuffer(0))).toThrow("Wrong model");
    });

    it("rejects truncated model buffer", () => {
      const valid = readModelBytes();
      const truncated = valid.slice(0, valid.byteLength - 8);
      expect(() => loadSmall(truncated)).toThrow("Unexpected model length");
    });

    it("rejects oversized model buffer with trailing bytes", () => {
      const valid = readModelBytes();
      const oversized = new ArrayBuffer(valid.byteLength + 8);
      new Uint8Array(oversized).set(new Uint8Array(valid));
      expect(() => loadSmall(oversized)).toThrow("Unexpected model length");
    });

    it("rejects model buffer containing non-finite parameters", () => {
      const corrupted = readModelBytes().slice(0);
      new DataView(corrupted).setFloat64(8, Number.NaN, true);
      expect(() => loadSmall(corrupted)).toThrow("Invalid model");
    });
  });
});
