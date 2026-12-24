// Design order follows Gudmundsson ch. 1–3.

export const STAGES = [
  "mtow",
  "sref",
  "performance",
  "wingAndAirfoil",
  "drag",
  "vn",
  "detailedWeights",
  "wingStructural",
  "costs",
] as const;

export type Stage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
  mtow: "Takeoff weight",
  sref: "Wing area",
  performance: "Mission",
  wingAndAirfoil: "Wing and airfoil",
  drag: "Drag",
  vn: "Flight envelope",
  detailedWeights: "Component weights",
  wingStructural: "Structure",
  costs: "Cost",
};

// Sink stages export no shared quantities.
export const SINK_STAGES: readonly Stage[] = [
  "costs",
  "performance",
  "wingStructural",
];
