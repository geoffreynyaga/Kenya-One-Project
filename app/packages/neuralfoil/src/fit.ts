/**
 * Kulfan (CST) shape fit, ported from NeuralFoil 0.4.3.
 * Copyright (c) 2023 Peter Sharpe. MIT License, see LICENSE.txt.
 *
 * @see https://github.com/peterdsharpe/NeuralFoil/blob/8c6a6ed31d0c0cf5e20ea82e0ca624cea593e81c/neuralfoil/_geometry.py
 */

/**
 * Both surfaces of a section, each ordered from leading to trailing edge.
 * They share their first point. The trailing edge can be open or closed.
 */
export type Coordinates = {
  upperX: number[];
  upperY: number[];
  lowerX: number[];
  lowerY: number[];
};

/** A unit-chord shape, and where it lies in the coordinates it was fitted to. */
export interface Fit {
  /** Eight upper weights, eight lower weights, leading-edge weight, trailing-edge thickness. */
  shape: number[];
  xLE: number;
  yLE: number;
  chord: number;
  /** Chord line against the x-axis, positive nose up, in radians. */
  incidence: number;
}

const WEIGHTS_PER_SIDE = 8;
const PARAMETERS = 2 * WEIGHTS_PER_SIDE + 2;
const TE_THICKNESS = PARAMETERS - 1;
const BINOMIALS = [1, 7, 21, 35, 35, 21, 7, 1];

/** Together, 12 points per surface outnumber the 18 shape parameters. */
const MIN_POINTS_PER_SURFACE = 12;
/** Largest gap between the two leading-edge points, as a fraction of the chord. */
const NOSE_TOLERANCE = 1e-6;
/** Smallest enclosed area over chord squared. A 1% thick NACA section has 7e-3. */
const MIN_AREA = 1e-6;
const invalid = (reason: string) =>
  new Error(`Invalid NACA coordinates: ${reason}`);

const dot = (a: number[], b: number[]) =>
  a.reduce((sum, value, i) => sum + value * b[i], 0);
const subtract = (a: number[], b: number[]) => a.map((value, i) => value - b[i]);
const clamp = (value: number, max = 1) => Math.max(0, Math.min(max, value));

/** Join the surfaces into one path: upper trailing edge, nose, lower trailing edge. */
function outline({ upperX, upperY, lowerX, lowerY }: Coordinates): number[][] {
  if (![upperX, upperY, lowerX, lowerY].every(Array.isArray))
    throw invalid("each surface needs an x and a y array.");
  if (upperX.length !== upperY.length || lowerX.length !== lowerY.length)
    throw invalid("x and y must have the same number of points.");
  if (Math.min(upperX.length, lowerX.length) < MIN_POINTS_PER_SURFACE)
    throw invalid(`each surface needs at least ${MIN_POINTS_PER_SURFACE} points.`);
  if (![upperX, upperY, lowerX, lowerY].every((v) => [...v].every(Number.isFinite)))
    throw invalid("every value must be a finite number.");

  const upper = upperX.map((x, i) => [x, upperY[i]]);
  const lower = lowerX.map((x, i) => [x, lowerY[i]]);
  const points = [...upper.reverse(), ...lower.slice(1)];

  const nose = upper[upper.length - 1];
  const [xTE, yTE] = trailingEdge(points);
  const length = Math.hypot(xTE - nose[0], yTE - nose[1]);
  const gap = Math.hypot(lower[0][0] - nose[0], lower[0][1] - nose[1]);
  if (!(gap <= NOSE_TOLERANCE * length))
    throw invalid("both surfaces must start at the same leading-edge point.");

  // Coordinates relative to the nose keep the area exact for a section far from the origin.
  const area = points.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length];
    const cross =
      (x - nose[0]) * (nextY - nose[1]) - (nextX - nose[0]) * (y - nose[1]);
    return sum + cross / 2;
  }, 0);
  if (!(area > MIN_AREA * length ** 2))
    throw invalid("the upper surface must lie above the lower one, with some thickness.");
  return points;
}

function trailingEdge(points: number[][]): number[] {
  const last = points[points.length - 1];
  return points[0].map((value, i) => (value + last[i]) / 2);
}

/**
 * Factor the regularized normal equations, and return their solver.
 *
 * Upstream adds a ridge of 1e-4 (1e-8 when squared), then orthonormalizes by two Cholesky
 * factorizations that each add 1e-6. Their product is the inverse of (1 + 1e-6) G + 1e-12 I.
 */
function normalEquations(rows: number[][]) {
  const columns = rows[0].map((_, j) => rows.map((row) => row[j]));
  const L = columns.map(() => Array<number>(columns.length).fill(0));
  for (let i = 0; i < L.length; i++) {
    for (let j = 0; j <= i; j++) {
      const gram = dot(columns[i], columns[j]) + (i === j ? 1e-8 : 0);
      const pivot =
        (1 + 1e-6) * gram + (i === j ? 1e-12 : 0) - dot(L[i], L[j]);
      L[i][j] = i === j ? Math.sqrt(pivot) : pivot / L[j][j];
    }
  }
  return (b: number[]) => {
    const z = b.map(() => 0);
    for (let i = 0; i < b.length; i++) z[i] = (b[i] - dot(L[i], z)) / L[i][i];
    for (let i = b.length - 1; i >= 0; i--) {
      for (let j = i + 1; j < b.length; j++) z[i] -= L[j][i] * z[j];
      z[i] /= L[i][i];
    }
    return z;
  };
}

