import { z } from "zod";

import { altitudeProfile } from "./altitudeFields";
import {
  dynamicViscosityPaS,
  selectedAirfoil,
  speedOfSoundMps,
} from "./airfoil";
import { boomPairs, readBoom } from "./boom";
import { geometryOf, type Surface } from "./designFields";
import { densityKgM3 } from "./energy";
import { equipment } from "./equipment";
import { readChoice, readNumber, type NumberField } from "./fields";
import {
  bodyWettedArea,
  bodyWidthAt,
  meanChord,
  sideArea,
  trueArea,
  wettedFactor,
} from "./geometry";
import { LAUNCH } from "./launchFields";
import {
  hasLiftRotors,
  LIFT_ROTORS,
  liftMotors,
  selectedLift,
} from "./liftSystem";
import { envelopeMm, MOUNT, payloadPlan } from "./payloadFields";
import { CRUISE_SPEED, FRICTION } from "./sizingFields";
import type { Draft } from "./study";

const pct = z
  .number()
  .nonnegative("Enter 0 or more.")
  .max(100, "Keep the share at or below 100.");

export const WING_LAMINAR_SHARE: NumberField = {
  id: "dragWingLaminar",
  kind: "number",
  step: "drag",
  label: "Wing laminar share",
  unit: "%",
  optional: true,
  schema: pct,
  hint: "Share of wing chord with laminar boundary layer before transition. Leave blank for 25% (smooth composite UAV wing).",
  typical: "15 to 40% for smooth composite or foam UAV wings at Re 100k–500k",
  cite: "Raymer, Aircraft Design, 6th ed., §12.5.3; Gundlach, §5.4",
};

export const BODY_LAMINAR_SHARE: NumberField = {
  id: "dragBodyLaminar",
  kind: "number",
  step: "drag",
  label: "Body laminar share",
  unit: "%",
  optional: true,
  schema: pct,
  hint: "Share of fuselage length with laminar flow. Leave blank for 10%.",
  typical: "5 to 15% for smooth drone fuselages",
  cite: "Raymer, Aircraft Design, 6th ed., §12.5.3",
};

export const EXCRESCENCE_SHARE: NumberField = {
  id: "dragExcrescence",
  kind: "number",
  step: "drag",
  label: "Leakage and misc",
  unit: "%",
  optional: true,
  schema: pct,
  hint: "Allowance for control horns, gaps, antennae, and fasteners on top of component drag. Leave blank for 5%.",
  typical: "5 to 10% for fixed-wing UAVs",
  cite: "Raymer, Aircraft Design, 6th ed., §12.5.9",
};

export const DRAG_FIELDS = [
  WING_LAMINAR_SHARE,
  BODY_LAMINAR_SHARE,
  EXCRESCENCE_SHARE,
];

export interface DragItem {
  id: string;
  label: string;
  reynolds: number | null;
  cf: number | null;
  formFactor: number | null;
  wettedM2: number | null;
  cd0: number;
  note: string;
}

export interface DragBuildup {
  status: "ok";
  items: DragItem[];
  subtotalCd0: number;
  excrescenceCd0: number;
  totalCd0: number;
  equivalentCfe: number;
  enteredCfe: number | null;
  cruiseMach: number;
  wingMacRe: number;
  altitudeM: number;
  wingAreaM2: number;
  wettedM2: number;
}

export interface DragBlocked {
  status: "blocked";
  message: string;
}

/** Mixed laminar (Blasius) + turbulent (Prandtl-Schlichting) flat-plate Cf. */
export function mixedSkinFriction(
  re: number,
  mach: number,
  laminarFraction: number
): number {
  const safeRe = Math.max(re, 1e3);
  const cfLam = 1.328 / Math.sqrt(safeRe);
  const cfTurb =
    0.455 / (Math.log10(safeRe) ** 2.58 * (1 + 0.144 * mach * mach) ** 0.65);
  return laminarFraction * cfLam + (1 - laminarFraction) * cfTurb;
}

/** Raymer 6th ed., Eq. 12.30 lifting-surface form factor. */
export function surfaceFormFactor(
  tc: number,
  maxThicknessX: number,
  mach: number,
  sweepDeg: number
): number {
  const sweepRad = (sweepDeg * Math.PI) / 180;
  const machTerm = mach > 0.05 ? 1.34 * mach ** 0.18 * Math.cos(sweepRad) ** 0.28 : 1;
  return (1 + (0.6 / maxThicknessX) * tc + 100 * tc ** 4) * Math.max(1, machTerm);
}

