import {
  GRAVITY_MPS2,
  KG_PER_LB,
  M_PER_FT,
  SECONDS_PER_HOUR,
} from "../../domain/constants";
import {
  altitudeUnit,
  CEILING,
  CEILING_DATUM,
  CRUISE_ALTITUDES,
  CRUISE_DATUM,
  LAUNCH_ELEVATION,
} from "./altitudeFields";
import { BODY_SECTIONS } from "./bodySections";
import { BOOM_MATERIAL, BOOM_OUTER, BOOM_WALL } from "./boom";
import {
  asksOutline,
  BODY,
  BREAK_CHORD,
  BREAK_SHARE,
  DIHEDRAL,
  FIN,
  FOREPLANE,
  geometryOf,
  hasBreak,
  OUTER_SWEEP,
  OUTLINE,
  ROOT_CHORD,
  SPAN,
  SWEEP,
  TAILPLANE,
  THICKNESS,
  TIP_CHORD,
  hasSections,
} from "./designFields";
import { densityKgM3 } from "./energy";
import {
  AUXILIARY_POWER,
  CLIMB_RATE,
  HEADWIND,
  HOVER_FM,
  HOVER_TIME_S,
  PACK_POWER,
  RESERVE_SHARE,
} from "./energyFields";
import {
  ENGINE_INSTALL_KG,
  installationKg,
  isPetrol,
  selectedEngine,
} from "./engine";
import { evaluate, LAUNCH_MARGIN } from "./evaluate";
import { LAUNCH_SPEED, MAX_LIFT } from "./evidenceFields";
import {
  readChoice,
  readNumber,
  toText,
  writeChoices,
  type FieldSpec,
  type NumberField,
} from "./fields";
import { fuselageOf } from "./fuselages";
import { meanChord, stationsOf } from "./geometry";
import { LAUNCH } from "./launchFields";
import {
  referenceDimensions,
  referenceFuselage,
  startingTaper,
} from "./referenceAirframes";
import { LAYOUT, MATERIAL_ID } from "./layoutFields";
import { coveringOf } from "./materials";
import {
  benchFigureOfMerit,
  hasLiftRotors,
  LIFT_SYSTEMS,
  selectedLift,
} from "./liftSystem";
import { SPAN_LIMIT } from "./limitFields";
import { hasPhase, phasesOf, PROFILE, ROLE } from "./missionFields";
import {
  collects,
  COLLECTED_MASS,
  DELIVERED_MASS,
  delivers,
  ENVELOPE,
  envelopeMm,
  MOUNT,
  PAYLOAD_EVENT,
  PAYLOAD_MASS,
  payloadPlan,
} from "./payloadFields";
import { OUTBOUND_KM, PACK, RETURN_KM } from "./rangeFields";
import { fieldsOf } from "./requirements";
import {
  RIB_GAP_BODY,
  RIB_GAP_TIP,
  RIB_MATERIAL,
  RIB_THICKNESS,
} from "./ribs";
import { METHOD, REACH } from "./searchFields";
import {
  AVIONICS_MASS,
  BSFC_G_KWH,
  CRUISE_SPEED,
  PACK_EFFICIENCY,
  PROPULSION_SHARE,
  SIZING_FIELDS,
  STRUCTURE_SHARE,
  SUBSYSTEMS_SHARE,
  USABLE_SHARE,
} from "./sizingFields";
import {
  LOAD_FACTOR,
  SPAR_MATERIAL,
  SPAR_OUTER,
  SPAR_WALL,
} from "./spar";
import type { Draft } from "./study";
import {
  asksStationTime,
  REQUIRED_TIME,
  STATION_TIME,
  TIME_MEASURE,
  timeUnit,
} from "./timeFields";

/** A value to begin with, worked out from the rest of the study. */
export interface Start {
  field: FieldSpec;
  value: string;
  /** Where it comes from, in one line. */
  basis: string;
}

export interface Starts {
  /** By field, for entries in use, whether or not one has been made. */
  byId: Map<string, Start>;
  /**
   * The study with each untouched entry at its estimate. For drawing and for
   * showing entries only, since nobody has confirmed those values.
   */
  preview: Draft;
  /** Loaded mass of the preview, or what its wing lifts before that is known. */
  loadedKg: number | null;
}

const KEANE = "Keane et al.";
const RAYMER = "Raymer";
const GUNDLACH = "Gundlach";

