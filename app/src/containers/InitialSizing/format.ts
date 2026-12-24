/*
 * File: app/src/containers/InitialSizing/format.ts
 * Project: Ostrich
 * -----
 * MIT License
 *
 * Copyright (c) 2020 KENYA ONE PROJECT
 */

/**
 * The API returns each intersect as a single-element array. Coerce to a plain
 * number, or undefined when the sheet has not been solved yet.
 */
export const toNumber = (value: unknown): number | undefined => {
  let raw: unknown = value;
  if (Array.isArray(raw)) {
    if (raw.length !== 1) return undefined;
    [raw] = raw;
  }
  if (raw === null || raw === undefined || raw === "") return undefined;

  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
};
