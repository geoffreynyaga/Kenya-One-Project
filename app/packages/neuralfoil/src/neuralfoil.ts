/**
 * Scalar inference for the "small" network of NeuralFoil 0.4.3, in double precision.
 * Copyright (c) 2023 Peter Sharpe. MIT License, see LICENSE.txt.
 *
 * Upstream benchmark for "small" against XFOIL on 358 UIUC sections:
 * mean absolute errors of 0.008 in CL, 0.023 in ln(CD), 0.0015 in CM
 * and 0.012 chord in transition position over 8,487 converged cases.
 * Both methods saw the same Kulfan fits. Conditions were incompressible,
 * Re = 200k, 1M and 5M, alpha = -4 to 12 degrees and Ncrit = 9.
 * These sections also informed final model selection. This measures agreement
 * with XFOIL, not wind-tunnel accuracy or a bound on error at stall.
 * @see https://github.com/peterdsharpe/NeuralFoil/tree/v0.4.3#speed
 * @see https://github.com/peterdsharpe/NeuralFoil/blob/8c6a6ed31d0c0cf5e20ea82e0ca624cea593e81c/neuralfoil/_numpy_inference.py
 * @see https://github.com/peterdsharpe/NeuralFoil/blob/8c6a6ed31d0c0cf5e20ea82e0ca624cea593e81c/neuralfoil/_core.py
 */
import { fit, type Coordinates } from "./fit.js";

export type { Coordinates };

export interface Condition {
  /** Angle of attack against the x-axis of the coordinates, in degrees. */
  alphaDeg: number;
  /** Reynolds number per unit length of the coordinates. Positive. */
  reynolds: number;
  /** Freestream Mach number. The training data ends at 0.7. */
  mach: number;
  /** Critical amplification factor for natural transition. Zero or more. */
  nCrit: number;
  /** Forced transition on the upper surface, from 0 to 1 of the chord. 1 leaves it natural. */
  xtrUpper: number;
  /** Forced transition on the lower surface, from 0 to 1 of the chord. 1 leaves it natural. */
  xtrLower: number;
}

export interface Prediction {
  cl: number;
  cd: number;
  /** Moment coefficient about the point (0.25, 0) of the coordinates, positive nose up. */
  cm: number;
  /** From 0 to 1, lowered far from the training data. It is not an error estimate. */
  confidence: number;
  /** Transition on the upper surface, as a fraction of the chord. */
  upperTransition: number;
  /** Transition on the lower surface, as a fraction of the chord. */
  lowerTransition: number;
}

const INPUTS = 26;
const OUTPUTS = 6;
const WIDTH = 58;
const BLOCKS = 3;

/** Identifies the layout that scripts/export.py writes: NeuralFoil 0.4.3, small, version 01. */
const MAGIC = "NF043S01";
const layerSize = (rows: number, columns: number) => rows * (columns + 1);
const PARAMETER_COUNT =
  layerSize(2 * WIDTH, INPUTS) +
  2 * BLOCKS * layerSize(WIDTH, WIDTH) +
  layerSize(OUTPUTS, 2 * WIDTH) +
  INPUTS +
  INPUTS ** 2 +
  1;

/** Twice Squareplus. The exported weights already contain the missing factors of 1/2. */
const doubleSquareplus = (x: number) => x + Math.sqrt(x * x + 1);
const clampToUnit = (x: number) => Math.min(1, Math.max(0, x));

/** Read the little-endian parameters, after checking that the file is the expected model. */
function readParameters(bytes: ArrayBuffer): Float64Array {
  const view = new DataView(bytes);
  if (new TextDecoder().decode(bytes.slice(0, MAGIC.length)) !== MAGIC)
    throw new Error("Wrong model: expected NeuralFoil 0.4.3 small.");
  if (bytes.byteLength !== MAGIC.length + 8 * PARAMETER_COUNT)
    throw new Error("Unexpected model length: the file is damaged or incomplete.");
  const parameters = Float64Array.from({ length: PARAMETER_COUNT }, (_, i) =>
    view.getFloat64(MAGIC.length + 8 * i, true),
  );
  if (!parameters.every(Number.isFinite))
    throw new Error("Invalid model: every parameter must be finite.");
  return parameters;
}

function checkCondition(condition: Condition) {
  const { alphaDeg, reynolds, mach, nCrit, xtrUpper, xtrLower } = condition;
  const check = (isValid: boolean, rule: string) => {
    if (!isValid) throw new Error(`Invalid flow condition: ${rule}`);
  };
  check(Number.isFinite(alphaDeg), "alphaDeg must be finite.");
  check(Number.isFinite(reynolds) && reynolds > 0, "reynolds must be positive.");
  check(Number.isFinite(mach) && mach >= 0, "mach must be zero or more.");
  check(Number.isFinite(nCrit) && nCrit >= 0, "nCrit must be zero or more.");
  for (const [name, value] of Object.entries({ xtrUpper, xtrLower }))
    check(
      Number.isFinite(value) && value >= 0 && value <= 1,
      `${name} must be from 0 to 1.`,
    );
}

