/*
 * File: app/src/navigation/sheets.ts
 * Project: Ostrich
 * -----
 * MIT License
 *
 * Copyright (c) 2020 KENYA ONE PROJECT
 */

import type { Stage } from "../domain/stages";

export interface Sheet {
  label: string;
  /** Path relative to the project. */
  path: string;
  /** The stage a person confirms here, which later sheets wait on. */
  confirms?: Stage;
}

export interface Group {
  label: string;
  sheets: readonly Sheet[];
}

/** Every sheet by discipline, in the order the work is done. */
export const GROUPS: readonly Group[] = [
  {
    label: "Sizing",
    sheets: [
      { label: "Takeoff weight", path: "mtow", confirms: "mtow" },
      { label: "Wing area", path: "sref", confirms: "sref" },
      { label: "Mission", path: "performance-constraints" },
      // The same diagram as Mission with the stall lines added, so the two
      // are read together.
      { label: "Stall limits", path: "stall-limits" },
      { label: "Component weights", path: "detailed-weights" },
      { label: "Flight envelope", path: "vn-diagram" },
      {
        label: "Wing and airfoil",
        path: "wing-and-airfoil",
        confirms: "wingAndAirfoil",
      },
      { label: "Drag", path: "drag-analysis", confirms: "drag" },
      { label: "Structure", path: "wing-structural" },
      { label: "3D layout", path: "aircraft-layout" },
      { label: "Cost", path: "cost-analysis" },
    ],
  },
  {
    label: "Performance",
    sheets: [
      { label: "Takeoff", path: "performance/take-off" },
      { label: "Climb", path: "performance/climb" },
      { label: "Cruise", path: "performance/cruise" },
      { label: "Range and endurance", path: "performance/range" },
      { label: "Landing", path: "performance/landing" },
    ],
  },
  {
    label: "Control",
    sheets: [
      // The tail arm comes first because the other three size against it: the
      // elevator works a pitching moment through it and the rudder a yawing one.
      { label: "Tail arm", path: "control/tail-arm" },
      { label: "Aileron", path: "control/aileron" },
      { label: "Elevator", path: "control/elevator" },
      { label: "Rudder", path: "control/rudder" },
    ],
  },
];

export const SHEETS: readonly Sheet[] = GROUPS.flatMap(({ sheets }) => sheets);

/** The part of a project's address that names the sheet. */
export const sheetPath = (pathname: string) =>
  pathname.split("/").slice(3).join("/");
