import type { TunnelSection } from "../api/airfoils";

/**
 * Wind-tunnel section data.
 *
 * Only what cannot be derived lives here: thin-airfoil theory is inviscid, so
 * it has no stall and gives no CL max. Section shape and theoretical
 * coefficients are generated from the designation in `src/domain/naca.ts`.
 * Every entry carries a named source.
 */

export class AirfoilNotFoundError extends Error {
  readonly designation: string;

  constructor(designation: string) {
    super(
      `No wind-tunnel data is catalogued for ${designation}. Its ` +
        "shape and theoretical coefficients are generated from " +
        "the designation instead."
    );
    this.name = "AirfoilNotFoundError";
    this.designation = designation;
  }
}

const NACA_4412_NOTE =
  "The minimum-drag figures below — 0.068, 0.062 and 0.060 — sit an order of " +
  "magnitude above any published section drag for this aerofoil, and are " +
  "almost certainly a decimal slip for 0.0068, 0.0062 and 0.0060. They are " +
  "shown as recorded rather than quietly corrected: treat the lift figures as " +
  "sound and the drag figures as suspect.";

export const TUNNEL_SECTIONS: readonly TunnelSection[] = [
  {
    designation: "4412",
    name: "NACA 4412",
    source: "NACA R-824 (Abbott, von Doenhoff & Stivers, Summary of Airfoil Data)",
    note: NACA_4412_NOTE,
    zero_lift_alpha_deg: -4.0,
    lift_slope_per_deg: 0.106,
    lift_at_zero_alpha: 0.4,
    min_drag_lift_coefficient: 0.4,
    reynolds: [
      { reynolds: 3_000_000, cl_max: 1.53, cd_min: 0.068 },
      { reynolds: 6_000_000, cl_max: 1.66, cd_min: 0.062 },
      { reynolds: 9_000_000, cl_max: 1.87, cd_min: 0.06 },
    ],
    warnings: [NACA_4412_NOTE],
  },
];

/** Every section with wind-tunnel data, in designation order. */
export function listAirfoils(): TunnelSection[] {
  return [...TUNNEL_SECTIONS].sort((a, b) =>
    a.designation.localeCompare(b.designation)
  );
}

/**
 * Wind-tunnel data for one section.
 *
 * Throws `AirfoilNotFoundError` when the catalogue holds no measurements for
 * the designation.
 */
export function getAirfoil(designation: string): TunnelSection {
  const key = (designation ?? "")
    .trim()
    .replaceAll("naca-", "")
    .replaceAll("NACA ", "");
  const found = TUNNEL_SECTIONS.find((section) => section.designation === key);
  if (!found) {
    throw new AirfoilNotFoundError(designation);
  }
  return found;
}