/** Raymer 6th ed., Eq. 12.31 fuselage form factor from fineness ratio f = L/D. */
export function fuselageFormFactor(fineness: number): number {
  const f = Math.max(1.5, fineness);
  return 1 + 60 / f ** 3 + f / 400;
}

function surfaceMidSweepDeg(surface: Surface): number {
  const root = surface.stations[0];
  const tip = surface.stations[surface.stations.length - 1];
  if (tip.y <= 0) return 0;
  const dx = tip.x + 0.3 * tip.chord - (root.x + 0.3 * root.chord);
  return (Math.atan2(dx, tip.y) * 180) / Math.PI;
}

/**
 * Component parasite drag build-up in SI adapted for fixed-wing and VTOL UAVs
 * (Raymer Ch. 12 & Gundlach Ch. 5). Excludes manned cockpit and piston cooling drag.
 */
export function dragBuildup(draft: Draft): DragBuildup | DragBlocked {
  const geometry = geometryOf(draft);
  if (
    !geometry.wing ||
    geometry.areaM2 === null ||
    geometry.wettedM2 === null ||
    geometry.thickness === null
  ) {
    return {
      status: "blocked",
      message: "Complete the wing geometry on Design to run the drag build-up.",
    };
  }
  const speed = readNumber(draft, CRUISE_SPEED);
  if (speed.status !== "ok") {
    return {
      status: "blocked",
      message: "Enter cruise airspeed on Sizing to compute Reynolds numbers.",
    };
  }

  const { elevationM, phases } = altitudeProfile(draft);
  const altM = Math.min(
    11000,
    Math.max(0, (elevationM ?? 0) + Math.max(0, ...phases.map((p) => p.heightM ?? 0)))
  );
  const speedMps = speed.value / 3.6;
  const rho = densityKgM3(altM);
  const mu = dynamicViscosityPaS(altM);
  const mach = speedMps / speedOfSoundMps(altM);
  const sRef = geometry.areaM2;

  const wingLam =
    (readNumber(draft, WING_LAMINAR_SHARE).status === "ok"
      ? (readNumber(draft, WING_LAMINAR_SHARE) as { status: "ok"; value: number }).value
      : 25) / 100;
  const bodyLam =
    (readNumber(draft, BODY_LAMINAR_SHARE).status === "ok"
      ? (readNumber(draft, BODY_LAMINAR_SHARE) as { status: "ok"; value: number }).value
      : 10) / 100;
  const excShare =
    (readNumber(draft, EXCRESCENCE_SHARE).status === "ok"
      ? (readNumber(draft, EXCRESCENCE_SHARE) as { status: "ok"; value: number }).value
      : 5) / 100;

  const airfoil = selectedAirfoil(draft, geometry.thickness * 100);
  const xcMax = airfoil.section?.maxThicknessPosition ?? 0.3;
  const tc = geometry.thickness;
  const wetMult = wettedFactor(tc);
  const items: DragItem[] = [];

  const addSurface = (surface: Surface, interference: number) => {
    const mac = meanChord(surface.stations).chord;
    const root = surface.stations[0];
    const covered =
      !surface.vertical && geometry.body
        ? bodyWidthAt(geometry.body, root.x + root.chord / 2) / 2
        : 0;
    const exposed = surface.vertical
      ? sideArea(surface.stations, 0)
      : trueArea(2 * sideArea(surface.stations, covered), surface.dihedralDeg);
    const swet = wetMult * exposed;
    const re = (rho * speedMps * mac) / mu;
    const cf = mixedSkinFriction(re, mach, wingLam);
    const ff = surfaceFormFactor(tc, xcMax, mach, surfaceMidSweepDeg(surface));
    const cd0 = (cf * ff * interference * swet) / sRef;
    items.push({
      id: surface.id,
      label: surface.label,
      reynolds: re,
      cf,
      formFactor: ff,
      wettedM2: swet,
      cd0,
      note: `Q = ${interference.toFixed(2)}`,
    });
    return re;
  };

  const wingMacRe = addSurface(geometry.wing, 1.0);
  for (const surface of geometry.surfaces) {
    addSurface(surface, 1.04);
  }

  if (geometry.body) {
    const { body } = geometry;
    const swet = bodyWettedArea(body);
    const dEq = Math.sqrt(body.width * body.height);
    const fineness = body.length / dEq;
    const re = (rho * speedMps * body.length) / mu;
    const cf = mixedSkinFriction(re, mach, bodyLam);
    const ff = fuselageFormFactor(fineness);
    const cd0 = (cf * ff * 1.0 * swet) / sRef;
    items.push({
      id: "fuselage",
      label: "Fuselage",
      reynolds: re,
      cf,
      formFactor: ff,
      wettedM2: swet,
      cd0,
      note: `f = ${fineness.toFixed(1)}`,
    });
  }

  // VTOL lift booms and stopped lift propellers in forward cruise.
  if (hasLiftRotors(draft)) {
    const boom = readBoom(draft);
    const parts = equipment(draft, geometry, null);
    const pairs = boomPairs(parts);
    if (boom.status === "ok" && pairs.length > 0) {
      const boomLen = pairs.reduce(
        (sum, [front, rear]) =>
          sum + Math.hypot(...front.point.map((at, i) => rear.point[i] - at)),
        0
      );
      const d = boom.tube.outerMm / 1000;
      const swet = Math.PI * d * boomLen;
      const re = (rho * speedMps * (boomLen / pairs.length)) / mu;
      const cf = mixedSkinFriction(re, mach, 0.1);
      const ff = fuselageFormFactor((boomLen / pairs.length) / d);
      // Add modest frontal drag for boom ends + motor pods (Raymer Table 12.6).
      const podArea = LIFT_ROTORS * (Math.PI * (d * 1.5) ** 2);
      const cd0 = (cf * ff * 1.1 * swet + 0.35 * podArea) / sRef;
      items.push({
        id: "booms",
        label: "VTOL booms and pods",
        reynolds: re,
        cf,
        formFactor: ff,
        wettedM2: swet,
        cd0,
        note: `${pairs.length} booms, ${LIFT_ROTORS} pods`,
      });
    }

    const lift = selectedLift(draft);
    if (lift) {
      // Stopped 2-blade lift propellers aligned or cross-flow (~10% solidity, CD ~ 1.1, Gundlach Ch. 5).
      const discArea = Math.PI * (lift.propDiameterMm / 2000) ** 2;
      const bladeFrontal = liftMotors(draft) * discArea * 0.035;
      const cd0 = (1.1 * bladeFrontal) / sRef;
      items.push({
        id: "stopped-rotors",
        label: "Stopped lift propellers",
        reynolds: null,
        cf: null,
        formFactor: null,
        wettedM2: null,
        cd0,
        note: `${liftMotors(draft)}× ${Math.round(lift.propDiameterMm)} mm stopped blades`,
      });
    }
  }

  // External payload / gimbal turret drag when not carried internally.
  const mount = readChoice(draft, MOUNT);
  const env = envelopeMm(draft);
  if (payloadPlan(draft).carriesLoad && mount && mount !== "internal" && env) {
    const frontalM2 = (env[1] / 1000) * (env[2] / 1000);
    const cdPi = 0.5; // Semi-faired external camera/gimbal turret (Raymer Table 12.6)
    items.push({
      id: "external-payload",
      label: "External payload",
      reynolds: null,
      cf: null,
      formFactor: null,
      wettedM2: null,
      cd0: (cdPi * frontalM2) / sRef,
      note: `CDπ = ${cdPi}, frontal ${(frontalM2 * 1e4).toFixed(0)} cm²`,
    });
  }

  // Fixed landing gear drag for runway-launched UAVs (Raymer Table 12.6).
  if (readChoice(draft, LAUNCH) === "wheels") {
    const gearCd0 = 0.004;
    items.push({
      id: "landing-gear",
      label: "Fixed landing gear",
      reynolds: null,
      cf: null,
      formFactor: null,
      wettedM2: null,
      cd0: gearCd0,
      note: "Typical fixed UAV tricycle allowance",
    });
  }

  const subtotalCd0 = items.reduce((sum, item) => sum + item.cd0, 0);
  const excrescenceCd0 = subtotalCd0 * excShare;
  const totalCd0 = subtotalCd0 + excrescenceCd0;
  const equivalentCfe = (totalCd0 * sRef) / geometry.wettedM2;
  const entered = readNumber(draft, FRICTION);

  return {
    status: "ok",
    items,
    subtotalCd0,
    excrescenceCd0,
    totalCd0,
    equivalentCfe,
    enteredCfe: entered.status === "ok" ? entered.value : null,
    cruiseMach: mach,
    wingMacRe,
    altitudeM: altM,
    wingAreaM2: sRef,
    wettedM2: geometry.wettedM2,
  };
}