const DEGREES = 180 / Math.PI;
const KMH_PER_MPS = SECONDS_PER_HOUR / 1000;

const threeFigures = (value: number) => Number(value.toPrecision(3));

/** Collects estimates, each one able to read the entries and starts before it. */
class Filler {
  draft: Draft;

  readonly starts: Start[] = [];

  readonly reference: ReturnType<typeof referenceDimensions>;

  constructor(draft: Draft) {
    this.reference = referenceDimensions(draft);
    this.draft = { ...draft, provisional: [] };
  }

  choose(field: FieldSpec, value: string, basis: string) {
    this.starts.push({ field, value, basis });
    if (this.draft.choices[field.id] === undefined)
      this.draft = writeChoices(this.draft, { [field.id]: value });
  }

  /** The number now in force: the entry when usable, otherwise the estimate. */
  put(field: NumberField, estimate: number, basis: string): number {
    const sample = this.reference?.get(field);
    this.choose(field, sample ? toText(sample.value, 8) : toText(estimate), sample?.basis ?? basis);
    const reading = readNumber(this.draft, field);
    return reading.status === "ok" ? reading.value : estimate;
  }
}

function startRange(fill: Filler) {
  const out = fill.put(
    OUTBOUND_KM,
    10,
    `Short end of small-drone radio range, ${GUNDLACH} section 2.3`
  );
  fill.put(RETURN_KM, out, "Same route back");
  fill.choose(PACK, "same", "No crew or charger needed at the site");
}

function startAltitude(fill: Filler) {
  const feet = altitudeUnit(fill.draft) === "ft";
  const elevation = fill.put(LAUNCH_ELEVATION, 0, "Sea level. Set your site");
  const usual = `400 ft limit for small drones, ${KEANE} section 11.1`;
  fill.choose(CEILING_DATUM, "launch", "Local limits are given above ground");
  fill.choose(CRUISE_DATUM, "launch", "The same reference as the maximum");
  const raised = (field: typeof CEILING_DATUM) =>
    readChoice(fill.draft, field) === "sea" ? elevation : 0;
  const ceiling = fill.put(
    CEILING,
    (feet ? 400 : 120) + raised(CEILING_DATUM),
    usual
  );
  phasesOf(fill.draft).forEach(({ id }) =>
    fill.put(
      CRUISE_ALTITUDES[id],
      ceiling - raised(CEILING_DATUM) + raised(CRUISE_DATUM),
      `At the maximum, as in ${KEANE} section 11.1`
    )
  );
}

function startTime(fill: Filler) {
  const role = readChoice(fill.draft, ROLE);
  let measure = "endurance";
  if (hasPhase(fill.draft, "outbound")) {
    if (hasPhase(fill.draft, "station")) measure = "station";
    else if (role === "delivery" || role === "interceptor")
      measure = "deadline";
  }
  fill.choose(TIME_MEASURE, measure, "Suits the role and flight profile");
  const perUnit = timeUnit(fill.draft) === "h" ? 60 : 1;
  const deadline = readChoice(fill.draft, TIME_MEASURE) === "deadline";
  const required = fill.put(
    REQUIRED_TIME,
    (deadline ? 60 : 30) / perUnit,
    `Small electric drones fly 0.5 to 2 h, ${GUNDLACH} section 2.3`
  );
  if (asksStationTime(fill.draft))
    fill.put(STATION_TIME, required / 2, "Half of the required time");
}

const isTailless = (draft: Draft) =>
  ["flying-wing", "bwb"].includes(readChoice(draft, LAYOUT) ?? "");

const isCanard = (draft: Draft) => readChoice(draft, LAYOUT) === "canard";

/** Raymer's low figure for packed avionics, in kg per cubic metre. */
const PACKED_DENSITY = 480;

