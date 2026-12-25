import { hoverBalance } from "./hover";
import { balance, equipment, setupId } from "./equipment";
import { largestCut, stretchHolding } from "./geometry";
import { cgLimits, cgKeys, clashes } from "./packaging";
import { installedPower } from "./powerSystem";
import {
  hasLiftRotors,
  liftChecks,
  liftMotors,
  selectedLift,
  tiltsFront,
} from "./liftSystem";
import { GRAVITY_MPS2, SECONDS_PER_HOUR } from "../../domain/constants";
import { altitudeProfile } from "./altitudeFields";
import { densityKgM3, flightModel, type EnergyResult } from "./energy";
import { ENERGY_FIELDS, PACK_POWER, RESERVE_SHARE } from "./energyFields";
import { evidenceFields, LAUNCH_SPEED, MAX_LIFT } from "./evidenceFields";
import { readChoice, type NumberField } from "./fields";
import {
  blockedBy,
  heaviestPayload,
  need,
  needGeometry,
  needShare,
  type Blocked,
  type Failed,
} from "./inputs";
import { landingOf, LAUNCH } from "./launchFields";
import { selectedHardware } from "./hardware";
import { envelopeMm, MOUNT, payloadPlan } from "./payloadFields";
import type { MassItem } from "./sizing";
import {
  AVIONICS_MASS,
  PROPULSION_SHARE,
  SPECIFIC_ENERGY,
  STRUCTURE_SHARE,
  SUBSYSTEMS_SHARE,
  USABLE_SHARE,
} from "./sizingFields";
import type { Draft } from "./study";

/** Largest change in mass between two rounds that counts as settled. */
const TOLERANCE = 1e-9;
const MAX_ROUNDS = 500;
/** Beyond this multiple of the fixed mass the loop is running away. */
const RUNAWAY = 1e4;

export type Finding = "met" | "not-met" | "not-checked";

export interface EvidenceItem {
  id: string;
  label: string;
  finding: Finding;
  detail: string;
  /** Not knowing this one stops the design from being compared. */
  blocksComparison?: boolean;
}

export interface Evaluation {
  status: "ok";
  /** With the heaviest payload of the flight aboard. */
  loadedKg: number;
  takeoffKg: number;
  batteryKg: number;
  items: MassItem[];
  energy: EnergyResult;
  stallKmh: number;
  evidence: EvidenceItem[];
  rounds: number;
  /** Relative change in mass at the last round. */
  residual: number;
  /** Every check that applies was made and met. */
  comparable: boolean;
}

export interface Unsettled {
  status: "not-converged";
  rounds: number;
}

export type EvaluationResult = Evaluation | Blocked | Failed | Unsettled;

/**
 * Solves x = next(x) by repeated substitution. Null means it ran away past
 * `limit`.
 */
export function settle(
  start: number,
  limit: number,
  next: (value: number) => number
): { value: number; rounds: number; residual: number } | null | "unsettled" {
  let value = start;
  for (let rounds = 1; rounds <= MAX_ROUNDS; rounds += 1) {
    const following = next(value);
    if (!(following < limit)) return null;
    const residual = Math.abs(following - value) / following;
    value = following;
    if (residual < TOLERANCE) return { value, rounds, residual };
  }
  return "unsettled";
}

/** Speed at which the wing can only just hold `massKg` up, in metres a second. */
export const stallSpeed = (
  massKg: number,
  wingAreaM2: number,
  maxLift: number,
  density: number
): number =>
  Math.sqrt((2 * massKg * GRAVITY_MPS2) / (density * wingAreaM2 * maxLift));

/** Lift-off margin over the stalling speed, as for a conventional takeoff. */
export const LAUNCH_MARGIN = 1.1;