/** Height at x/c that a unit of each shape parameter adds. */
function shapeFunctions(x: number, isUpper: boolean): number[] {
  const degree = WEIGHTS_PER_SIDE - 1;
  const surface = BINOMIALS.map(
    (k, i) => k * x ** i * (1 - x) ** (degree - i) * Math.sqrt(x) * (1 - x),
  );
  const other = surface.map(() => 0);
  return [
    ...(isUpper ? surface : other),
    ...(isUpper ? other : surface),
    x * Math.max(0, 1 - x) ** (degree + 1.5),
    (isUpper ? x : -x) / 2,
  ];
}

/** Least-squares fit for one candidate leading edge. Points up to `lastUpper` are upper. */
function fitFrom(
  points: number[][],
  [xLE, yLE]: number[],
  lastUpper: number,
) {
  const [xTE, yTE] = trailingEdge(points);
  const chord = Math.hypot(xTE - xLE, yTE - yLE);
  const cos = (xTE - xLE) / chord;
  const sin = (yTE - yLE) / chord;
  const unit = points.map(([x, y]) => [
    ((x - xLE) * cos + (y - yLE) * sin) / chord,
    ((y - yLE) * cos - (x - xLE) * sin) / chord,
  ]);
  // The ends of an open trailing edge lie above each other, unless a piece is missing.
  const [xEnd, yEnd] = unit[0];
  if (Math.abs(xEnd - 1) > Math.max(0.01, 2 * Math.abs(yEnd)))
    throw invalid("both surfaces must end at the trailing edge.");

  const scale = Math.sqrt(points.length);
  const heights = unit.map(([, y]) => y / scale);
  const rows = unit.map(([x], i) =>
    shapeFunctions(clamp(x, 1.1), i <= lastUpper).map((value) => value / scale),
  );
  const solve = normalEquations(rows);
  const project = (y: number[]) =>
    solve(rows[0].map((_, j) => rows.reduce((sum, row, i) => sum + row[j] * y[i], 0)));
  const errorsOf = (weights: number[]) =>
    heights.map((height, i) => height - dot(rows[i], weights));

  // The second projection undoes most of the bias of the ridge toward small weights.
  const initial = project(heights);
  const correction = project(errorsOf(initial));
  const weights = initial.map((value, i) => value + correction[i]);
  const errors = errorsOf(weights);

  // A negative thickness means crossed surfaces: use the best fit with a closed trailing edge.
  if (weights[TE_THICKNESS] < 0) {
    const thickening = solve(weights.map((_, i) => Number(i === TE_THICKNESS)));
    const excess = weights[TE_THICKNESS] / thickening[TE_THICKNESS];
    thickening.forEach((value, i) => {
      weights[i] -= excess * value;
    });
  }
  return { errors, parameters: [...weights, xLE, yLE, chord, cos, sin] };
}

/**
 * Fit the shape parameters that the networks were trained on.
 *
 * @throws if the coordinates do not describe a section with its nose toward smaller x.
 */
export function fit(coordinates: Coordinates): Fit {
  const points = outline(coordinates);
  const n = points.length;

  // The leading edge is farthest from the trailing edge, and mostly between two points.
  // Follow parabolas through the farthest point and its neighbors to find it.
  const [xTE, yTE] = trailingEdge(points);
  const path = points.map(([x, y]) => [x, y, (x - xTE) ** 2 + (y - yTE) ** 2]);
  let nose = 1;
  for (let i = 2; i < n - 1; i++) if (path[i][2] > path[nose][2]) nose = i;
  const farthest = path[nose];
  const stepIn = subtract(farthest, path[nose - 1]);
  const stepOut = subtract(path[nose + 1], farthest);
  // The small term only matters for repeated points, which are zero apart.
  const lengthOf = ([x, y]: number[]) =>
    Math.sqrt(x * x + y * y + 1e-12 * farthest[2]);
  const a = lengthOf(stepIn);
  const b = lengthOf(stepOut);
  const before = stepIn.map((value) => value / a);
  const after = stepOut.map((value) => value / b);
  const bend = subtract(before, after);
  // A turn of over 120 degrees at one point is a corner, and that point is the tip.
  const cosineOfTurn = before[0] * after[0] + before[1] * after[1];
  const distance =
    ((before[2] * b + after[2] * a) / (2 * (bend[2] + 1e-30))) *
    clamp(2 + 2 * cosineOfTurn) ** 2;
  const vertex = [0, 1].map(
    (i) =>
      farthest[i] +
      (distance * (before[i] * b + after[i] * a - distance * bend[i])) / (a + b),
  );

  const atPoint = fitFrom(points, farthest, nose);
  const atVertex = fitFrom(points, vertex, distance < 0 ? nose - 1 : nose);

  // Go the part of the way to the vertex that leaves the smallest errors. The part stays near 1
  // (standard deviation 0.02) unless more than 21 points clearly say otherwise.
  const change = subtract(atVertex.errors, atPoint.errors);
  const slope = dot(atVertex.errors, change);
  const curvature = dot(change, change) + 1e-20;
  const smallest = dot(atVertex.errors, atVertex.errors) - slope ** 2 / curvature;
  const spare = Math.max(0, n - 21);
  const part =
    1 -
    clamp((slope * spare) / (curvature * spare + smallest / 0.02 ** 2 + 1e-20));
  const blend = (from: number[], to: number[]) =>
    from.map((value, i) => value + part * (to[i] - value));

  const parameters = blend(atPoint.parameters, atVertex.parameters);
  const [xLE, yLE, chord, cos, sin] = parameters.slice(PARAMETERS);
  if (!parameters.every(Number.isFinite) || chord <= 0)
    throw invalid("no finite shape fits these points.");
  if (cos <= 0)
    throw invalid("each surface must run from the leading to the trailing edge.");
  return {
    shape: parameters.slice(0, PARAMETERS),
    xLE,
    yLE,
    chord,
    incidence: -Math.atan2(sin, cos),
  };
}