function startPayload(fill: Filler) {
  const role = readChoice(fill.draft, ROLE);
  const camera = role === "survey" || role === "inspection";
  const byHand = readChoice(fill.draft, LAUNCH) === "hand";
  const tailless = isTailless(fill.draft);
  const small = `Small camera mounts weigh 1 to 5 lb, ${GUNDLACH} section 2.3`;
  let kg = camera ? 1 : 2;
  if (byHand) kg = 0.45;
  const launch = fill.put(
    PAYLOAD_MASS,
    kg,
    camera || byHand ? small : `${KEANE} Table 11.7, a 15 kg drone`
  );
  fill.choose(
    PAYLOAD_EVENT,
    role === "delivery" ? "deliver" : "retain",
    "Suits the role"
  );
  if (delivers(fill.draft) && launch > 0)
    fill.put(DELIVERED_MASS, launch, "The whole load");
  if (collects(fill.draft))
    fill.put(COLLECTED_MASS, launch || kg, "As much as it launches with");

  const { heaviestKg, carriesLoad } = payloadPlan(fill.draft);
  if (!carriesLoad) return;
  const side = 1000 * ((heaviestKg || kg) / PACKED_DENSITY) ** (1 / 3);
  Object.values(ENVELOPE).forEach((field) =>
    fill.put(
      field,
      Math.ceil(side / 5) * 5,
      `A cube at 480 kg/m³, packed electronics in ${RAYMER} chapter 11`
    )
  );
  fill.choose(
    MOUNT,
    tailless ? "belly" : "internal",
    tailless ? "A thin wing has little room inside" : "The body has room for it"
  );
}

/** Up to 15 m at 2.5 m/s, down to 6 m at 1.5 m/s, then to the ground at 0.5. */
const HOVER_START_S = 15 / 2.5 + 9 / 1.5 + 6 / 0.5;

function startFlight(fill: Filler) {
  const byHand = readChoice(fill.draft, LAUNCH) === "hand";
  // Keane's drones take off at 16 m/s, cruise at 25 and climb at 5.
  const launch = fill.put(
    LAUNCH_SPEED,
    byHand ? 27.8 : 57.6,
    byHand
      ? `A 15 kt throw, ${GUNDLACH} problem 11.10`
      : `16 m/s, ${KEANE} Table 11.7`
  );
  const cruise = fill.put(
    CRUISE_SPEED,
    Math.round((launch * 25) / 16),
    `25 m/s for a 16 m/s launch, ${KEANE} chapters 5 and 11`
  );
  fill.put(
    CLIMB_RATE,
    threeFigures(cruise / KMH_PER_MPS / 5),
    `5 m/s at 25 m/s, ${KEANE} Table 11.1`
  );
  const avionics = fill.put(
    AVIONICS_MASS,
    byHand ? 0.45 : 1.3,
    byHand
      ? `Receiver and autopilot alone, ${KEANE} Table 15.1`
      : `Receiver, autopilot, batteries and wiring, ${KEANE} Table 15.1`
  );
  fill.put(
    AUXILIARY_POWER,
    Math.round((15 * avionics) / KG_PER_LB),
    `15 W per pound of avionics, ${GUNDLACH} section 6.3`
  );
  fill.put(HEADWIND, 0, "Still air. Set the wind you must fly in");
  fill.put(RESERVE_SHARE, 10, `${KEANE} Table 11.1, as for fuel`);
  fill.put(
    PACK_POWER,
    600,
    `Middle of 200 to 1900 for lithium-polymer, ${GUNDLACH} Table 8.2`
  );
  const spar = `Wing spar of a 15 kg aircraft, ${KEANE} section 14.2`;
  fill.choose(SPAR_MATERIAL, "carbon", spar);
  fill.put(SPAR_OUTER, 20, spar);
  fill.put(SPAR_WALL, 2, spar);
  fill.put(LOAD_FACTOR, 4, `Usual choice, ${KEANE} section 11.3`);
  if (hasLiftRotors(fill.draft)) {
    const tube = `Tail booms of a 15 kg aircraft, ${KEANE} Table 15.1`;
    fill.choose(BOOM_MATERIAL, "carbon", tube);
    fill.put(BOOM_OUTER, 22, tube);
    fill.put(BOOM_WALL, 1.4, tube);
    fill.put(
      HOVER_TIME_S,
      HOVER_START_S,
      "Climb to 15 m and land from there at ArduPilot's default speeds. Add any time you hold position"
    );
    const lift = selectedLift(fill.draft);
    const tested = (lift ? [lift] : LIFT_SYSTEMS).map(benchFigureOfMerit);
    fill.put(
      HOVER_FM,
      Math.round(
        (100 * tested.reduce((sum, merit) => sum + merit, 0)) / tested.length
      ),
      lift
        ? `From the bench test of ${lift.name}`
        : "Average of the lift motor bench tests here"
    );
  }
  if (isPetrol(fill.draft))
    fill.put(
      BSFC_G_KWH,
      517,
      `Middle of 0.7 to 1 lb/(hp·h) for petrol two-stroke model engines, ${GUNDLACH} Table 8.1`
    );
  const engine = selectedEngine(fill.draft);
  if (engine)
    fill.put(
      ENGINE_INSTALL_KG,
      Number(installationKg(engine).toFixed(2)),
      `Propeller for ${engine.name} from ${GUNDLACH} Eq. 6.54. Tank, mount, servo and battery scaled with engine mass from ${KEANE} Table 15.1`
    );
  fill.put(
    USABLE_SHARE,
    80,
    "Usual practice is to land with 20% left. Check the cell maker's limit"
  );
  fill.put(
    PACK_EFFICIENCY,
    95,
    "Rule of thumb, not a published figure. Replace it with the pack's test data"
  );
  SIZING_FIELDS.forEach((field) => {
    if (field.start !== undefined)
      fill.put(field, Number(field.start), field.cite ?? "");
  });
  let maxLift = 1.3;
  let maxLiftBasis = `Without flaps, ${KEANE} Table 11.2`;
  if (isTailless(fill.draft)) {
    maxLift = 1.1;
    maxLiftBasis = `Lower without a tail, ${GUNDLACH} problem 11.10`;
  } else if (isCanard(fill.draft)) {
    maxLift = 1;
    maxLiftBasis = `Lower because the foreplane must stall before the wing, ${GUNDLACH} section 4.4.2. Set for 1.3 on the foreplane at a 10% static margin`;
  }
  fill.put(
    MAX_LIFT,
    maxLift,
    maxLiftBasis
  );
}

