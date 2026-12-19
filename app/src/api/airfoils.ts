/**
 * Wind-tunnel section data contracts.
 *
 * Section shape and the theoretical coefficients are generated in the browser
 * from the designation (`src/domain/naca.ts`), because the 4- and 5-digit
 * families are closed form. This catalogue holds only what cannot be derived:
 * measured coefficients, and the source they came from. Thin-airfoil theory is
 * inviscid, so it has no stall and gives no CL max.
 */

export interface ReynoldsRow {
  reynolds: number;
  cl_max: number;
  cd_min: number;
}

export interface TunnelSection {
  designation: string;
  name: string;
  source: string;
  note?: string | null;
  zero_lift_alpha_deg?: number | null;
  lift_slope_per_deg?: number | null;
  lift_at_zero_alpha?: number | null;
  min_drag_lift_coefficient?: number | null;
  reynolds: ReynoldsRow[];
  warnings: string[];
}

/** Query keys, so the picker and the section share one cache. */
export const airfoilKeys = {
  catalog: ["airfoils", "catalog"] as const,
  detail: (designation: string) => ["airfoils", "detail", designation] as const,
};
