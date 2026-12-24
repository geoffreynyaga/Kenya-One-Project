import { M_PER_FT } from "../../domain/constants";
import { ENGINE_CATALOG } from "../../data/srefEngines";

export type EngineType = "piston" | "turboprop" | "turbofan";

const INCH_M = M_PER_FT / 12;
const LB_TO_HP_MIN_OPPOSED = 60;
const LB_TO_HP_MAX_OPPOSED = 500;
const SHP_MIN_TURBOPROP = 400;
const SHP_MAX_TURBOPROP = 5000;

/**
 * Minimum clearance between the rear of a piston engine and the firewall.
 * Gudmundsson, General Aviation Aircraft Design (2013), ch. 7, p. 212, Fig. 7-17.
 */
export const FIREWALL_MIN_CLEARANCE_M = 6 * INCH_M;

/**
 * Typical piston engine mount truss length forward of the firewall as a
 * fraction of engine length.
 * Raymer, Aircraft Design: A Conceptual Approach (6th ed., 2018), ch. 10, pp. 322-323, Fig. 10.27.
 */
export const TYPICAL_MOUNT_LENGTH_RATIO = 0.5;

/**
 * FAR Part 23 § 23.925 propeller clearances.
 * Sadraey, Aircraft Design: A Systems Engineering Approach (Wiley, 2012), ch. 8, p. 451;
 * Raymer, Aircraft Design (6th ed., 2018), ch. 10, pp. 314-315.
 */
export const PROP_CLEARANCE = {
  groundTricycleM: 7 * INCH_M,
  groundTailwheelM: 9 * INCH_M,
  waterM: 18 * INCH_M,
  radialStructuralM: 1 * INCH_M,
  longitudinalBladeM: 0.5 * INCH_M,
} as const;

export type EngineMount =
  | "nose-buried"
  | "rear-buried"
  | "wing-pod"
  | "under-wing-pod"
  | "rear-fuselage-pod"
  | "over-fuselage-pod"
  | "over-wing-pod";

export const MOUNT_LABELS: Record<EngineMount, string> = {
  "nose-buried": "Buried in fuselage nose (tractor)",
  "rear-buried": "Buried in rear fuselage",
  "wing-pod": "Podded on the wing",
  "under-wing-pod": "Podded under the wing",
  "rear-fuselage-pod": "Podded beside rear fuselage",
  "over-fuselage-pod": "Podded over the fuselage",
  "over-wing-pod": "Podded over the wing",
};

export interface EngineMetadata {
  engineType: EngineType;
  cylinders?: 4 | 6;
  thrustLbf: number | null;
  ratedHp: number;
}

export interface EngineEnvelopeEstimate {
  lengthM: number;
  heightM: number;
  widthM: number;
  cylindrical: boolean;
  inRange: boolean;
  summary: string;
  citation: string;
}

export interface PlacementRecommendation {
  mount: EngineMount;
  alternates: EngineMount[];
  summary: string;
  rule: string;
  citation: string;
}

/**
 * Look up engine category, cylinder count (for opposed pistons) and static
 * thrust from the shared engine catalog.
 */
export function lookupEngineMetadata(
  name: string,
  ratedHp: number
): EngineMetadata {
  const row = ENGINE_CATALOG.find((e) => e.name === name);
  const engineType: EngineType = row?.engine_type ?? "piston";
  let cylinders: 4 | 6 | undefined;
  if (engineType === "piston") {
    if (/(?:^|[^0-9])(470|520|540|550)(?:[^0-9]|$)/.test(name)) cylinders = 6;
    else if (/(?:^|[^0-9])(200|320|360|912|914|915)(?:[^0-9]|$)/.test(name))
      cylinders = 4;
  }
  return {
    engineType,
    cylinders,
    thrustLbf: row?.thrust_lbf ?? null,
    ratedHp: row?.hp ?? ratedHp,
  };
}