/** Covers the rounding of the dimensions, so a check does not just miss. */
const ROUNDING_ROOM = 1.01;

/** Mass each square metre of wing lifts at the starting stall speed. */
function wingLoading(draft: Draft): number {
  const value = (field: NumberField, otherwise: number) => {
    const reading = readNumber(draft, field);
    return reading.status === "ok" ? reading.value : otherwise;
  };
  const metres =
    value(LAUNCH_ELEVATION, 0) * (altitudeUnit(draft) === "ft" ? M_PER_FT : 1);
  return (
    (densityKgM3(metres) * stallStart(draft) ** 2 * value(MAX_LIFT, 1.3)) /
    (2 * GRAVITY_MPS2 * ROUNDING_ROOM)
  );
}

/** Stall speed in m/s, a tenth under the launch speed. */
function stallStart(draft: Draft): number {
  const launch = readNumber(draft, LAUNCH_SPEED);
  return (
    (launch.status === "ok" ? launch.value : 57.6) / KMH_PER_MPS / LAUNCH_MARGIN
  );
}

/** Loaded mass the drawn lifting surfaces are big enough to lift. */
function liftedMass(draft: Draft): number | null {
  const { liftingM2 } = geometryOf(draft);
  return liftingM2 === null ? null : liftingM2 * wingLoading(draft);
}

/** Foreplane share of the lifting area, from Raymer's tail volume section. */
const FOREPLANE_SHARE = 0.25;

