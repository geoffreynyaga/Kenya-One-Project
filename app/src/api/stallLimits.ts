/**
 * The stall-speed ceiling each certification basis imposes.
 *
 * Reference only. No sheet reads a default from it; the reader picks the row
 * that applies, the same arrangement as Table 3-1.
 */

export interface StallLimit {
  value: string;
  label: string;
  /** `null` where the rule sets no stall speed ceiling — that is the answer. */
  limit_kcas: number | null;
  /** `VS0`, `VS1`, or empty where there is no ceiling. */
  speed: string;
  /**
   * Where the rule sets no ceiling, the speed the binding requirement works
   * out to. Second-hand, and kept apart from `limit_kcas` so nothing can
   * quote it as regulation.
   */
  derived_kcas: number | null;
  derived_basis: string;
  citation: string;
  note: string;
}

export const stallLimitKeys = {
  catalog: ["stall-limits", "catalog"] as const,
};