/**
 * Load the model once, fit each section once, then predict any number of conditions:
 * `loadSmall(bytes)(coordinates)(condition)`. Each step throws on invalid input.
 */
export function loadSmall(bytes: ArrayBuffer) {
  const parameters = readParameters(bytes);
  let offset = 0;
  const take = (count: number) =>
    parameters.subarray(offset, (offset += count));
  const layer = (rows: number, columns: number, hasBias = true) => {
    const weights = take(rows * columns);
    const biases = hasBias ? take(rows) : new Float64Array(rows);
    return (input: Float64Array) =>
      biases.map((bias, i) => {
        let sum = bias;
        for (let j = 0; j < columns; j++) sum += weights[i * columns + j] * input[j];
        return sum;
      });
  };

  // The order of these reads is the order in which scripts/export.py writes.
  const projectInputs = layer(2 * WIDTH, INPUTS);
  const blocks = Array.from({ length: BLOCKS }, () => ({
    first: layer(WIDTH, WIDTH),
    second: layer(WIDTH, WIDTH),
  }));
  const projectOutputs = layer(OUTPUTS, 2 * WIDTH);
  const mean = take(INPUTS);
  const whiten = layer(INPUTS, INPUTS, false);
  const [distanceOffset] = take(1);

  /** Evaluate the section and its mirror image, which the exported weights fuse into one output. */
  function evaluate(inputs: Float64Array) {
    const hidden = projectInputs(inputs).map((x) => doubleSquareplus(x) / 2);
    for (const start of [0, WIDTH]) {
      const trunk = hidden.subarray(start, start + WIDTH);
      blocks.forEach(({ first, second }, block) => {
        // The first block takes the activation already applied to the input projection.
        const input = block === 0 ? trunk : trunk.map(doubleSquareplus);
        const branch = second(first(input).map(doubleSquareplus));
        branch.forEach((value, i) => {
          trunk[i] += value;
        });
      });
    }
    return projectOutputs(hidden);
  }

  /** Squared Mahalanobis distance from the training data, averaged with the mirror image's. */
  const squaredDistance = (inputs: Float64Array) =>
    whiten(inputs.map((value, i) => value - mean[i])).reduce(
      (sum, value) => sum + value * value,
      distanceOffset,
    );

  return function forSection(coordinates: Coordinates) {
    const { shape, chord, incidence, xLE, yLE } = fit(coordinates);
    const weights = shape.slice(0, -1);
    const teThickness = Math.max(0, shape[shape.length - 1]);
    // From the quarter chord to (0.25, 0) of the coordinates, in chords.
    const xReference = 0.25 * Math.cos(incidence) + (xLE - 0.25) / chord;
    const yReference = -0.25 * Math.sin(incidence) + yLE / chord;

    return function predict(condition: Condition): Prediction {
      checkCondition(condition);
      const { alphaDeg, reynolds, mach, nCrit, xtrUpper, xtrLower } = condition;
      const alpha = (alphaDeg * Math.PI) / 180;
      const chordAlpha = alpha + incidence;

      // Order, centers and scales of the inputs and outputs are those of upstream's _spec.py.
      const inputs = Float64Array.from([
        ...weights,
        50 * teThickness,
        Math.sin(2 * chordAlpha),
        Math.cos(chordAlpha),
        1 - Math.cos(chordAlpha) ** 2,
        (Math.log(reynolds * chord) - 12.5) / 3.5,
        mach,
        (nCrit - 9) / 4.5,
        xtrUpper,
        xtrLower,
      ]);
      const [rawConfidence, lift, logDrag, moment, upper, lower] =
        evaluate(inputs);

      const logit = rawConfidence - squaredDistance(inputs) / (2 * INPUTS);
      // The networks do not reliably lower the confidence beyond their training Mach numbers.
      const excessMach = Math.max(0, mach - 0.7) / 0.23;
      const confidence =
        0.5 * (1 + Math.tanh(logit / 2)) * Math.exp(-(excessMach ** 2));

      const cl = lift / 2;
      const cd = Math.exp((logDrag - 2) * 2);
      const normalForce = cl * Math.cos(alpha) + cd * Math.sin(alpha);
      const axialForce = cd * Math.cos(alpha) - cl * Math.sin(alpha);
      const prediction = {
        cl,
        cd,
        cm: moment / 20 - normalForce * xReference + axialForce * yReference,
        confidence,
        upperTransition: clampToUnit(upper),
        lowerTransition: clampToUnit(lower),
      };
      if (!Object.values(prediction).every(Number.isFinite))
        throw new Error("Non-finite prediction: the condition is far outside the model's range.");
      return prediction;
    };
  };
}