/** The wing and tail for one loaded mass, around whatever is entered. */
function startShape(fill: Filler, massKg: number) {
  const tailless = isTailless(fill.draft);
  const stall = stallStart(fill.draft);
  const wingShare = isCanard(fill.draft) ? 1 - FOREPLANE_SHARE : 1;
  const area = (wingShare * massKg) / wingLoading(fill.draft);

  if (asksOutline(fill.draft))
    fill.choose(OUTLINE, "straight", "The simplest wing to build");
  const aspect = readChoice(fill.draft, LAYOUT) === "bwb" ? 6 : 9;
  const fixedSpan = readNumber(fill.draft, SPAN).status === "ok";
  const span = fill.put(
    SPAN,
    threeFigures(Math.sqrt(aspect * area)),
    aspect === 9
      ? `Aspect ratio 9, ${KEANE} Table 11.1`
      : `Aspect ratio 6, low end in ${KEANE} section 3.1`
  );
  const taper = startingTaper(tailless);
  const broken = hasBreak(fill.draft);
  const share = broken
    ? fill.put(BREAK_SHARE, 50, `Midspan, ${GUNDLACH} problem 4.2`) / 100
    : 1;
  const middle = tailless ? 0.5 : 1 - share * (1 - taper);
  const meanOfRoot = broken
    ? (share * (1 + middle) + (1 - share) * (middle + taper)) / 2
    : (1 + taper) / 2;
  // With span constrained, forcing the entire stall area into chord can
  // drive both chord and the volume-sized tail outside this starting model.
  const useAspect = fixedSpan && span ** 2 / area < 6;
  const startingArea = useAspect ? span ** 2 / 6 : area;
  const root = fill.put(
    ROOT_CHORD,
    threeFigures(startingArea / span / meanOfRoot),
    useAspect
      ? `Fixed span at aspect ratio 6, ${KEANE} section 3.1. This wing is too small for the estimated launch speed. Increase span or review launch speed.`
      :
    `Stalls at ${Math.round(stall * KMH_PER_MPS)} km/h, a tenth under launch`
  );
  const panels: { y: number; chord: number }[] = [];
  if (broken)
    panels.push({
      y: (span / 2) * share,
      chord: fill.put(
        BREAK_CHORD,
        threeFigures(middle * root),
        tailless ? `Half the root, ${GUNDLACH} problem 4.2` : "On the taper"
      ),
    });
  const tip = fill.put(
    TIP_CHORD,
    threeFigures(taper * root),
    `${taper} of the root, ${RAYMER} section 4.3`
  );
  panels.push({ y: span / 2, chord: tip });
  const sweep = fill.put(
    SWEEP,
    tailless
      ? 30
      : Number(
          (Math.atan((root - tip) / 4 / (span / 2)) * DEGREES).toFixed(1)
        ),
    tailless
      ? `Balance without a tail, shape from ${GUNDLACH} problem 4.2`
      : "Straight quarter-chord line, for a straight spar"
  );
  const outer = broken
    ? fill.put(OUTER_SWEEP, sweep, "The same as the inner panel")
    : sweep;
  fill.put(
    DIHEDRAL,
    tailless ? 0 : 2,
    `${tailless ? "Swept mid wing" : "Unswept mid or high wing"}, ${RAYMER} Table 4.2`
  );
  fill.put(THICKNESS, 15, `Little gain below this, ${KEANE} section 3.1`);
  fill.put(
    SPAN_LIMIT,
    threeFigures(1.2 * span),
    `A fifth over the span, the usual study range in ${RAYMER} chapter 19`
  );
  if (tailless) return;

  const mean = meanChord(
    stationsOf(
      { x: 0, chord: root },
      panels.map((panel, index) => ({
        ...panel,
        sweepDeg: index ? outer : sweep,
      }))
    )
  );
  startBodyAndTail(fill, {
    // A wing entered larger than the mission needs is for a heavier aircraft.
    massKg: Math.max(
      massKg,
      ((geometryOf(fill.draft).areaM2 ?? 0) * wingLoading(fill.draft)) /
        wingShare
    ),
    span,
    area: 2 * (panels.reduce(
      (sum, { y, chord }, index) => {
        const inner = index ? panels[index - 1] : { y: 0, chord: root };
        return sum + ((inner.chord + chord) / 2) * (y - inner.y);
      },
      0
    )),
    chord: mean.chord,
    quarterX: mean.x + mean.chord / 4,
  });
}

interface WingSize {
  massKg: number;
  span: number;
  area: number;
  chord: number;
  /** Wing quarter-chord point behind the root leading edge. */
  quarterX: number;
}

/** Its motor is on the nose, where a new study has one. */
const USUAL_BODY = "mfe-fighter";

const FIN_ASPECT = 1.5;

/**
 * Arm of a fin that ends where the body does, `room` behind the wing's quarter
 * chord. A shorter arm needs a deeper fin, so the two are settled together.
 */
function finArm(volumeM3: number, room: number): number {
  let arm = room;
  for (let round = 0; round < 50; round += 1)
    arm = Math.max(
      room / 2,
      room - 0.75 * Math.sqrt(volumeM3 / (arm * FIN_ASPECT))
    );
  return arm;
}

