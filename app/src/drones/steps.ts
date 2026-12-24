export interface Step {
  path: string;
  label: string;
}

/** The study's steps in design order, under the part of the work they serve. */
export const STEP_GROUPS: { title: string; steps: Step[] }[] = [
  {
    title: "Mission",
    steps: [
      { path: "mission", label: "Mission" },
      { path: "range", label: "Range" },
      { path: "altitude", label: "Altitude" },
      { path: "time", label: "Time" },
      { path: "payload", label: "Payload" },
      { path: "launch", label: "Launch" },
      { path: "layout", label: "Layout" },
      { path: "review", label: "Review" },
    ],
  },
  {
    title: "Airframe",
    steps: [
      { path: "design", label: "Design" },
      { path: "fuselage", label: "Fuselage" },
      { path: "equipment", label: "Equipment" },
      { path: "controls", label: "Controls" },
    ],
  },
  {
    title: "Analysis",
    steps: [
      { path: "sizing", label: "Sizing" },
      { path: "drag", label: "Drag" },
      { path: "constraints", label: "Constraints" },
      { path: "energy", label: "Energy" },
      { path: "envelope", label: "Envelope" },
      { path: "evidence", label: "Evidence" },
    ],
  },
  {
    title: "Options",
    steps: [
      { path: "objectives", label: "Objectives" },
      { path: "search", label: "Search" },
      { path: "proposals", label: "Proposals" },
    ],
  },
];

export const STEPS = STEP_GROUPS.flatMap(({ steps }) => steps);

/** Pages about the study as a whole, outside the design order. */
export const TOOLS: Step[] = [
  { path: "cost", label: "Cost" },
  { path: "revisions", label: "Revisions" },
  { path: "compare", label: "Compare" },
  { path: "export", label: "Export" },
];
