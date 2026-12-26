/**
 * Shared helpers for NeuralFoil v0.4.3 TypeScript tests.
 *
 * Adapted from upstream NeuralFoil v0.4.3 (https://github.com/peterdsharpe/NeuralFoil,
 * commit 8c6a6ed31d0c0cf5e20ea82e0ca624cea593e81c, MIT License, Copyright (c) 2023 Peter Sharpe).
 * See ../LICENSE.txt.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect } from "vitest";
import { loadSmall, type Condition } from "../src/neuralfoil";

export type Coordinates = Parameters<ReturnType<typeof loadSmall>>[0];
export type Prediction = ReturnType<ReturnType<ReturnType<typeof loadSmall>>>;

export interface KulfanParameters {
  upperWeights: readonly number[];
  lowerWeights: readonly number[];
  leadingEdgeWeight: number;
  teThickness: number;
}

/** Upstream tests/fixtures/common.py::CAMBERED_KULFAN */
export const CAMBERED_KULFAN: KulfanParameters = {
  upperWeights: [0.2, 0.25, 0.2, 0.27, 0.2, 0.25, 0.2, 0.2],
  lowerWeights: [-0.1, -0.05, -0.1, 0.0, 0.05, 0.05, 0.1, 0.1],
  leadingEdgeWeight: 0.15,
  teThickness: 0.002,
};

/** Upstream tests/inference/test_invariants.py symmetric airfoil */
export const SYMMETRIC_WEIGHTS = [0.15, 0.2, 0.15, 0.2, 0.15, 0.2, 0.15, 0.15];

export const SYMMETRIC_KULFAN: KulfanParameters = {
  upperWeights: SYMMETRIC_WEIGHTS,
  lowerWeights: SYMMETRIC_WEIGHTS.map((w) => -w),
  leadingEdgeWeight: 0.0,
  teThickness: 0.002,
};

export const SCALAR_OUTPUT_KEYS = [
  "cl",
  "cd",
  "cm",
  "confidence",
  "upperTransition",
  "lowerTransition",
] as const;

export type ScalarKey = (typeof SCALAR_OUTPUT_KEYS)[number];

const MODEL_PATH = resolve(__dirname, "../small-0.4.3.bin");

let cachedBytes: ArrayBuffer | null = null;
let cachedModel: ReturnType<typeof loadSmall> | null = null;

export function readModelBytes(): ArrayBuffer {
  if (!cachedBytes) {
    const buf = readFileSync(MODEL_PATH);
    cachedBytes = buf.buffer.slice(
      buf.byteOffset,
      buf.byteOffset + buf.byteLength,
    );
  }
  return cachedBytes;
}

export function getSmallModel(): ReturnType<typeof loadSmall> {
  if (!cachedModel) {
    cachedModel = loadSmall(readModelBytes());
  }
  return cachedModel;
}

export function makeCondition(overrides: Partial<Condition> = {}): Condition {
  return {
    alphaDeg: 4.0,
    reynolds: 1e6,
    mach: 0.0,
    nCrit: 9.0,
    xtrUpper: 1.0,
    xtrLower: 1.0,
    ...overrides,
  };
}

/** Binomial coefficient C(n, k) for small non-negative integers. */
function comb(n: number, k: number): number {
  let result = 1;
  for (let i = 1; i <= k; i++) {
    result = (result * (n - k + i)) / i;
  }
  return result;
}

/** Cosine-spaced stations on [start, stop], matching AeroSandbox cosspace(). */
export function cosspace(start: number, stop: number, num: number): number[] {
  const mean = (stop + start) / 2;
  const amp = (stop - start) / 2;
  const out = new Array<number>(num);
  for (let i = 0; i < num; i++) {
    const theta = Math.PI * (1 - i / (num - 1));
    out[i] = mean + amp * Math.cos(theta);
  }
  out[0] = start;
  out[num - 1] = stop;
  return out;
}

/** Uniformly spaced stations on [start, stop]. */
export function linspace(start: number, stop: number, num: number): number[] {
  if (num === 1) return [start];
  const out = new Array<number>(num);
  const step = (stop - start) / (num - 1);
  for (let i = 0; i < num; i++) {
    out[i] = start + i * step;
  }
  out[0] = start;
  out[num - 1] = stop;
  return out;
}

/**
 * Generate nose-to-TE CST (Kulfan + LEM) airfoil coordinates.
 * Matches Brenda Kulfan's CST formulation used by NeuralFoil / AeroSandbox.
 */
export function kulfanToCoordinates(
  params: KulfanParameters,
  nPointsPerSide = 200,
  N1 = 0.5,
  N2 = 1.0,
): Coordinates {
  const x = cosspace(0, 1, nPointsPerSide);
  const evalSide = (weights: readonly number[], teSign: 1 | -1): number[] => {
    const order = weights.length - 1;
    const coeffs = weights.map((_, i) => comb(order, i));
    return x.map((xi) => {
      const classFn = xi ** N1 * (1 - xi) ** N2;
      let shape = 0;
      for (let i = 0; i <= order; i++) {
        shape +=
          weights[i] * coeffs[i] * xi ** i * (1 - xi) ** (order - i);
      }
      const te = (teSign * xi * params.teThickness) / 2;
      const lem =
        params.leadingEdgeWeight * xi * (1 - xi) ** (weights.length + 0.5);
      return classFn * shape + te + lem;
    });
  };
  return {
    upperX: x.slice(),
    upperY: evalSide(params.upperWeights, 1),
    lowerX: x.slice(),
    lowerY: evalSide(params.lowerWeights, -1),
  };
}

