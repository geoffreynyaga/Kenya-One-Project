import type { Prediction } from "../../packages/neuralfoil/src/neuralfoil";
import { z } from "zod";
import { isGeneratable } from "../domain/naca";

export const NEURALFOIL_VERSION = "0.4.3 small";

// The same schema accepts entry text or resolved numbers at the client boundary.
// In particular, neither an empty Mach field nor a blank angle means zero.
const numeric = z
  .union([
    z.number(),
    z
      .string()
      .trim()
      .min(1, "Enter a value.")
      .regex(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i, "Enter a number.")
      .transform(Number),
  ])
  .pipe(z.number().finite());
const angle = numeric.pipe(
  z
    .number()
    .min(-40, "NeuralFoil needs at least −40°.")
    .max(40, "NeuralFoil supports up to 40°.")
);

/** Scope of NeuralFoil's training data, not limits on an aircraft.
 * https://github.com/peterdsharpe/NeuralFoil/tree/v0.4.3#valid-range */
export const sectionAnalysisSchema = z
  .object({
    designation: z
      .string()
      .trim()
      .refine(isGeneratable, "Choose a NACA 4- or 5-digit section."),
    reynolds: numeric.pipe(
      z.number().positive("Reynolds number must be positive.")
    ),
    mach: numeric.pipe(
      z
        .number()
        .nonnegative("Mach cannot be negative.")
        .max(0.7, "NeuralFoil supports Mach up to 0.7.")
    ),
    nCrit: numeric.pipe(z.number().nonnegative("Ncrit cannot be negative.")),
    alphaDeg: angle,
    endDeg: angle.optional(),
  })
  .refine(({ alphaDeg, endDeg }) => endDeg === undefined || endDeg > alphaDeg, {
    path: ["endDeg"],
    message: "Choose an end angle above the starting angle.",
  });

export type SectionAnalysis = z.output<typeof sectionAnalysisSchema>;
export interface SectionPoint extends Prediction {
  alphaDeg: number;
}