/** Whether the payload box goes inside, judged on necessary limits only. */
function payloadFit(draft: Draft): EvidenceItem | null {
  if (!payloadPlan(draft).carriesLoad) return null;
  const sides = envelopeMm(draft);
  if (!sides || readChoice(draft, MOUNT) !== "internal") return null;
  const [length, width, height] = sides.map((side) => side / 1000);
  const { geometry } = needGeometry(draft);
  const { body, wing, thickness } = geometry;
  const item = { id: "payload-fit", label: "Payload fits inside" };
  if (body?.sections) {
    const { centre } = largestCut(body);
    const held = stretchHolding(body, [0, centre], [width, height]);
    const room = held ? held[1] - held[0] : 0;
    return {
      ...item,
      finding: room >= length ? "met" : "not-met",
      detail: held
        ? `The body takes the box's width and height for ${Math.round(
            room * 1000
          )} mm, and the box is ${Math.round(length * 1000)} mm long`
        : "No part of the body is as wide and as tall as the box",
    };
  }
  if (body) {
    // A box centred in an ellipsoid touches it at its corners first.
    const corner = Math.hypot(
      length / body.length,
      width / body.width,
      height / body.height
    );
    return {
      ...item,
      finding: corner <= 1 ? "met" : "not-met",
      detail: `The box reaches ${Math.round(corner * 100)}% of the way to the body surface`,
    };
  }
  const chord = wing?.stations[0].chord ?? 0;
  const depth = chord * (thickness ?? 0);
  return {
    ...item,
    finding: height <= depth && length <= chord ? "met" : "not-met",
    detail: `The root is ${Math.round(chord * 1000)} mm long and ${Math.round(
      depth * 1000
    )} mm deep at its thickest, the box ${Math.round(
      length * 1000
    )} by ${Math.round(height * 1000)} mm`,
  };
}

function liftEvidence(
  draft: Draft,
  energy: EnergyResult,
  stallKmh: number
): EvidenceItem[] {
  const maxLift = need(draft, MAX_LIFT);
  const phases = energy.packs.flatMap((pack) => pack.phases);
  const highest = Math.max(...phases.map((phase) => phase.liftCoefficient));
  const items: EvidenceItem[] = [
    {
      id: "cruise-lift",
      label: "Lift at cruise",
      finding: highest <= maxLift ? "met" : "not-met",
      detail: `Lift coefficient ${highest.toFixed(2)} needed, ${maxLift} at most`,
    },
  ];
  if (readChoice(draft, LAUNCH) !== "vtol") {
    const speed = need(draft, LAUNCH_SPEED);
    items.push({
      id: "launch-speed",
      label: "Launch above the stall",
      finding: speed >= LAUNCH_MARGIN * stallKmh ? "met" : "not-met",
      detail: `${Math.round(speed)} km/h at launch, ${Math.ceil(
        LAUNCH_MARGIN * stallKmh
      )} km/h needed for a tenth over the stall`,
    });
  }
  return items;
}

/** What nothing here can judge yet. Silence would read as a pass. */
function unchecked(draft: Draft, gaps: string[]): EvidenceItem[] {
  const item = (
    id: string,
    label: string,
    detail: string,
    blocksComparison = false
  ): EvidenceItem => ({
    id,
    label,
    detail,
    finding: "not-checked",
    blocksComparison,
  });
  const vertical =
    readChoice(draft, LAUNCH) === "vtol" || landingOf(draft) === "vertical";
  return [
    ...(vertical
      ? [
          item(
            "vertical-flight",
            "Vertical flight and transition",
            "No method here covers hover power or the change to wing-borne flight, and both can set the battery and motor size",
            true
          ),
        ]
      : []),
    ...(hasLiftRotors(draft) && !selectedLift(draft)
      ? [
          item(
            "lift-motors",
            "Lift motors",
            "Choose them on Equipment. Until then the takeoff mass leaves them out"
          ),
        ]
      : []),
    ...(tiltsFront(draft) && !selectedHardware(draft)
      ? [
          item(
            "tilting-motors",
            "Thrust of the tilting motors",
            "Choose a power system on Equipment. The front pair is part of it"
          ),
        ]
      : []),
    ...(gaps.includes("Takeoff run")
      ? [
          item(
            "takeoff-run",
            "Takeoff run",
            "Its energy and length are not worked out"
          ),
        ]
      : []),
    item(
      "balance",
      "Flight stability",
      "Checking centre of gravity against user limits does not establish stability."
    ),
    item(
      "control",
      "Trim and control",
      "Needs control surface sizes and an airfoil"
    ),
    item(
      "structure",
      "Strength and wing mass",
      "Structure is a fixed share of the mass, so a longer or thinner wing costs nothing here"
    ),
  ];
}

/**
 * Solves loaded mass and battery together. The battery is as big as the
 * hungriest charge with its reserve needs, or as the power limit needs if that
 * is more; a bigger battery makes a heavier aircraft, which needs more energy.
 */
