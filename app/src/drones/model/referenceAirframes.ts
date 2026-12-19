import {
  BODY,
  FIN,
  ROOT_CHORD,
  SPAN,
  SWEEP,
  TAILPLANE,
  TIP_CHORD,
} from "./designFields";
import { readChoice, type NumberField } from "./fields";
import { LAYOUT } from "./layoutFields";
import type { Draft } from "./study";

// Keane, Sóbester & Scanlan, Small Unmanned Fixed-wing Aircraft Design,
// chapter 11. Metres, with positive spar separation measured aft.
export const AIRFRAMES = [
  {
    id: "decode1",
    name: "Decode-1",
    tables: "11.3, 11.8–9",
    span: 2.9483,
    chord: 0.3276,
    sparDistance: 0.995,
    frontBulkhead: 0.64,
    noseExtension: 0.15,
    width: 0.15,
    height: 0.2,
    tailSpan: 0.7974,
    tailChord: 0.1993,
    finHeight: 0.293,
    finChord: 0.1953,
  },
  {
    id: "decode2",
    name: "Decode-2",
    tables: "11.11–13",
    span: 3.9422,
    chord: 0.3942,
    sparDistance: 1.407,
    frontBulkhead: 0.688,
    noseExtension: 0.2,
    width: 0.25,
    height: 0.225,
    tailSpan: 0.7847,
    tailChord: 0.1962,
    finHeight: 0.3039,
    finChord: 0.2026,
  },
  {
    id: "spotter",
    name: "SPOTTER",
    tables: "11.15–17",
    span: 4.1963,
    chord: 0.4663,
    sparDistance: 1.37,
    frontBulkhead: 0.58,
    noseExtension: 0.2,
    width: 0.125,
    height: 0.125,
    tailSpan: 1.1541,
    tailChord: 0.2885,
    finHeight: 0.4241,
    finChord: 0.2827,
  },
];

export function referenceOf(draft: Draft) {
  if (readChoice(draft, LAYOUT) !== "conventional") return undefined;
  return AIRFRAMES.find((a) => a.id === draft.choices.referenceAirframe);
}

export function referenceDimensions(draft: Draft) {
  const a = referenceOf(draft);
  if (!a) return undefined;
  const source =
    a.name +
    " · Keane et al., Small Unmanned Fixed-wing Aircraft Design, Tables " +
    a.tables;
  const values = new Map<NumberField, { value: number; basis: string }>();
  const add = (field: NumberField, value: number, note = "") =>
    values.set(field, { value, basis: note ? note + ". " + source : source });
  add(SPAN, a.span);
  add(ROOT_CHORD, a.chord, "Rectangular wing");
  add(TIP_CHORD, a.chord, "Rectangular wing");
  add(SWEEP, 0, "Modelled as an unswept rectangle");
  add(BODY.width, a.width);
  add(BODY.height, a.height);
  const nose = a.frontBulkhead + a.noseExtension - a.chord / 4;
  add(
    BODY.nose,
    nose,
    "Front bulkhead plus nose extension less a quarter wing chord"
  );
  // Chapter 11 uses the main spar as datum and quarter-chord tail arms.
  const tailSpar = a.chord / 4 + a.sparDistance;
  add(
    BODY.length,
    nose + tailSpar + 0.75 * Math.max(a.tailChord, a.finChord),
    "Single body approximation from nose to aftmost tail edge"
  );
  add(TAILPLANE.span, a.tailSpan, "Projected horizontal span");
  add(
    FIN.span,
    2 * a.finHeight,
    "One fin with the projected area of two fins at the same chord"
  );
  for (const [part, chord] of [
    [TAILPLANE, a.tailChord],
    [FIN, a.finChord],
  ] as const) {
    add(part.root, chord, "Rectangular projection using the mean chord");
    add(part.tip, chord, "Rectangular projection using the mean chord");
    add(part.sweep, 0, "Modelled as an unswept rectangle");
    add(
      part.position,
      tailSpar - chord / 4,
      "Spar separation plus a quarter of the wing and tail chord difference"
    );
  }
  return values;
}
