import { z } from "zod";

import { GRAVITY_MPS2, SEA_LEVEL_DENSITY_KG_M3 } from "../../domain/constants";
import { selectedAirfoil } from "./airfoil";
import { geometryOf } from "./designFields";
import { balance, equipment } from "./equipment";
import { evaluate } from "./evaluate";
import { readChoice, readNumber, type NumberField } from "./fields";
import { LAYOUT } from "./layoutFields";
import { CRUISE_SPEED } from "./sizingFields";
import type { Draft } from "./study";
import { solveLattice } from "./vortexLattice";

const pct = z.number().positive("Enter a value above zero.").lt(100, "Must stay below 100%.");

export const AILERON_INNER_PCT: NumberField = {
  id: "ctrlAileronInnerPct",
  kind: "number",
  step: "controls",
  label: "Aileron inner span",
  unit: "%",
  optional: true,
  schema: pct,
  hint: "Inboard start of the aileron or elevon as a percentage of half-span. Leave blank for 60%.",
  typical: "55 to 70% of half-span",
  cite: "Sadraey, Aircraft Design, §12.3",
};

export const AILERON_OUTER_PCT: NumberField = {
  id: "ctrlAileronOuterPct",
  kind: "number",
  step: "controls",
  label: "Aileron outer span",
  unit: "%",
  optional: true,
  schema: z.number().positive().max(100),
  hint: "Outboard end of the aileron or elevon as a percentage of half-span. Leave blank for 95%.",
  typical: "90 to 98% of half-span",
  cite: "Sadraey, Aircraft Design, §12.3",
};

export const AILERON_CHORD_PCT: NumberField = {
  id: "ctrlAileronChordPct",
  kind: "number",
  step: "controls",
  label: "Aileron chord ratio",
  unit: "%",
  optional: true,
  schema: z.number().min(5).max(50),
  hint: "Hinged surface chord over local wing chord. Leave blank for 25%.",
  typical: "20 to 30% of local chord",
  cite: "Sadraey, Aircraft Design, Table 12.1",
};

export const AILERON_MAX_DEFLECTION: NumberField = {
  id: "ctrlAileronMaxDeg",
  kind: "number",
  step: "controls",
  label: "Max aileron deflection",
  unit: "°",
  optional: true,
  schema: z.number().positive().max(45),
  hint: "Maximum upward/downward aileron deflection angle. Leave blank for 20°.",
  typical: "15 to 25°",
  cite: "Sadraey, Aircraft Design, §12.3",
};

export const ELEVATOR_CHORD_PCT: NumberField = {
  id: "ctrlElevatorChordPct",
  kind: "number",
  step: "controls",
  label: "Elevator chord ratio",
  unit: "%",
  optional: true,
  schema: z.number().min(10).max(100),
  hint: "Hinged elevator or foreplane chord over surface chord (100% for all-moving). Leave blank for 35%.",
  typical: "30 to 45% (or 100% all-moving)",
  cite: "Sadraey, Aircraft Design, §12.4",
};

export const CONTROLS_FIELDS = [
  AILERON_INNER_PCT,
  AILERON_OUTER_PCT,
  AILERON_CHORD_PCT,
  AILERON_MAX_DEFLECTION,
  ELEVATOR_CHORD_PCT,
];

/** Plain-flap effectiveness tau(c_f / c) fitted to Sadraey Fig. 12.12. */
export function flapEffectiveness(chordRatio: number): number {
  const r = Math.min(1, Math.max(0.05, chordRatio));
  return Math.min(1, 1.12 * Math.sqrt(r) - 0.12 * r);
}

export interface ControlAnalysis {
  status: "ok";
  layout: string;
  innerPct: number;
  outerPct: number;
  aileronChordPct: number;
  elevatorChordPct: number;
  rollDerivativeClDa: number;
  steadyRollRateDegS: number;
  timeTo45DegS: number;
  rollTargetMet: boolean;
  neutralPointMm: number;
  cgLaunchMm: number | null;
  cgLandingMm: number | null;
  staticMarginLaunchPct: number | null;
  staticMarginLandingPct: number | null;
  horizontalTailVolume: number | null;
  verticalTailVolume: number | null;
  cruiseTrimDeflectionDeg: number | null;
  trimWithinLimits: boolean | null;
  notes: string[];
}

export interface ControlsBlocked {
  status: "blocked";
  message: string;
}

const numOr = (draft: Draft, field: NumberField, fallback: number) => {
  const r = readNumber(draft, field);
  return r.status === "ok" ? r.value : fallback;
};