function startBodyAndTail(
  fill: Filler,
  { massKg, span, area, chord, quarterX }: WingSize
) {
  const canard = isCanard(fill.draft);
  const usual = 1.28 * massKg ** 0.23;
  const fineness = canard ? 7 : 8;
  const length = fill.put(
    BODY.length,
    threeFigures((usual * fineness) / 8),
    canard
      ? `7 body diameters, from 6 to 8 in ${RAYMER} section 6.5. No long tail to carry, ${GUNDLACH} section 4.4.2`
      : `1.28 × mass^0.23, home-built aircraft in ${RAYMER} Table 6.3`
  );
  const box = envelopeMm(fill.draft);
  const inside = readChoice(fill.draft, MOUNT) === "internal" && box;
  const [boxLength, boxWidth, boxHeight] = (inside || [0, 0, 0]).map(
    (side) => side / 1000
  );
  // The box corners just touch a round body whose ends close like an ellipse.
  const around =
    boxLength < length
      ? Math.hypot(boxWidth, boxHeight) /
        Math.sqrt(1 - (boxLength / length) ** 2)
      : 0;
  const slim = length / fineness;
  const across = threeFigures(Math.max(slim, ROUNDING_ROOM * around));
  const why =
    around > slim
      ? "Just wide enough for the payload box"
      : `1/${fineness} of the length, ${RAYMER} section 6.5`;
  fill.put(BODY.width, across, why);
  fill.put(BODY.height, across, why);
  if (hasSections(fill.draft)) {
    const own = referenceFuselage(fill.draft);
    fill.choose(
      BODY_SECTIONS,
      (own ?? fuselageOf(USUAL_BODY)!).sections,
      own
        ? `${own.name}. ${own.note}`
        : "Outline of the MakeFlyEasy Fighter, a survey aircraft with its motor on the nose"
    );
  }

  const surface = (
    part: typeof FIN,
    size: number,
    aspect: number,
    arm: number,
    source: string
  ) => {
    const wide = fill.put(
      part.span,
      threeFigures(Math.sqrt(aspect * size)),
      source
    );
    const depth = threeFigures(size / wide);
    const base = fill.put(part.root, depth, source);
    fill.put(part.tip, base, "Untapered, the simplest to build");
    fill.put(part.sweep, 0, "Unswept, the simplest to build");
    fill.put(
      part.position,
      threeFigures(part.side * (quarterX + part.side * arm - base / 4)),
      `Arm of ${toText((100 * arm) / length, 0)}% of the body, ${RAYMER} section 6.5`
    );
    return base;
  };

  const startFin = (arm: number) =>
    surface(
      FIN,
      (0.04 * span * area) / arm,
      FIN_ASPECT,
      arm,
      `Tail volume 0.04, ${KEANE} section 4.9`
    );
  if (canard) {
    const ahead = 0.45 * length;
    const fore = surface(
      FOREPLANE,
      (area * FOREPLANE_SHARE) / (1 - FOREPLANE_SHARE),
      9,
      ahead,
      `A quarter of the lifting area, ${RAYMER} section 6.5, at the aspect ratio of the wing`
    );
    const nose = fill.put(
      BODY.nose,
      threeFigures(ahead + 1.25 * fore - quarterX),
      "One foreplane chord ahead of the foreplane"
    );
    startFin(finArm(0.04 * span * area, length - nose - quarterX));
    return;
  }
  const tailArm = 0.6 * length;
  const fin = startFin(tailArm);
  const tail = surface(
    TAILPLANE,
    (0.5 * chord * area) / tailArm,
    4,
    tailArm,
    `Tail volume 0.5, aspect ratio 4, ${KEANE} chapters 4 and 11`
  );
  fill.put(
    BODY.nose,
    threeFigures(length - quarterX - tailArm - 0.75 * Math.max(tail, fin)),
    "The tail ends where the body does"
  );
}

function startRibs(fill: Filler) {
  const { spanM, mac } = geometryOf(fill.draft);
  if (!spanM || !mac) return;
  const foam = coveringOf(fill.draft.choices[MATERIAL_ID]) === "foam";
  const cut = `${KEANE} section 14.1`;
  fill.choose(
    RIB_MATERIAL,
    foam ? "nylon" : "birch",
    foam ? `As in ${KEANE} section 3.4` : `Laser-cut ribs, as in ${cut}`
  );
  if (foam) {
    const basis = `Four or five ribs in each half of a foam wing, ${KEANE} section 3.4`;
    const gap = threeFigures((spanM / 2 / 4) * 1000);
    fill.put(RIB_GAP_BODY, gap, basis);
    fill.put(RIB_GAP_TIP, gap, basis);
  } else {
    const chordMm = mac.chord * 1000;
    fill.put(
      RIB_GAP_BODY,
      threeFigures(chordMm / 2),
      "Half the mean chord. Gudmundsson section 6.5 spaces ribs by half the length of the wing box"
    );
    fill.put(
      RIB_GAP_TIP,
      threeFigures(chordMm),
      "One mean chord, the average gap in the rib count of Gudmundsson section 6.5"
    );
  }
  fill.put(RIB_THICKNESS, 3, `Thinnest plywood used for ribs, ${cut}`);
}