/** Mirror Kulfan parameters about the chordline (upstream test_invariants.py::mirror_kulfan). */
export function mirrorKulfan(params: KulfanParameters): KulfanParameters {
  return {
    upperWeights: params.lowerWeights.map((w) => -w),
    lowerWeights: params.upperWeights.map((w) => -w),
    leadingEdgeWeight: -params.leadingEdgeWeight,
    teThickness: params.teThickness,
  };
}

/** Mirror nose-to-TE coordinates about the x-axis (y -> -y, swapping upper and lower surfaces). */
export function mirrorCoordinates(coords: Coordinates): Coordinates {
  return {
    upperX: coords.lowerX.slice(),
    upperY: coords.lowerY.map((y) => -y),
    lowerX: coords.upperX.slice(),
    lowerY: coords.upperY.map((y) => -y),
  };
}

export function translateCoordinates(
  coords: Coordinates,
  dx: number,
  dy: number,
): Coordinates {
  return {
    upperX: coords.upperX.map((x) => x + dx),
    upperY: coords.upperY.map((y) => y + dy),
    lowerX: coords.lowerX.map((x) => x + dx),
    lowerY: coords.lowerY.map((y) => y + dy),
  };
}

/** Counter-clockwise rotation by angleDeg around (xCenter, yCenter). */
export function rotateCoordinates(
  coords: Coordinates,
  angleDeg: number,
  xCenter = 0,
  yCenter = 0,
): Coordinates {
  const rad = (angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const rot = (xs: number[], ys: number[]) => {
    const outX = new Array<number>(xs.length);
    const outY = new Array<number>(ys.length);
    for (let i = 0; i < xs.length; i++) {
      const rx = xs[i] - xCenter;
      const ry = ys[i] - yCenter;
      outX[i] = xCenter + rx * c - ry * s;
      outY[i] = yCenter + rx * s + ry * c;
    }
    return [outX, outY] as const;
  };
  const [upperX, upperY] = rot(coords.upperX, coords.upperY);
  const [lowerX, lowerY] = rot(coords.lowerX, coords.lowerY);
  return { upperX, upperY, lowerX, lowerY };
}

/** Uniformly scale coordinates about (xCenter, yCenter). */
export function scaleCoordinates(
  coords: Coordinates,
  factor: number,
  xCenter = 0,
  yCenter = 0,
): Coordinates {
  return {
    upperX: coords.upperX.map((x) => xCenter + factor * (x - xCenter)),
    upperY: coords.upperY.map((y) => yCenter + factor * (y - yCenter)),
    lowerX: coords.lowerX.map((x) => xCenter + factor * (x - xCenter)),
    lowerY: coords.lowerY.map((y) => yCenter + factor * (y - yCenter)),
  };
}

/** Linearly interpolate a monotonically increasing x-ordered surface onto target x stations. */
export function interpSurface(
  xs: readonly number[],
  ys: readonly number[],
  xTarget: readonly number[],
): number[] {
  return xTarget.map((xt) => {
    if (xt <= xs[0]) return ys[0];
    if (xt >= xs[xs.length - 1]) return ys[ys.length - 1];
    let lo = 0;
    let hi = xs.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] <= xt) lo = mid;
      else hi = mid;
    }
    const span = xs[hi] - xs[lo];
    const t = span === 0 ? 0 : (xt - xs[lo]) / span;
    return ys[lo] + t * (ys[hi] - ys[lo]);
  });
}

/** Resample nose-to-TE coordinates onto a given x-grid (preserving shared nose at x[0]). */
export function resampleCoordinates(
  coords: Coordinates,
  xGrid: readonly number[],
): Coordinates {
  const upperY = interpSurface(coords.upperX, coords.upperY, xGrid);
  const lowerY = interpSurface(coords.lowerX, coords.lowerY, xGrid);
  // Enforce shared nose point when resampling onto x[0] === 0
  const noseY = (upperY[0] + lowerY[0]) / 2;
  upperY[0] = noseY;
  lowerY[0] = noseY;
  return {
    upperX: xGrid.slice(),
    upperY,
    lowerX: xGrid.slice(),
    lowerY,
  };
}

/** NumPy assert_allclose equivalent: |actual - expected| <= atol + rtol * |expected|. */
export function expectAllClose(
  actual: number,
  expected: number,
  { rtol = 1e-7, atol = 0, label = "value" } = {},
): void {
  const diff = Math.abs(actual - expected);
  const tol = atol + rtol * Math.abs(expected);
  expect(
    diff,
    `${label}: actual=${actual}, expected=${expected}, diff=${diff}, tol=${tol}`,
  ).toBeLessThanOrEqual(tol);
}

export function expectPredictionClose(
  actual: Prediction,
  expected: Prediction,
  { rtol = 1e-7, atol = 0, context = "" } = {},
): void {
  const prefix = context ? `${context}.` : "";
  for (const key of SCALAR_OUTPUT_KEYS) {
    expectAllClose(actual[key], expected[key], {
      rtol,
      atol,
      label: `${prefix}${key}`,
    });
  }
}
