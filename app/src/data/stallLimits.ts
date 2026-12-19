import type { StallLimit } from "../api/stallLimits";

/**
 * Certification stall-speed ceilings, ordered slowest rule first with
 * unbounded rules last.
 */
export const STALL_LIMITS: readonly StallLimit[] = [
  {
    value: "ultralight",
    label: "Ultralight vehicle",
    limit_kcas: 24.0,
    speed: "VS1",
    derived_kcas: null,
    derived_basis: "",
    citation: "14 CFR 103.1(e)(4)",
    note: "Single seat. The same rule caps level flight at 55 KCAS.",
  },
  {
    value: "light_sport",
    label: "Light-sport aircraft",
    limit_kcas: 45.0,
    speed: "VS1",
    derived_kcas: null,
    derived_basis: "",
    citation: "14 CFR 1.1",
    note: "Clean, so flaps buy nothing. MOSAIC revises this definition.",
  },
  {
    value: "far23_single",
    label: "Part 23 single-engine",
    limit_kcas: 61.0,
    speed: "VS0",
    derived_kcas: null,
    derived_basis: "",
    citation: "14 CFR 23.49",
    note: "Landing configuration at maximum take-off weight.",
  },
  {
    value: "far23_light_twin",
    label: "Part 23 multi-engine at or under 6,000 lb",
    limit_kcas: 61.0,
    speed: "VS0",
    derived_kcas: null,
    derived_basis: "",
    citation: "14 CFR 23.49",
    note: "Only for a twin that cannot meet the one-engine-out climb.",
  },
  {
    value: "far23_amendment_64",
    label: "Part 23 as amended by Amendment 64",
    limit_kcas: null,
    speed: "",
    derived_kcas: 61.0,
    derived_basis:
      "The pre-Amendment 64 figure, which the consensus standards keep.",
    citation: "14 CFR 23.2110",
    note:
      "Performance-based since 2017. The number moved to the " +
      "consensus standard, so read the one the programme names.",
  },
  {
    value: "far25_transport",
    label: "Part 25 transport category",
    limit_kcas: null,
    speed: "",
    derived_kcas: 107.0,
    derived_basis:
      "Approach category C, at 1.3·VS0 ≤ 140 KCAS (§ 97.3). " +
      "Category D allows 127.",
    citation: "14 CFR Part 25",
    note: "No ceiling. Landing field length (§ 25.125) bounds it instead.",
  },
  {
    value: "uas_part_107",
    label: "Small unmanned aircraft",
    limit_kcas: null,
    speed: "",
    derived_kcas: null,
    derived_basis: "",
    citation: "14 CFR 107.51",
    note: "No ceiling, and none to derive — recovery method sets it.",
  },
];
