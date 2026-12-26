import { nacaSection, type NacaSection } from "../../domain/naca";
import { ALTITUDE_UNIT, altitudeProfile } from "./altitudeFields";
import type { Geometry } from "./designFields";
import { densityKgM3 } from "./energy";
import { readNumber } from "./fields";
import { CRUISE_SPEED } from "./sizingFields";
import type { Draft } from "./study";

export const AIRFOIL_KEY = "airfoilDesignation";

export interface AirfoilPreset {
  designation: string;
  note: string;
}

export const UAV_AIRFOIL_PRESETS: readonly AirfoilPreset[] = [
  { designation: "2412", note: "General conventional wing" },
  { designation: "4412", note: "Higher lift conventional wing" },
  { designation: "23012", note: "Low pitching moment" },
  { designation: "23112", note: "Reflexed, for flying wing or BWB" },
  { designation: "0012", note: "Symmetric baseline" },
];

/** Standard-day troposphere temperature (K) and Sutherland dynamic viscosity (Pa·s). */
export function dynamicViscosityPaS(altitudeM: number): number {
  const clamped = Math.max(0, Math.min(11000, altitudeM));
  const tempK = 288.15 - 0.0065 * clamped;
  return (1.458e-6 * tempK ** 1.5) / (tempK + 110.4);
}

/** Standard-day speed of sound in the troposphere (m/s). */
export function speedOfSoundMps(altitudeM: number): number {
  const clamped = Math.max(0, Math.min(11000, altitudeM));
  const tempK = 288.15 - 0.0065 * clamped;
  return Math.sqrt(1.4 * 287.05287 * tempK);
}

/** Reads the selected NACA 4- or 5-digit section, defaulting to symmetric NACA 00XX from wing thickness. */
export function selectedAirfoil(draft: Draft, thicknessPct: number | null): {
  section: NacaSection | null;
  designation: string;
  isDefault: boolean;
  error: string | null;
} {
  const raw = draft.choices[AIRFOIL_KEY]?.trim() ?? "";
  if (!raw) {
    const tc = Math.min(40, Math.max(4, Math.round(thicknessPct ?? 12)));
    const fallback = `00${String(tc).padStart(2, "0")}`;
    return {
      section: nacaSection(fallback),
      designation: fallback,
      isDefault: true,
      error: null,
    };
  }
  try {
    return {
      section: nacaSection(raw),
      designation: raw.toUpperCase().replace(/^NACA\s*/i, ""),
      isDefault: false,
      error: null,
    };
  } catch (err) {
    return {
      section: null,
      designation: raw,
      isDefault: false,
      error: err instanceof Error ? err.message : "Unsupported NACA designation.",
    };
  }
}

export interface WingReynolds {
  altitudeM: number;
  speedMps: number;
  mach: number;
  rootRe: number;
  macRe: number;
  tipRe: number;
  lowReWarning: boolean;
}

/** Wing Reynolds numbers at root, MAC, and tip at the study's cruise speed and altitude. */
export function wingReynolds(draft: Draft, geometry: Geometry): WingReynolds | null {
  if (!geometry.wing || !geometry.mac) return null;
  const speed = readNumber(draft, CRUISE_SPEED);
  if (speed.status !== "ok") return null;
  const { elevationM, phases, conflicts } = altitudeProfile(draft);
  // Never treat an unresolved altitude as sea level or clamp it into the model.
  if (
    elevationM === null ||
    !phases.length ||
    conflicts.length ||
    draft.provisional.includes(ALTITUDE_UNIT.id)
  ) return null;
  let highest = 0;
  for (const phase of phases) {
    if (phase.heightM === null) return null;
    highest = Math.max(highest, phase.heightM);
  }
  const altM = elevationM + highest;
  if (altM < 0 || altM > 11000) return null;
  const speedMps = speed.value / 3.6;
  const rho = densityKgM3(altM);
  const mu = dynamicViscosityPaS(altM);
  const reAt = (chordM: number) => (rho * speedMps * chordM) / mu;
  const rootChord = geometry.wing.stations[0].chord;
  const tipChord = geometry.wing.stations[geometry.wing.stations.length - 1].chord;
  const rootRe = reAt(rootChord);
  const macRe = reAt(geometry.mac.chord);
  const tipRe = reAt(tipChord);
  return {
    altitudeM: altM,
    speedMps,
    mach: speedMps / speedOfSoundMps(altM),
    rootRe,
    macRe,
    tipRe,
    lowReWarning: tipRe < 200_000,
  };
}