/**
 * Statistical engine envelope estimate for conceptual layout.
 *
 * Piston (horizontally opposed) and turboprop:
 *   Raymer, Aircraft Design: A Conceptual Approach (6th ed., 2018),
 *   ch. 10, Table 10.4, p. 321.
 *
 * Nonafterburning turbofan / jet:
 *   Raymer, Aircraft Design: A Conceptual Approach (6th ed., 2018),
 *   ch. 10, Eqs. (10.5)-(10.6), p. 284 (using nominal M = 0.8 and BPR = 4
 *   when cycle parameters are not yet settled).
 */
export function estimateEngineEnvelope(
  meta: EngineMetadata
): EngineEnvelopeEstimate | null {
  if (meta.engineType === "piston") {
    const bhp = meta.ratedHp;
    if (!(bhp > 0)) return null;
    const lengthFt = 0.32 * bhp ** 0.424;
    // Raymer Table 10.4: Width 2.6-2.8 ft, Height 1.8-2.1 ft (midpoint used for estimate).
    const widthFt = 2.7;
    const heightFt = 1.95;
    const inRange = bhp >= LB_TO_HP_MIN_OPPOSED && bhp <= LB_TO_HP_MAX_OPPOSED;
    return {
      lengthM: lengthFt * M_PER_FT,
      heightM: heightFt * M_PER_FT,
      widthM: widthFt * M_PER_FT,
      cylindrical: false,
      inRange,
      summary: `${(lengthFt * M_PER_FT).toFixed(2)} × ${(heightFt * M_PER_FT).toFixed(2)} × ${(widthFt * M_PER_FT).toFixed(2)} m`,
      citation:
        "Raymer, Aircraft Design (6th ed., 2018), ch. 10, Table 10.4, p. 321. Opposed piston (60–500 bhp): L = 0.32·bhp^0.424 ft, W = 2.6–2.8 ft, H = 1.8–2.1 ft.",
    };
  }
  if (meta.engineType === "turboprop") {
    const shp = meta.ratedHp;
    if (!(shp > 0)) return null;
    const lengthFt = 0.35 * shp ** 0.373;
    const diameterFt = 0.8 * shp ** 0.12;
    const inRange = shp >= SHP_MIN_TURBOPROP && shp <= SHP_MAX_TURBOPROP;
    const dM = diameterFt * M_PER_FT;
    return {
      lengthM: lengthFt * M_PER_FT,
      heightM: dM,
      widthM: dM,
      cylindrical: true,
      inRange,
      summary: `${(lengthFt * M_PER_FT).toFixed(2)} m long × ${dM.toFixed(2)} m dia`,
      citation:
        "Raymer, Aircraft Design (6th ed., 2018), ch. 10, Table 10.4, p. 321. Turboprop (400–5000 shp): L = 0.35·shp^0.373 ft, D = 0.8·shp^0.120 ft.",
    };
  }
  if (meta.engineType === "turbofan") {
    const thrustLb = meta.thrustLbf ?? 0;
    if (!(thrustLb > 0)) return null;
    const mach = 0.8;
    const bpr = 4.0;
    const lengthFt = 0.185 * thrustLb ** 0.4 * mach ** 0.2;
    const diameterFt = 0.033 * thrustLb ** 0.5 * Math.exp(0.04 * bpr);
    const dM = diameterFt * M_PER_FT;
    return {
      lengthM: lengthFt * M_PER_FT,
      heightM: dM,
      widthM: dM,
      cylindrical: true,
      inRange: true,
      summary: `${(lengthFt * M_PER_FT).toFixed(2)} m long × ${dM.toFixed(2)} m dia`,
      citation:
        "Raymer, Aircraft Design (6th ed., 2018), ch. 10, Eqs. (10.5)–(10.6), p. 284. Nonafterburning jet (nominal M = 0.8, BPR = 4): L = 0.185·T^0.4·M^0.2 ft, D = 0.033·T^0.5·e^(0.04·BPR) ft.",
    };
  }
  return null;
}

