import { atom, useAtomValue, useSetAtom, type Getter } from "jotai";
import { useMemo, useState } from "react";
import { z } from "zod";
import * as a from "../../domain/atoms";
import { M_PER_FT } from "../../domain/constants";
import { estimatedFuselageLengthM } from "../../domain/fuselageLength";
import {
  layoutInputsAtom,
  ribCount,
  resolvedPlanformAtom,
} from "../../domain/layoutInputs";
import { usePersistentState } from "../../hooks/usePersistentState";
import {
  cabinEstimates,
  engineSize,
  enginePosition,
  gearEstimates,
  legEstimates,
  propEstimates,
  rowEstimates,
  seatEstimates,
  tailPosition,
  tailShape,
  tankEstimates,
  tyreEstimates,
  wingEngineOffset,
  type Estimate,
  type Estimates,
} from "./estimates";
import {
  isJetCategory,
  isUnpoweredCategory,
} from "../../data/aircraftTypes";
import { checks, rad, type SceneData, type Point } from "./model";
import { fuselageProfileFor, uprightSeating } from "./fuselage";
import type { Layout, Section, Finish } from "./types";

const inch = M_PER_FT / 12;
const signed = z.number(),
  positive = signed.positive(),
  count = signed.int().nonnegative();
const angle = signed.gt(-90).lt(90);
const decimal = z
  .string()
  .trim()
  .min(1)
  .regex(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i)
  .transform(Number);
const lengthHint =
  "Distance aft of the nose. A negative value is ahead of the nose.";
const heightHint =
  "Height above the fuselage centreline. Use a negative value below it.";
const weights = "detailed-weights",
  plan = "wing-and-airfoil";
type Choices = {
  finish?: Finish;
  entries?: Record<string, string | undefined>;
};
type Write = (changes: Record<string, string | undefined>) => void;
function readDesign(get: Getter) {
  const statuses = get(a.quantityStatusesAtom);
  type NumericKey = {
    [K in keyof typeof a]: (typeof a)[K] extends a.ProvisionalAtom
      ? K extends `${infer Name}Atom`
        ? Name
        : never
      : never;
  }[keyof typeof a];
  const read = (key: NumericKey, rule = positive) => {
    const source = a[(key + "Atom") as keyof typeof a] as a.ProvisionalAtom;
    if (statuses[key] !== "confirmed") return null;
    return rule.safeParse(get(source)).data ?? null;
  };
  const mtow = read("mtowLb");
  const length = get(a.fuselageLengthOverrideMAtom);
  const wing = get(resolvedPlanformAtom);
  return {
    length:
      length === null && mtow
        ? estimatedFuselageLengthM(get(a.aircraftTypeAtom), mtow)
        : length,
    estimate: length === null,
    type: get(a.aircraftTypeAtom),
    mtow,
    area: wing?.area,
    tailArm: read("tailArmFt"),
    tailSweep: read("horizontalTailSweepDeg", angle),
    finSweep: read("verticalTailSweepDeg", angle),
    finRatio: read("verticalTailThicknessRatio"),
    spare: get(layoutInputsAtom),
    span: wing?.span,
    mean: wing?.mean,
    root: wing?.root,
    taper: read("taperRatio"),
    tc: read("thicknessToChord"),
    sweep: read("sweepQuarterChordDeg", angle),
    dihedral: get(a.wingDihedralDegAtom),
    twist: get(a.wingTwistDegAtom),
    incidence: read("wingIncidenceDeg", angle),
    section: get(a.wingSectionNameAtom),
    horizontal: [
      read("horizontalTailAreaM2"),
      read("horizontalTailAspectRatio"),
      read("horizontalTailTaper"),
    ],
    vertical: [
      read("verticalTailAreaM2"),
      read("verticalTailAspectRatio"),
      read("verticalTailTaper"),
    ],
    pilots: read("pilotCount", count),
    passengers: read("passengerCount", count),
    fuel:
      mtow && read("fuelFraction", positive.lt(1))
        ? get(a.fuelGallonsAtom)
        : null,
    engine: get(a.committedStagesAtom).sref ? get(a.selectedEngineAtom) : null,
    engines: read("engineCount", count),
    diameter: read("propellerDiameterFt"),
    hub: read("hubDiameterRatio", positive.lt(1)),
    aircraftType: get(a.aircraftTypeAtom),
    jet: isJetCategory(get(a.aircraftTypeAtom)),
    unpowered: isUnpoweredCategory(get(a.aircraftTypeAtom)),
    glider: get(a.aircraftTypeAtom).startsWith("SailPlane"),
  };
}
const designAtom = atom(readDesign);
/** Panel order. Parts are worked out in the order their estimates need. */
const ORDER = [
  "body",
  "wing",
  "tail",
  "fin",
  "people",
  "cabin",
  "engines",
  "prop",
  "tanks",
  "gear",
];
const rounded = ({ value }: Estimate) => String(Number(value.toFixed(3)));
const metres = (n: number) => n.toFixed(3) + " m";