/**
 * SI fixed-wing UAV control-surface sizing and longitudinal trim check
 * (Sadraey Ch. 12; Gundlach §4; Keane §4.9).
 */
export function controlAnalysis(
  draft: Draft
): ControlAnalysis | ControlsBlocked {
  const geometry = geometryOf(draft);
  if (
    !geometry.wing ||
    geometry.areaM2 === null ||
    geometry.spanM === null ||
    geometry.aspectRatio === null ||
    !geometry.mac
  ) {
    return {
      status: "blocked",
      message: "Complete the wing geometry on Design to size control surfaces.",
    };
  }
  const ev = evaluate(draft);
  if (ev.status !== "ok") {
    return {
      status: "blocked",
      message: "Complete Sizing, Energy, and Evidence to evaluate roll and trim.",
    };
  }

  const layout = readChoice(draft, LAYOUT) || "conventional";
  const { wing } = geometry;
  const s = geometry.areaM2;
  const b = geometry.spanM;
  const mac = geometry.mac.chord;
  const rootC = wing.stations[0].chord;
  const tipC = wing.stations[wing.stations.length - 1].chord;
  const taper = tipC / rootC;

  const vlm = solveLattice(geometry, 16, 4);
  const clAlpha =
    vlm?.liftSlope ??
    (2 * Math.PI * geometry.aspectRatio) /
      (2 + Math.sqrt(geometry.aspectRatio ** 2 + 4));
  const neutralPointM = vlm?.neutralX ?? geometry.mac.x + 0.25 * mac;

  // Aileron / elevon roll sizing (Sadraey §12.3)
  const innerPct = numOr(draft, AILERON_INNER_PCT, 60);
  const outerPct = Math.max(innerPct + 5, numOr(draft, AILERON_OUTER_PCT, 95));
  const aileronChordPct = numOr(draft, AILERON_CHORD_PCT, 25);
  const maxDeflDeg = numOr(draft, AILERON_MAX_DEFLECTION, 20);
  const tauA = flapEffectiveness(aileronChordPct / 100);

  const yIn = (innerPct / 100) * (b / 2);
  const yOut = (outerPct / 100) * (b / 2);
  const stationInt = (y: number) =>
    0.5 * y * y + ((2 / 3) * (taper - 1) * y ** 3) / b;
  const clDa =
    ((2 * clAlpha * tauA * rootC) / (s * b)) *
    (stationInt(yOut) - stationInt(yIn));

  const vApproach = (ev.stallKmh * 1.2) / 3.6;
  const clMaxRoll = (clDa * maxDeflDeg * Math.PI) / 180;
  const rollMomentNm =
    0.5 * SEA_LEVEL_DENSITY_KG_M3 * vApproach ** 2 * s * b * clMaxRoll;

  // Approximate roll damping Cl_p (Sadraey §12.3 / Raymer)
  const clp = (clAlpha / 12) * ((1 + 3 * taper) / (1 + taper));
  const steadyRollRateRadS = (2 * vApproach * clMaxRoll) / (b * clp);
  const steadyRollRateDegS = (steadyRollRateRadS * 180) / Math.PI;

  // Roll inertia I_xx = m (b * R_x)^2 / 4 with Raymer UAV typical R_x ≈ 0.25
  const ixx = (ev.takeoffKg * (b * 0.25) ** 2) / 4;
  const tauRoll =
    rollMomentNm > 0 ? (ixx * steadyRollRateRadS) / rollMomentNm : 0;
  const bank45Rad = Math.PI / 4;
  const timeTo45DegS =
    steadyRollRateRadS > 0 ? bank45Rad / steadyRollRateRadS + tauRoll : Infinity;
  const rollTargetMet = timeTo45DegS <= 1.5;

  // Empennage volumes (Keane §4.9 / Raymer §6.5)
  const hTail = geometry.surfaces.find((surf) => !surf.vertical);
  const vTail = geometry.surfaces.find((surf) => surf.vertical);
  const wingAcX = geometry.mac.x + 0.25 * mac;

  const surfaceArea = (surf: typeof wing) => {
    let a = 0;
    for (let i = 1; i < surf.stations.length; i++) {
      const p0 = surf.stations[i - 1];
      const p1 = surf.stations[i];
      a += 0.5 * (p0.chord + p1.chord) * (p1.y - p0.y);
    }
    return surf.vertical ? a : 2 * a;
  };
  const surfaceAcX = (surf: typeof wing) =>
    surf.stations[0].x + 0.25 * surf.stations[0].chord;

  const horizontalTailVolume = hTail
    ? (surfaceArea(hTail) * Math.abs(surfaceAcX(hTail) - wingAcX)) / (s * mac)
    : null;
  const verticalTailVolume = vTail
    ? (surfaceArea(vTail) * Math.abs(surfaceAcX(vTail) - wingAcX)) / (s * b)
    : null;

  // Longitudinal CG & static margin from Equipment
  const partsLaunch = equipment(draft, geometry, ev, false);
  const partsLanding = equipment(draft, geometry, ev, true);
  const cgLaunch = balance(partsLaunch);
  const cgLanding = balance(partsLanding);
  const cgLaunchMm = cgLaunch ? cgLaunch[0] * 1000 : null;
  const cgLandingMm = cgLanding ? cgLanding[0] * 1000 : null;
  const staticMarginLaunchPct = cgLaunch
    ? ((neutralPointM - cgLaunch[0]) / mac) * 100
    : null;
  const staticMarginLandingPct = cgLanding
    ? ((neutralPointM - cgLanding[0]) / mac) * 100
    : null;

  // Pitch trim estimate at cruise (Sadraey §12.4)
  const elevatorChordPct = numOr(draft, ELEVATOR_CHORD_PCT, 35);
  const airfoil = selectedAirfoil(
    draft,
    geometry.thickness !== null ? geometry.thickness * 100 : 12
  );
  const cm0 = airfoil.section?.theory.momentCoefficientQuarterChord ?? 0;
  const vCruise = numOr(draft, CRUISE_SPEED, 72) / 3.6;
  const clCruise =
    (ev.takeoffKg * GRAVITY_MPS2) /
    (0.5 * SEA_LEVEL_DENSITY_KG_M3 * vCruise * vCruise * s);

  let cruiseTrimDeflectionDeg: number | null = null;
  let trimWithinLimits: boolean | null = null;
  if (hTail && horizontalTailVolume && staticMarginLaunchPct !== null) {
    const tauE = flapEffectiveness(elevatorChordPct / 100);
    const tailAr =
      (2 * hTail.stations[hTail.stations.length - 1].y) ** 2 /
      Math.max(1e-4, surfaceArea(hTail));
    const clAlphaTail = (2 * Math.PI * tailAr) / (2 + Math.sqrt(tailAr ** 2 + 4));
    const cmDeltaE = -clAlphaTail * 0.9 * horizontalTailVolume * tauE;
    const sm = staticMarginLaunchPct / 100;
    const cmReq = cm0 - clCruise * sm;
    const deflRad = -cmReq / cmDeltaE;
    cruiseTrimDeflectionDeg = (deflRad * 180) / Math.PI;
    trimWithinLimits = Math.abs(cruiseTrimDeflectionDeg) <= 15;
  }

  const notes: string[] = [];
  if (staticMarginLaunchPct !== null && staticMarginLaunchPct < 5) {
    notes.push(
      `Launch static margin (${staticMarginLaunchPct.toFixed(1)}% MAC) is below the 5–15% typical UAV range (Gundlach §4).`
    );
  }
  if (horizontalTailVolume !== null && layout === "conventional" && horizontalTailVolume < 0.35) {
    notes.push(
      `Horizontal tail volume (${horizontalTailVolume.toFixed(2)}) is below the 0.40–0.60 range typical for conventional UAVs (Keane Ch. 4).`
    );
  }
  if (verticalTailVolume !== null && verticalTailVolume < 0.025) {
    notes.push(
      `Vertical tail volume (${verticalTailVolume.toFixed(3)}) is below the 0.03–0.05 range typical for fixed-wing UAVs (Keane §4.9).`
    );
  }
  if (!hTail) {
    notes.push(
      "Tailless layout: pitch trim relies on wing reflex (e.g. NACA 23112) and elevon deflection."
    );
  }

  return {
    status: "ok",
    layout,
    innerPct,
    outerPct,
    aileronChordPct,
    elevatorChordPct,
    rollDerivativeClDa: clDa,
    steadyRollRateDegS,
    timeTo45DegS,
    rollTargetMet,
    neutralPointMm: neutralPointM * 1000,
    cgLaunchMm,
    cgLandingMm,
    staticMarginLaunchPct,
    staticMarginLandingPct,
    horizontalTailVolume,
    verticalTailVolume,
    cruiseTrimDeflectionDeg,
    trimWithinLimits,
    notes,
  };
}