/**
 * Standard engine location recommendation by aircraft category, engine type,
 * and engine count.
 *
 * Source: Sadraey, Aircraft Design: A Systems Engineering Approach
 * (Wiley, 2012), ch. 8, Table 8.8, p. 449; cross-checked with
 * Gudmundsson (2013), ch. 4, Fig. 4-16, p. 90 and Raymer (6th ed., 2018),
 * ch. 10, Fig. 10.25, p. 314.
 */
export function recommendedEnginePlacement(
  aircraftType: string,
  engineType: EngineType,
  engineCount: number,
  mtowLb: number | null = null
): PlacementRecommendation {
  const cite =
    "Sadraey, Aircraft Design: A Systems Engineering Approach (Wiley, 2012), ch. 8, Table 8.8, p. 449.";

  if (aircraftType === "Flying_Boat") {
    if (engineCount === 1) {
      return {
        mount: "over-fuselage-pod",
        alternates: ["nose-buried", "rear-buried"],
        summary: MOUNT_LABELS["over-fuselage-pod"],
        rule: "Single-engine amphibian / flying boat: podded above the fuselage to maintain at least 18 in water clearance.",
        citation: cite,
      };
    }
    return {
      mount: "over-wing-pod",
      alternates: ["wing-pod", "rear-fuselage-pod"],
      summary: MOUNT_LABELS["over-wing-pod"],
      rule: "Multi-engine amphibian / flying boat: podded above the wing to protect propellers and intakes from spray.",
      citation: cite,
    };
  }

  if (aircraftType === "SailPlane_Powered") {
    return {
      mount: "over-fuselage-pod",
      alternates: ["nose-buried", "rear-buried"],
      summary: MOUNT_LABELS["over-fuselage-pod"],
      rule: "Motor-glider: mounted over the fuselage behind the pilot seat (or nose-mounted tractor).",
      citation: cite,
    };
  }

  if (aircraftType === "Agricultural") {
    return {
      mount: "nose-buried",
      alternates: ["wing-pod"],
      summary: MOUNT_LABELS["nose-buried"],
      rule: "Agricultural aircraft: prop-driven engine buried in the fuselage nose ahead of the hopper and cockpit.",
      citation: cite,
    };
  }

  if (aircraftType === "Jet_Fighter" || aircraftType === "Jet_Trainer") {
    return {
      mount: "rear-buried",
      alternates:
        engineCount === 2 ? ["rear-fuselage-pod", "under-wing-pod"] : [],
      summary: MOUNT_LABELS["rear-buried"],
      rule: "Fighter / jet trainer: jet engine buried in the rear fuselage with side or under-wing inlets.",
      citation: cite,
    };
  }

  if (aircraftType === "Jet_Transport") {
    if (engineCount === 2) {
      const lightTransport = mtowLb !== null && mtowLb < 25000;
      return lightTransport
        ? {
            mount: "rear-fuselage-pod",
            alternates: ["under-wing-pod", "over-wing-pod"],
            summary: MOUNT_LABELS["rear-fuselage-pod"],
            rule: "Twin-engine light jet transport: podded beside the rear fuselage on pylons.",
            citation: cite,
          }
        : {
            mount: "under-wing-pod",
            alternates: ["rear-fuselage-pod", "over-wing-pod"],
            summary: MOUNT_LABELS["under-wing-pod"],
            rule: "Twin-engine medium/large jet transport: podded under the wing on pylons for wing bending relief and ground access.",
            citation: cite,
          };
    }
    return {
      mount: "under-wing-pod",
      alternates: ["rear-fuselage-pod"],
      summary: MOUNT_LABELS["under-wing-pod"],
      rule: "Multi-engine jet transport: podded under the wing.",
      citation: cite,
    };
  }

  if (aircraftType === "Military_cargo_or_bomber") {
    return engineType === "turbofan"
      ? {
          mount: "under-wing-pod",
          alternates: ["over-wing-pod", "rear-fuselage-pod"],
          summary: MOUNT_LABELS["under-wing-pod"],
          rule: "Multi-engine jet cargo / bomber: podded under the wing.",
          citation: cite,
        }
      : {
          mount: "wing-pod",
          alternates: ["over-wing-pod"],
          summary: MOUNT_LABELS["wing-pod"],
          rule: "Multi-engine turboprop cargo: podded on the wing.",
          citation: cite,
        };
  }

  if (aircraftType === "Twin_Turboprop" || aircraftType === "GA_Twin") {
    if (engineType === "turbofan") {
      return {
        mount: "rear-fuselage-pod",
        alternates: ["under-wing-pod", "over-wing-pod"],
        summary: MOUNT_LABELS["rear-fuselage-pod"],
        rule: "Twin-engine light jet: podded beside the rear fuselage.",
        citation: cite,
      };
    }
    return {
      mount: "wing-pod",
      alternates: ["over-wing-pod"],
      summary: MOUNT_LABELS["wing-pod"],
      rule: "Twin-engine light GA / turboprop: podded on the wing in symmetric nacelles with propellers ahead of the leading edge.",
      citation: cite,
    };
  }

  // Single-engine GA, homebuilts, UAVs, or fallback by count and engine type
  if (engineCount >= 2) {
    if (engineType === "turbofan") {
      return {
        mount: "rear-fuselage-pod",
        alternates: ["under-wing-pod", "over-wing-pod"],
        summary: MOUNT_LABELS["rear-fuselage-pod"],
        rule: "Twin jet: podded beside the rear fuselage (light) or under the wing (medium/large).",
        citation: cite,
      };
    }
    return {
      mount: "wing-pod",
      alternates: ["over-wing-pod"],
      summary: MOUNT_LABELS["wing-pod"],
      rule: "Twin prop-driven aircraft: podded on the wing.",
      citation: cite,
    };
  }

  if (engineType === "turbofan") {
    return {
      mount: "rear-buried",
      alternates: ["over-fuselage-pod"],
      summary: MOUNT_LABELS["rear-buried"],
      rule: "Single-engine jet: buried in the rear fuselage behind the cabin (or dorsal pod over the fuselage).",
      citation: cite,
    };
  }

  return {
    mount: "nose-buried",
    alternates: ["rear-buried", "over-fuselage-pod"],
    summary: MOUNT_LABELS["nose-buried"],
    rule: "Single-engine light GA with aft tail: prop-driven engine buried in the fuselage nose (tractor), ahead of the firewall.",
    citation: cite,
  };
}