export function assemble(
  d: ReturnType<typeof readDesign>,
  choices: Choices,
  write: Write
) {
  const finish =
    choices.finish === "carbon" || choices.finish === "aluminium"
      ? choices.finish
      : null;
  const scene: SceneData = { finish },
    sections: Section[] = [];
  const part = (id: string, label: string) => {
    const s: Section = {
      id,
      label,
      ready: false,
      missing: [],
      facts: [],
      notes: [],
      fields: [],
      actions: [],
    };
    sections.push(s);
    const guess: Estimates = {};
    function need(
      raw: unknown,
      label: string,
      path: string,
      rule = positive,
      standIn?: Estimate,
      unit = ""
    ) {
      const result = rule.safeParse(raw);
      if (result.success) return result.data;
      s.missing.push({
        label: standIn
          ? label + " (estimate " + (rounded(standIn) + " " + unit).trim() + ")"
          : label,
        path,
      });
      return standIn?.value ?? NaN;
    }
    function read(key: string, rule = positive) {
      const raw = choices.entries?.[id + "." + key];
      const standIn = guess[key];
      const estimate = typeof raw !== "string" && standIn !== undefined;
      const value = estimate ? rounded(standIn) : (raw ?? "");
      return { value, estimate, result: decimal.pipe(rule).safeParse(value) };
    }
    /** The value a field holds, before it is listed. */
    const value = (key: string, rule = positive) =>
      read(key, rule).result.data ?? NaN;
    function field(
      key: string,
      label: string,
      hint: string,
      rule = positive,
      unit = "m",
      optional = false
    ) {
      const name = id + "." + key;
      const standIn = guess[key];
      const { value, estimate, result } = read(key, rule);
      s.fields.push({
        id: key,
        label,
        hint:
          (optional ? "Optional. " : "") +
          hint +
          (standIn ? " Estimate: " + standIn.basis : ""),
        cite: standIn?.cite,
        unit,
        value,
        estimate,
        error:
          !result.success && value.trim()
            ? result.error.issues[0].message
            : undefined,
        set: (raw) => write({ [name]: raw }),
        restore: standIn && (() => write({ [name]: undefined })),
      });
      return result.success ? result.data : NaN;
    }
    const fact = (label: string, value: string, hint?: string) =>
      s.facts.push({ label, value, hint });
    const resolved = (...numbers: number[]) => numbers.every(Number.isFinite);
    return { s, guess, need, read, value, field, fact, resolved };
  };
  const g = d.spare;
  {
    const { s, need, fact, resolved } = part("body", "Fuselage");
    const length = need(d.length, "takeoff weight for length", "mtow"),
      width = need(g.wFuselageFt, "fuselage width", weights) * M_PER_FT,
      depth = need(g.dFsFt, "structural depth", weights) * M_PER_FT;
    if (resolved(length, width, depth)) {
      const profile = fuselageProfileFor(d.aircraftType);
      scene.body =
        profile === "ga"
          ? { length, width, depth }
          : { length, width, depth, profile };
      s.ready = true;
      fact(
        d.estimate ? "Estimated length" : "Length",
        metres(length),
        d.estimate
          ? "Raymer, Aircraft Design, 6th ed., Table 6.3. Length in feet is a × takeoff weight in lb raised to C for this aircraft class."
          : "Overall length along the fuselage."
      );
      fact("Width", metres(width));
      fact("Depth", metres(depth));
    }
    s.notes.push(
      "The nose is the origin. Stations increase aft. Heights are relative to the centreline. Windows and loft contours are illustrative."
    );
  }
  {
    const { s, guess, need, field, fact, resolved } = part(
      "wing",
      "Wing and ribs"
    );
    guess.y = {
      value: 0,
      basis: "On the fuselage centreline. Use a negative value for a low wing.",
    };
    const x = need(g.leDistanceM, "leading edge datum", weights, signed);
    const y = field("y", "Root height", heightHint, signed);
    const span = need(d.span, "wing area and aspect ratio", "sref");
    const taper = need(d.taper, "taper", plan),
      ratio = need(d.tc, "thickness ratio", plan);
    const sweep = need(d.sweep, "quarter chord sweep", plan, angle),
      dihedral = need(d.dihedral, "dihedral", plan, angle),
      twist = need(d.twist, "twist", plan, angle),
      incidence = need(d.incidence, "incidence", plan, angle);
    if (
      d.mean &&
      d.root &&
      resolved(span, taper, ratio, sweep, dihedral, twist, incidence, x, y)
    ) {
      const ribs = ribCount(span, d.mean);
      if (ribs > 500)
        s.notes.push("The viewer supports up to 500 ribs per side.");
      else {
        scene.wing = {
          x,
          y,
          reach: span / 2,
          root: d.root,
          taper,
          ratio,
          sweep,
          dihedral,
          twist,
          incidence,
          ribs,
          section: d.section ?? undefined,
        };
        s.ready = true;
        fact("Span", metres(span), "Square root of wing area × aspect ratio.");
        fact(
          "Ribs per side",
          String(ribs),
          "Structure uses the integer part of span divided by mean chord, plus one. Rib stations are evenly spaced for display."
        );
        fact("Root leading edge", metres(x));
        fact("Profile", d.section ?? "Symmetric NACA envelope");
      }
    }
    s.notes.push("Cutaway shows the ribs. Spar lines are schematic.");
  }
  for (const vertical of [false, true]) {
    const { s, guess, need, value, field, resolved, fact } = part(
      vertical ? "fin" : "tail",
      vertical ? "Fin" : "Tailplane"
    );
    const shape = tailShape({
      vertical,
      type: d.type,
      engines: d.engines,
      plan:
        d.area && d.mean && d.span
          ? { area: d.area, mean: d.mean, span: d.span }
          : null,
      length: scene.body?.length ?? null,
      arm: d.tailArm && d.tailArm * M_PER_FT,
      wing: scene.wing,
      sweep: vertical ? d.finSweep : d.tailSweep,
      ratio: vertical ? d.finRatio : null,
    });
    const path = vertical ? "control/rudder" : "control/elevator";
    const [area, ar, taper] = (vertical ? d.vertical : d.horizontal).map(
      (n, i) =>
        need(
          n,
          ["area", "aspect ratio", "taper"][i],
          path,
          positive,
          [shape.area, shape.aspect, shape.taper][i],
          i ? "" : "m²"
        )
    );
    const reach = Math.sqrt(area * ar) / (vertical ? 1 : 2);
    const root = (2 * area) / (Math.sqrt(area * ar) * (1 + taper));
    Object.assign(guess, { sweep: shape.sweep, tc: shape.ratio });
    Object.assign(
      guess,
      resolved(reach, root, value("sweep", angle)) &&
        tailPosition(
          { root, reach, taper, vertical, sweep: value("sweep", angle) },
          shape.arm,
          scene.wing,
          scene.body
        )
    );
    const x = field("x", "Root leading edge", lengthHint, signed),
      y = field("y", "Root height", heightHint, signed);
    const sweep = field(
      "sweep",
      "Sweep",
      "Angle of the quarter chord line. Positive is swept back.",
      angle,
      "°"
    );
    const ratio = field(
      "tc",
      "Thickness ratio",
      "Maximum thickness divided by local chord.",
      positive,
      ""
    );
    if (resolved(area, ar, taper, x, y, sweep, ratio)) {
      scene[vertical ? "fin" : "tail"] = {
        x,
        y,
        reach,
        root,
        taper,
        ratio,
        sweep,
        vertical,
        incidence: 0,
        dihedral: 0,
        twist: 0,
      };
      s.ready = true;
      fact(
        vertical ? "Height" : "Span",
        metres(vertical ? reach : 2 * reach),
        "Square root of area × aspect ratio."
      );
    }
    s.notes.push(
      "The preview uses symmetric sections with no twist or incidence."
    );
  }
  let isTurbofan = false;
  {
    const { s, guess, need, value, field, fact, resolved } = part(
      "engines",
      "Engine installation"
    );
    const number = d.unpowered
      ? 0
      : need(d.engines, "engine count", "sref", count);
    if (d.unpowered || number === 0) {
      s.ready = true;
      fact("Configuration", "Unpowered");
      s.notes.push("Unpowered aircraft require no engine installation.");
    } else if (!d.engine) {
      s.missing.push({ path: "sref", label: "engine selection" });
    } else if (number >= 1 && number <= 4) {
      const model = d.engine.name;
      isTurbofan =
        d.engine.engineType === "turbofan" ||
        (d.jet && d.engine.ratedHp === 0);
      const engineKind = isTurbofan
        ? ("turbofan" as const)
        : d.engine.engineType === "turboprop"
          ? ("turboprop" as const)
          : ("piston" as const);
      fact("Model", model);
      const knownPiston = model === "O-320-D2J";
      const turbofanThrust =
        isTurbofan && d.engine.thrustLbf && d.engine.thrustLbf > 0
          ? d.engine.thrustLbf
          : null;
      if (!knownPiston && turbofanThrust === null) {
        const typical = engineSize(d.engine.ratedHp);
        guess[model + "Length"] = typical.Length;
        guess[model + "Height"] = typical.Height;
        guess[model + "Width"] = typical.Width;
      }
      const turbofanDims =
        turbofanThrust !== null
          ? (() => {
              // Raymer 6th ed., Ch. 10, Eqs. (10.5)–(10.6), p. 284 (non-afterburning turbofan).
              const bpr = turbofanThrust >= 10000 ? 5.1 : 3.5;
              const mach = 0.8;
              const lengthM =
                0.185 * turbofanThrust ** 0.4 * mach ** 0.2 * M_PER_FT;
              const diameterM =
                0.033 * turbofanThrust ** 0.5 * Math.exp(0.04 * bpr) * M_PER_FT;
              return { lengthM, diameterM };
            })()
          : null;
      const diameter =
        turbofanDims !== null
          ? turbofanDims.diameterM
          : (d.diameter ?? propEstimates(d.engine, null).diameterFt?.value ?? NaN) *
            M_PER_FT;
      guess.z = wingEngineOffset(scene.body, diameter);
      if (number === 4 && guess.z) {
        guess.z2 = {
          value: guess.z.value * 1.8,
          basis: "Outboard pair estimate at 1.8× the inboard offset.",
        };
      }
      Object.assign(
        guess,
        enginePosition(
          number >= 2 ? 2 : 1,
          knownPiston
            ? 29.05 * inch
            : turbofanDims
              ? turbofanDims.lengthM
              : value(model + "Length"),
          diameter,
          value("z"),
          scene
        )
      );
      const x = field(
          "x",
          isTurbofan ? "Inlet plane" : "Propeller plane",
          lengthHint,
          signed
        ),
        y = field(
          "y",
          isTurbofan ? "Nacelle height" : "Shaft height",
          heightHint,
          signed
        );
      const z =
        number >= 2
          ? field(
              "z",
              isTurbofan ? "Inboard offset" : "Shaft offset",
              "Distance from the centreline to the inboard engine pair."
            )
          : 0;
      const zOut =
        number === 4
          ? field(
              "z2",
              "Outboard offset",
              "Distance from the centreline to the outboard engine pair."
            )
          : 0;
      let size: Point;
      if (knownPiston) {
        size = [29.05 * inch, 23 * inch, 32.24 * inch];
        fact(
          "L × H × W",
          "29.05 × 23 × 32.24 in",
          "Lycoming O-320 Series Operator’s Manual, Table 1, p. 1-3, D2J."
        );
      } else if (turbofanDims !== null) {
        size = [
          turbofanDims.lengthM,
          turbofanDims.diameterM,
          turbofanDims.diameterM,
        ];
        fact(
          "Nacelle L × D",
          `${turbofanDims.lengthM.toFixed(2)} × ${turbofanDims.diameterM.toFixed(2)} m`,
          "Raymer, 6th ed., Ch. 10, Eqs. (10.5)–(10.6), p. 284."
        );
      } else {
        size = ["Length", "Height", "Width"].map((key) =>
          field(
            model + key,
            key,
            "Overall engine dimension including accessories for the selected model."
          )
        ) as Point;
      }
      if (model === "O-200-A")
        s.notes.push(
          "EASA IM.E.101 issue 3, p. 6 gives inconsistent length units for the O-200-A. Use your installation drawing."
        );
      if (resolved(...size, x, y, z, zOut)) {
        const offsets =
          number === 1
            ? [0]
            : number === 2
              ? [-z, z]
              : number === 3
                ? [-z, 0, z]
                : [-zOut, -z, z, zOut];
        const sweep = scene.wing ? Math.tan(rad(scene.wing.sweep)) : 0;
        const dihedral = scene.wing ? Math.tan(rad(scene.wing.dihedral)) : 0;
        scene.engines = offsets.map((oz) => {
          const extraR =
            number === 4 && Math.abs(oz) === zOut ? Math.max(0, zOut - z) : 0;
          return {
            at: [x + extraR * sweep, y + extraR * dihedral, oz],
            size,
            kind: engineKind,
            cylinders: knownPiston || model === "O-200-A" ? 4 : undefined,
          };
        });
        s.ready = true;
      }
      s.notes.push(
        isTurbofan
          ? "Nacelles start at the inlet plane. Pylons and cowlings are illustrative."
          : "The envelope starts at the propeller plane. Mounts and accessory shapes are illustrative."
      );
    } else if (number > 4)
      s.notes.push("Up to four engines are supported in the 3D layout.");
  }
  {
    const { s, guess, need, field, fact, resolved } = part(
      "prop",
      "Propellers"
    );
    if (d.unpowered || isTurbofan || d.engines === 0) {
      s.ready = true;
      s.notes.push(
        isTurbofan
          ? "Turbofan engines do not use propellers."
          : "Unpowered aircraft do not use propellers."
      );
    } else {
      const typical = propEstimates(d.engine, d.diameter);
      guess.blades = typical.blades;
      const diameter =
        need(
          d.diameter,
          "propeller diameter",
          "performance/take-off",
          positive,
          typical.diameterFt,
          "ft"
        ) * M_PER_FT;
      const hub = need(
        d.hub,
        "hub diameter ratio",
        "performance/take-off",
        positive.lt(1)
      );
      const blades = field(
        "blades",
        "Blade count",
        "Whole number of blades per propeller. The viewer supports up to 32.",
        count.positive().max(32),
        ""
      );
      if (!scene.engines)
        s.missing.push({
          path: "aircraft-layout",
          label: "engine installation",
        });
      if (d.engine?.name === "O-320-D2J")
        s.notes.push(
          "Cessna 172P landplane, Pilot’s Operating Handbook (1981), §1. McCauley two-blade, 74–75 in diameter."
        );
      if (d.engine?.name === "O-200-A")
        s.notes.push(
          "Cessna 150M, Pilot’s Operating Handbook (1976), §1. Two blades, 67.5–69 in diameter."
        );
      if (scene.engines && resolved(diameter, hub, blades)) {
        scene.prop = { diameter, hub: hub * diameter, blades };
        s.ready = true;
        fact("Diameter", metres(diameter));
        s.notes.push("Blade sections and pitch are illustrative.");
      }
    }
  }
  {
    const { s, guess, field, resolved } = part("cabin", "Cabin clearances");
    Object.assign(guess, cabinEstimates(scene.body));
    const width = field(
      "width",
      "Clear width",
      "Internal width between side linings at the seats."
    );
    const height = field(
      "height",
      "Clear height",
      "Internal height from floor to headlining."
    );
    const floor = field("floor", "Floor height", heightHint, signed);
    if (resolved(width, height, floor)) {
      scene.cabin = { width, height, floor };
      s.ready = true;
    }
    s.notes.push(
      "Gudmundsson, General Aviation Aircraft Design (2013), ch. 12, p. 533, Fig. 12-15 recommends 20 in per person and 44 in of height for upright seating. The height guidance excludes sailplanes."
    );
  }
  {
    const { s, guess, field, need, read, value, fact, resolved } = part(
      "people",
      "Seats and occupants"
    );
    const n = need(d.pilots, "pilot count", "mtow", count),
      p = need(d.passengers, "passenger count", "mtow", count);
    const total = n + p;
    if (total > 0 && total <= 32) {
      fact("Occupants", n + " crew, " + p + " passengers");
      Object.assign(guess, seatEstimates(total, scene.cabin));
      const abreast = value("across", count.positive().max(total));
      const seats = (
        x: number,
        y: number,
        across: number,
        pitch: number,
        spacing: number
      ) =>
        Array.from({ length: total }, (_, i) => {
          const row = Math.floor(i / across),
            cols = Math.min(across, total - row * across);
          const at: Point = [
            x + row * pitch,
            y,
            ((i % across) - (cols - 1) / 2) * spacing,
          ];
          const name = i < n ? "Pilot " + (i + 1) : "Passenger " + (i - n + 1);
          return { at, height: value("height"), pilot: i < n, name, row };
        });
      const spread = abreast > 1 ? value("spacing") : 0;
      const typed = (key: string) => {
        const { value, result } = read(key, signed);
        return value ? (result.data ?? NaN) : undefined;
      };
      if (abreast)
        Object.assign(
          guess,
          rowEstimates(
            scene,
            value("height"),
            ((abreast - 1) / 2) * spread,
            { x: typed("x"), y: typed("y") },
            (x, y) =>
              seats(x, y, abreast, total > abreast ? value("pitch") : 0, spread)
          )
        );
      const x = field("x", "First row", lengthHint, signed),
        y = field("y", "Seat height", heightHint, signed);
      const h = field(
        "height",
        "Seated height",
        "Seat cushion to crown. The pose and limb proportions illustrate the available space."
      );
      const across = field(
        "across",
        "Seats per row",
        "Number of seats across the cabin.",
        count.positive().max(total),
        ""
      );
      const pitch =
        total > across
          ? field(
              "pitch",
              "Row pitch",
              "Distance between successive seat reference points."
            )
          : 0;
      const spacing =
        across > 1
          ? field(
              "spacing",
              "Seat spacing",
              "Lateral distance between adjacent seat centres."
            )
          : 0;
      if (resolved(x, y, h, across, pitch, spacing)) {
        const people = seats(x, y, across, pitch, spacing).map((person, i) => {
          const offset = (axis: string) =>
            field(
              i + axis,
              person.name + " " + axis,
              "Offset from the row position. X moves aft, Y up and Z across the cabin.",
              signed,
              "m",
              true
            );
          const delta = ["X", "Y", "Z"].map((axis) => offset(axis) || 0);
          return {
            ...person,
            at: person.at.map((p, axis) => p + delta[axis]) as Point,
          };
        });
        if (!s.fields.some((f) => f.error)) {
          scene.people = people;
          s.ready = true;
        }
      }
    } else if (total > 32)
      s.notes.push("The viewer supports up to 32 occupants.");
    s.notes.push(
      "FAR Part 23 § 23.771 (Sadraey, Aircraft Design, 2012, ch. 8, p. 451, Fig. 8.18) requires pilots and aerodynamic controls to stay clear of ±5° from the plane of rotation of any inboard propeller; avoiding passenger seats there is also recommended.",
      "Seat positions do not change the mass balance. Use the Cabin view to inspect each row."
    );
    if (scene.cabin) {
      const cabinNotes = sections.find(({ id }) => id === "cabin")!.notes;
      const rows = scene.people?.map((person) => person.row) ?? [];
      const seats = Math.max(
        0,
        ...rows.map((r) => rows.filter((j) => j === r).length)
      );
      if (scene.cabin.width < seats * uprightSeating.perSeat * inch)
        cabinNotes.push("Below the recommended width for " + seats + " abreast.");
      if (!d.glider && scene.cabin.height < uprightSeating.height * inch)
        cabinNotes.push("Below the recommended upright height.");
    }
  }
  {
    const { s, guess, need, field, fact, resolved } = part(
      "tanks",
      "Fuel tanks"
    );
    const n = need(g.nTanks, "tank count", weights, count.positive(), {
      value: 2,
      basis: "One tank in each wing.",
    });
    Object.assign(
      guess,
      tankEstimates(n, d.fuel && (d.fuel * 3.785411784) / 1000, scene)
    );
    const x = field("x", "Centre station", lengthHint, signed),
      y = field("y", "Centre height", heightHint, signed);
    const z =
      n > 1
        ? field(
            "z",
            "Pair offset",
            "Distance from the centreline to the first tank on each side."
          )
        : 0;
    const step =
      n > 3
        ? field(
            "step",
            "Pair spacing",
            "Distance to the next tank farther out on each side."
          )
        : 0;
    const size: Point = [
      field("length", "Length", "Outside length along the aircraft."),
      field("height", "Depth", "Outside vertical dimension."),
      field("width", "Width", "Outside dimension along the span."),
    ];
    if (n > 32) s.notes.push("The viewer supports up to 32 tanks.");
    else if (resolved(n, x, y, z, step, ...size)) {
      const sweep = scene.wing ? Math.tan(rad(scene.wing.sweep)) : 0;
      const dihedral = scene.wing ? Math.tan(rad(scene.wing.dihedral)) : 0;
      scene.tanks = Array.from({ length: n }, (_, i) => {
        const tz =
          i === n - 1 && n % 2
            ? 0
            : (i % 2 ? 1 : -1) * (z + Math.floor(i / 2) * step);
        const r = Math.abs(tz);
        return {
          size,
          at: [x + r * sweep, y + r * dihedral, tz],
        };
      });
      s.ready = true;
      fact("Tanks", String(n));
      const litres = size[0] * size[1] * size[2] * n * 1000;
      fact(
        "Box volume",
        litres.toFixed(1) + " L",
        "Tank count × length × width × depth. This is an outer bound on capacity."
      );
      if (d.fuel !== null) {
        const required = d.fuel * 3.785411784;
        fact(
          "Mission fuel",
          required.toFixed(1) + " L",
          "Fuel volume in US gallons × 3.785411784."
        );
        if (required > litres)
          s.notes.push(
            "The tank envelopes are too small for the mission fuel."
          );
      }
    }
    s.notes.push(
      "Tanks are mirrored in pairs and follow wing sweep and dihedral from the root station and height. An odd tank sits on the centreline. Box volume makes no allowance for walls or unusable fuel."
    );
  }
  {
    const { s, guess, need, value, field, resolved, fact } = part(
      "gear",
      "Landing gear"
    );
    const tyre = tyreEstimates(d.type, d.mtow);
    const inches = (
      raw: number | undefined,
      label: string,
      path: string,
      standIn?: Estimate
    ) => need(raw, label, path, positive, standIn, "in") * inch;
    const width = inches(
        g.tyreWidthIn,
        "tyre width",
        "drag-analysis",
        tyre.width
      ),
      diameter = inches(
        g.tyreDiameterIn,
        "tyre diameter",
        "drag-analysis",
        tyre.diameter
      );
    Object.assign(guess, gearEstimates(scene, { diameter, width }));
    const legs = legEstimates(scene, {
      axle: value("axle", signed),
      nose: value("nose", signed),
      track: value("track"),
    });
    const mainLeg = inches(g.lMainGearIn, "main strut", weights, legs.main),
      noseLeg = inches(g.lNoseGearIn, "nose strut", weights, legs.nose);
    const nose = field("nose", "Nose axle", lengthHint, signed),
      main = field("main", "Main axle", lengthHint, signed);
    const track = field(
      "track",
      "Main track",
      "Distance between main wheel centres."
    );
    const axle = field("axle", "Axle height", heightHint, signed);
    if (resolved(width, diameter, mainLeg, noseLeg, nose, main, track, axle)) {
      scene.gear = {
        width,
        diameter,
        mainLeg,
        noseLeg,
        nose,
        main,
        track,
        axle,
      };
      s.ready = true;
      fact("Tyre diameter", metres(diameter));
      fact("Tyre width", metres(width));
      if (scene.prop && scene.engines)
        fact(
          "Disc clearance",
          metres(
            scene.engines[0].at[1] -
              scene.prop.diameter / 2 -
              axle +
              diameter / 2
          ),
          "Shaft height minus propeller radius minus ground height, with unloaded tyres and vertical struts."
        );
    }
    s.notes.push(
      "All three wheels use the tyre size from Drag. Legs are shown vertical and unloaded."
    );
  }
  sections.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  return { scene, sections, finish, warnings: checks(scene) };
}