/** Battery share of the mass when the flight cannot be worked out yet. */
const BATTERY_SHARE = 0.2;
const MASS_ROUNDS = 12;
const MASS_TOLERANCE = 1e-3;

/** Loaded mass for the usual shares, from Gundlach Example 3.2. */
function roughMass(draft: Draft): number {
  const share = (field: NumberField, otherwise: number) => {
    const reading = readNumber(draft, field);
    return (reading.status === "ok" ? reading.value : otherwise) / 100;
  };
  const avionics = readNumber(draft, AVIONICS_MASS);
  const fixed =
    (payloadPlan(draft).heaviestKg ?? 0) +
    (avionics.status === "ok" ? avionics.value : 1.3);
  const free =
    1 -
    BATTERY_SHARE -
    share(STRUCTURE_SHARE, 25) -
    share(SUBSYSTEMS_SHARE, 5) -
    share(PROPULSION_SHARE, 10);
  return Math.max(fixed, 0.1) / Math.max(free, 0.1);
}

/**
 * An estimate for every entry in use that has a published source. Entries already made are
 * read, never replaced, so each estimate fits around them. The wing and the
 * mass depend on one another and are repeated until the mass settles.
 */
export function startsOf(draft: Draft): Starts {
  const mission = new Filler(draft);
  if (readChoice(mission.draft, PROFILE)) {
    startRange(mission);
    startAltitude(mission);
    startTime(mission);
  }
  startPayload(mission);
  startFlight(mission);
  mission.put(REACH, 20, `The usual study range in ${RAYMER} chapter 19`);
  mission.choose(METHOD, "evolution", "Finds better designs in the same tries");

  let massKg = roughMass(mission.draft);
  let shape = new Filler(mission.draft);
  let solved = false;
  if (readChoice(mission.draft, LAYOUT)) {
    for (let round = 0; round < MASS_ROUNDS; round += 1) {
      shape = new Filler(mission.draft);
      startShape(shape, massKg);
      startRibs(shape);
      const result = evaluate(shape.draft);
      solved = result.status === "ok";
      if (result.status !== "ok") break;
      const change = Math.abs(result.loadedKg / massKg - 1);
      massKg = result.loadedKg;
      if (change < MASS_TOLERANCE) break;
    }
  }

  const used = new Set(
    [...fieldsOf(shape.draft), REACH, METHOD].map(({ id }) => id)
  );
  const starts = [...mission.starts, ...shape.starts].filter(({ field }) =>
    used.has(field.id)
  );
  return {
    byId: new Map(starts.map((start) => [start.field.id, start])),
    preview: shape.draft,
    loadedKg: solved ? massKg : liftedMass(shape.draft),
  };
}

/** Estimates standing in for entries nobody has made, on one step or on all. */
export const openStarts = (
  draft: Draft,
  { byId }: Starts,
  step?: string
): Start[] =>
  [...byId.values()].filter(
    ({ field }) =>
      draft.choices[field.id] === undefined &&
      (step === undefined || field.step === step)
  );

/** Enters estimates as the designer's own choices. */
export const confirmStarts = (draft: Draft, starts: Start[]): Draft =>
  writeChoices(
    draft,
    Object.fromEntries(starts.map(({ field, value }) => [field.id, value]))
  );

/** Power part masses to draw at, until the flight can be worked out. */
export function roughMasses({ preview, loadedKg }: Starts) {
  if (loadedKg === null) return {};
  const propulsion = readNumber(preview, PROPULSION_SHARE);
  return {
    Loaded: loadedKg,
    Battery: BATTERY_SHARE * loadedKg,
    ...(propulsion.status === "ok" && {
      Propulsion: (propulsion.value / 100) * loadedKg,
    }),
  };
}
