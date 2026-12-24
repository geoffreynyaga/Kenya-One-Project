/*
 * File: app/src/containers/InitialSizing/methods.ts
 * Project: Ostrich
 * -----
 * MIT License
 *
 * Copyright (c) 2020 KENYA ONE PROJECT
 */

import type { WeightMethod } from "../../components/chart/WeightChart";
import { toNumber } from "./format";
import type { ServerData } from "./types";

export type MethodName = "Raymer" | "Gudmundsson" | "Roskam" | "Sadraey";

export interface MethodSpec {
  name: MethodName;
  /** Sweep curve this method contributes to the figure. */
  curve: "wtoYaxisRaymer" | "wtoYaxisGud" | "wtoYaxisRoskam" | "wtoYaxisSadraey";
  /** Solved weight, where the curve crosses the guess line. */
  intersect:
    | "raymerIntersect"
    | "gudmundssonIntersect"
    | "roskamIntersect"
    | "sadraeyIntersect";
}

export const METHODS: MethodSpec[] = [
  {
    name: "Raymer",
    curve: "wtoYaxisRaymer",
    intersect: "raymerIntersect",
  },
  {
    name: "Gudmundsson",
    curve: "wtoYaxisGud",
    intersect: "gudmundssonIntersect",
  },
  {
    name: "Roskam",
    curve: "wtoYaxisRoskam",
    intersect: "roskamIntersect",
  },
  {
    name: "Sadraey",
    curve: "wtoYaxisSadraey",
    intersect: "sadraeyIntersect",
  },
];

/** The method the sheet promotes until the reader picks another. */
export const DEFAULT_METHOD: MethodName = "Raymer";

export const isMethodName = (value: unknown): value is MethodName =>
  METHODS.some((method) => method.name === value);

const CHART_DASH: Partial<Record<MethodName, string>> = {
  Gudmundsson: "8 5",
  Sadraey: "2 5",
};

/** The methods a solve answered, ready to draw. Empty until there is one. */
export function solvedMethods(
  data: ServerData
): (WeightMethod & { name: MethodName })[] {
  return METHODS.flatMap(({ name, curve, intersect }) => {
    const weight = toNumber(data[intersect]);
    const points = data[curve];
    if (weight === undefined || !points) return [];
    return [{ name, weight, curve: points, dash: CHART_DASH[name] }];
  });
}