export function evaluateFlight(
  draft: Draft,
  alsoNeeded: NumberField[] = []
): EvaluationResult {
  const blocked = blockedBy(draft, [
    ...ENERGY_FIELDS,
    ...evidenceFields(draft),
    ...alsoNeeded,
  ]);
  if (blocked) return blocked;

  const payloadKg = heaviestPayload(draft);
  const avionicsKg = need(draft, AVIONICS_MASS);
  const structure = needShare(draft, STRUCTURE_SHARE);
  const subsystems = needShare(draft, SUBSYSTEMS_SHARE);
  const installed = installedPower(draft);
  const propulsion = installed ? 0 : needShare(draft, PROPULSION_SHARE);
  const free = 1 - structure - subsystems - propulsion;
  const lift = selectedLift(draft);
  const liftKg = lift ? liftMotors(draft) * lift.kg : 0;
  const fixedKg =
    payloadKg + avionicsKg + (installed?.driveKg ?? 0) + liftKg;
  const tooHeavy: Failed = {
    status: "failed",
    message:
      "No mass closes. Each added kilogram of battery needs more than a kilogram of battery to carry it. Shorten the mission, improve the battery, lower the drag or reduce a mass share.",
  };
  if (free <= 0 || fixedKg <= 0)
    return {
      status: "failed",
      message:
        free <= 0
          ? "Structure, subsystems and propulsion add up to the whole aircraft, with nothing left to carry."
          : "With no payload and no avionics there is nothing to size the aircraft around.",
    };

  const wattHoursPerKg =
    (installed?.whPerKg ?? need(draft, SPECIFIC_ENERGY)) *
    needShare(draft, USABLE_SHARE) *
    (1 - needShare(draft, RESERVE_SHARE));
  const packPower = installed?.wattsPerKg ?? need(draft, PACK_POWER);
  const fly = flightModel(draft);
  if (typeof fly !== "function") return fly;
  const batteryFor = (loadedKg: number): number => {
    const flight = fly(loadedKg - payloadKg, 1);
    const drawn = Math.max(...flight.packs.map(({ drawnWh }) => drawnWh));
    const peak = Math.max(
      ...flight.packs.flatMap(({ phases }) => phases.map(({ peakW }) => peakW))
    );
    return Math.max(drawn / wattHoursPerKg, peak / packPower);
  };

  const solved = installed
    ? {
        value: (fixedKg + installed.kit.battery.kg) / free,
        rounds: 0,
        residual: 0,
      }
    : settle(
        fixedKg / free,
        fixedKg * RUNAWAY,
        (loadedKg) => (fixedKg + batteryFor(loadedKg)) / free
      );
  if (solved === null) return tooHeavy;
  if (solved === "unsettled")
    return { status: "not-converged", rounds: MAX_ROUNDS };

  const loadedKg = solved.value;
  const batteryKg = installed?.kit.battery.kg ?? loadedKg * free - fixedKg;
  const energy = fly(loadedKg - payloadKg, batteryKg);

  const { wingAreaM2 } = needGeometry(draft);
  const launchKg = payloadPlan(draft).phases[0].massKg ?? 0;
  const takeoffKg = loadedKg - payloadKg + launchKg;
  const { elevationM } = altitudeProfile(draft);
  const stallKmh =
    (stallSpeed(
      takeoffKg,
      wingAreaM2,
      need(draft, MAX_LIFT),
      densityKgM3(elevationM ?? 0)
    ) *
      SECONDS_PER_HOUR) /
    1000;

  const fit = payloadFit(draft);
  const evidence: EvidenceItem[] = [
    ...energy.checks.map(
      ({ id, label, passed, detail }): EvidenceItem => ({
        id,
        label,
        detail,
        finding: passed ? "met" : "not-met",
      })
    ),
    ...liftEvidence(draft, energy, stallKmh),
    ...(lift
      ? liftChecks(
          lift,
          installed?.kit ?? null,
          takeoffKg,
          tiltsFront(draft)
        ).map(
          ({ passed, ...check }): EvidenceItem => ({
            ...check,
            finding: passed ? "met" : "not-met",
          })
        )
      : []),
    ...(fit ? [fit] : []),
    ...unchecked(draft, energy.gaps),
  ];

  const result: Evaluation = {
    status: "ok",
    loadedKg,
    takeoffKg,
    batteryKg,
    energy,
    stallKmh,
    evidence,
    rounds: solved.rounds,
    residual: solved.residual,
    comparable: false,
    items: [
      { label: "Payload", kg: payloadKg },
      { label: "Battery", kg: batteryKg },
      { label: "Structure", kg: structure * loadedKg },
      { label: "Propulsion", kg: installed?.driveKg ?? propulsion * loadedKg },
      ...(lift ? [{ label: "Lift rotors", kg: liftKg }] : []),
      { label: "Subsystems", kg: subsystems * loadedKg },
      { label: "Avionics", kg: avionicsKg },
    ],
  };

  result.comparable = evidence.every(passes);
  return result;
}