/** Valid mount options for a given engine count and engine type. */
export function allowedMounts(
  engineCount: number,
  engineType: EngineType
): EngineMount[] {
  if (engineCount === 1) {
    return engineType === "turbofan"
      ? ["rear-buried", "over-fuselage-pod"]
      : ["nose-buried", "rear-buried", "over-fuselage-pod"];
  }
  return engineType === "turbofan"
    ? ["under-wing-pod", "rear-fuselage-pod", "over-wing-pod"]
    : ["wing-pod", "over-wing-pod", "under-wing-pod", "rear-fuselage-pod"];
}

/**
 * Estimate the firewall station (metres aft of the nose) for a tractor
 * engine buried in the fuselage nose.
 *
 * Uses the greater of the Gudmundsson Fig. 7-17 minimum 6 in rear clearance
 * and Raymer Fig. 10.27 typical mount allowance (capped at 0.35 m for small
 * installations so it stays proportional on compact airframes).
 */
export function estimatedFirewallX(
  propPlaneX: number,
  engineLengthM: number
): number {
  const mountAllowance = Math.max(
    FIREWALL_MIN_CLEARANCE_M,
    Math.min(engineLengthM * TYPICAL_MOUNT_LENGTH_RATIO, 0.38)
  );
  return propPlaneX + engineLengthM + mountAllowance;
}
