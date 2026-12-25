import { z } from "zod";

// Gudmundsson (2013) Ch. 6, pp. 137–138 and 161–162.
const fraction = z.number().nonnegative().lt(1);
export const fixedFractionSchema = z
  .object({
    emptyFraction: fraction,
    fuelFraction: fraction,
    occupantsLb: z.array(z.number().positive()),
    baggageLb: z.number().nonnegative(),
    cargoLb: z.number().nonnegative(),
  })
  .refine(
    (x) => x.emptyFraction + x.fuelFraction < 1,
    "Fuel and empty weight must leave room for payload."
  );

export function fixedFractionMtow(
  request: z.input<typeof fixedFractionSchema>
) {
  const x = fixedFractionSchema.parse(request);
  const payloadLb = z
    .number()
    .positive()
    .parse(x.occupantsLb.reduce((a, b) => a + b, x.baggageLb + x.cargoLb));
  const mtowLb = payloadLb / (1 - x.emptyFraction - x.fuelFraction);
  return {
    payloadLb,
    mtowLb,
    emptyLb: mtowLb * x.emptyFraction,
    fuelLb: mtowLb * x.fuelFraction,
  };
}

// All three distances must use the same units and fuselage datum.
export function cgPercentMac(
  cgStation: number,
  leadingEdgeStation: number,
  mac: number
) {
  return (
    (100 *
      (z.number().parse(cgStation) - z.number().parse(leadingEdgeStation))) /
    z.number().positive().parse(mac)
  );
}

// Ch. 3, p. 73. Supply benefit scores (larger is better) in consistent units.
export function rankAlternatives(
  weights: number[],
  options: { name: string; scores: number[] }[]
) {
  z.array(z.number().nonnegative())
    .refine((w) => w.some((v) => v > 0))
    .parse(weights);
  return z
    .array(
      z.object({
        name: z.string().trim().min(1),
        scores: z.array(z.number()).length(weights.length),
      })
    )
    .min(1)
    .parse(options)
    .map((o) => ({
      ...o,
      score: o.scores.reduce((s, v, i) => s + v * weights[i], 0),
    }))
    .sort((a, b) => b.score - a.score);
}