function passes({ finding, blocksComparison }: EvidenceItem) {
  return finding !== "not-met" && !blocksComparison;
}

export function evaluate(
  draft: Draft,
  alsoNeeded: NumberField[] = []
): EvaluationResult {
  return checkAssembly(draft, evaluateFlight(draft, alsoNeeded));
}

// Installation changes affect clearance and balance but never change the
// mission power calculation. Do not mutate a cached flight result.
export function checkAssembly(
  draft: Draft,
  result: EvaluationResult
): EvaluationResult {
  if (result.status !== "ok") return result;
  const evidence = [...result.evidence];
  if (
    draft.choices.hardwareId ||
    draft.choices.equipmentSetup ||
    cgKeys.some((key) => draft.choices[key])
  ) {
    const { geometry } = needGeometry(draft);
    const parts = equipment(draft, geometry, result);
    const hits = clashes(draft, geometry, parts);
    evidence.push({
      id: "packaging",
      label: "Equipment clearance",
      finding: hits.length ? "not-met" : "not-checked",
      detail: hits.length
        ? hits.map((h) => h.message).join(" ")
        : "Checks cover confirmed boxes, outer wing and body envelopes, projected propeller spacing and propellers against the airframe. Skin thickness, spars, wiring and mounts need review.",
    });
    const loads = [parts, equipment(draft, geometry, result, true)];
    const x = loads.map(balance);
    if (selectedLift(draft) && draft.choices.equipmentSetup === setupId(draft)) {
      const density = densityKgM3(altitudeProfile(draft).elevationM ?? 0);
      const infeasible = loads.some((load, i) => {
        const cg = x[i];
        if (!cg) return false;
        const mass = load.reduce((sum, part) => sum + part.kg!, 0);
        return hoverBalance(load, cg, mass, density).status === "infeasible";
      });
      if (infeasible)
        evidence.push({
          id: "hover-balance",
          label: "Hover balance",
          finding: "not-met",
          detail: "The lift rotors cannot balance the launch or landing load within their bench thrust limits.",
        });
    }
    const limits = cgLimits(draft);
    const ready =
      draft.choices.equipmentSetup === setupId(draft) && x[0] && x[1] && limits;
    let finding: Finding = "not-checked";
    if (ready)
      finding = x.every(
        (p) => p![0] * 1000 >= ready[0] && p![0] * 1000 <= ready[1]
      )
        ? "met"
        : "not-met";
    evidence.push({
      id: "cg",
      label: "Longitudinal centre of gravity",
      finding,
      detail: ready
        ? "Launch and landing CG in mm, " +
          x.map((p) => (p![0] * 1000).toFixed(1)).join(" / ") +
          ". Limits " +
          ready.join(" to ") +
          " mm."
        : "Confirm positions and enter forward and aft limits on Equipment.",
      blocksComparison: !ready && cgKeys.some((key) => !!draft.choices[key]),
    });
  }
  return { ...result, evidence, comparable: evidence.every(passes) };
}

// The equipment editor can change many coordinates in a row. Keep the
// flight inputs stable through those edits, including their resolution state.
export function flightInputs(draft: Draft): Draft {
  const affectsFlight = (id: string) =>
    !id.startsWith("equipment.") &&
    !["equipmentSetup", "cgForwardMm", "cgAftMm", "payloadShape"].includes(id);
  return {
    ...draft,
    choices: Object.fromEntries(
      Object.entries(draft.choices).filter(([id]) => affectsFlight(id))
    ),
    provisional: draft.provisional.filter(affectsFlight),
  };
}