export function useLayout(projectId: string): Layout {
  const design = useAtomValue(designAtom);
  const [choices, set] = usePersistentState<Choices>(
    "design:layout:v1:" + projectId,
    {}
  );
  const [draft, edit] = useState<string | null>(null);
  const setLength = useSetAtom(a.fuselageLengthOverrideMAtom);
  return useMemo(() => {
    const result = assemble(design, choices, (changes) =>
      set((now) => ({ ...now, entries: { ...now.entries, ...changes } }))
    );
    const body = result.sections[0];
    const proposed = decimal.pipe(positive).safeParse(draft);
    if (draft !== null) {
      body.fields.push({
        id: "length",
        label: "New overall length",
        unit: "m",
        hint: "Measure from nose to tail. Applying this value changes the length used by the other sheets.",
        value: draft,
        set: edit,
        error: proposed.success ? undefined : "Enter a positive length.",
      });
      if (proposed.success)
        body.actions?.push({
          label: "Apply length to design",
          run: () => {
            setLength(proposed.data);
            edit(null);
          },
        });
      body.actions?.push({ label: "Cancel", run: () => edit(null) });
    } else {
      body.actions?.push({ label: "Set overall length", run: () => edit("") });
      if (!design.estimate)
        body.actions?.push({
          label: "Use estimated length",
          run: () => setLength(null),
        });
    }
    return {
      ...result,
      setFinish: (finish) => set((now) => ({ ...now, finish })),
    };
  }, [choices, design, draft, set, setLength]);
}
