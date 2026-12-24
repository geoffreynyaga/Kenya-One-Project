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
import { checks, rad, type SceneData, type Point } from "./model";
import {
  allowedMounts,
  estimateEngineEnvelope,
  estimatedFirewallX,
  lookupEngineMetadata,
  MOUNT_LABELS,
  recommendedEnginePlacement,
  type EngineMount,
  type EngineType,
} from "./enginePlacement";
import { uprightSeating } from "./fuselage";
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
type Choices = { finish?: Finish; entries?: Record<string, string> };
type Write = (changes: Record<string, string>) => void;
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
    engines: read("engineCount", count.positive()),
    diameter: read("propellerDiameterFt"),
    hub: read("hubDiameterRatio", positive.lt(1)),
    aircraftType: get(a.aircraftTypeAtom),
    mtowLb: mtow,
    glider: get(a.aircraftTypeAtom).startsWith("SailPlane"),
  };
}
const designAtom = atom(readDesign);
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
    function need(raw: unknown, label: string, path: string, rule = positive) {
      const result = rule.safeParse(raw);
      if (!result.success) s.missing.push({ label, path });
      return result.success ? result.data : NaN;
    }
    function field(
      key: string,
      label: string,
      hint: string,
      rule = positive,
      unit = "m",
      optional = false
    ) {
      const name = id + "." + key;
      const raw = choices.entries?.[name];
      const value = typeof raw === "string" ? raw : "";
      const result = decimal.pipe(rule).safeParse(value);
      s.fields.push({
        id: key,
        label,
        hint: (optional ? "Optional. " : "") + hint,
        unit,
        value,
        error:
          !result.success && value.trim()
            ? result.error.issues[0].message
            : undefined,
        set: (raw) => write({ [name]: raw }),
      });
      return result.success ? result.data : NaN;
    }
    const fact = (label: string, value: string, hint?: string) =>
      s.facts.push({ label, value, hint });
    const resolved = (...numbers: number[]) => numbers.every(Number.isFinite);
    return { s, need, field, fact, resolved };
  };
  const g = d.spare;
  {
    const { s, need, fact, resolved } = part("body", "Fuselage");
    const length = need(d.length, "takeoff weight for length", "mtow"),
      width = need(g.wFuselageFt, "fuselage width", weights) * M_PER_FT,
      depth = need(g.dFsFt, "structural depth", weights) * M_PER_FT;
    if (resolved(length, width, depth)) {
      scene.body = { length, width, depth };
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
    const { s, need, field, fact, resolved } = part("wing", "Wing and ribs");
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
    const { s, need, field, resolved, fact } = part(
      vertical ? "fin" : "tail",
      vertical ? "Fin" : "Tailplane"
    );
    const path = vertical ? "control/rudder" : "control/elevator";
    const [area, ar, taper] = (vertical ? d.vertical : d.horizontal).map(
      (n, i) => need(n, ["area", "aspect ratio", "taper"][i], path)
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
      const span = Math.sqrt(area * ar);
      scene[vertical ? "fin" : "tail"] = {
        x,
        y,
        reach: vertical ? span : span / 2,
        root: (2 * area) / (span * (1 + taper)),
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
        metres(span),
        "Square root of area × aspect ratio."
      );
    }
    s.notes.push(
      "The preview uses symmetric sections with no twist or incidence."
    );
  }
  {
    const { s, field, need, fact, resolved } = part(
      "people",
      "Seats and occupants"
    );
    const n = need(d.pilots, "pilot count", "mtow", count),
      p = need(d.passengers, "passenger count", "mtow", count);
    const total = n + p;
    if (total > 0 && total <= 32) {
      fact("Occupants", n + " crew, " + p + " passengers");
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
        const people = Array.from({ length: total }, (_, i) => {
          const row = Math.floor(i / across),
            cols = Math.min(across, total - row * across);
          const name = i < n ? "Pilot " + (i + 1) : "Passenger " + (i - n + 1);
          const offset = (axis: string) =>
            field(
              i + axis,
              name + " " + axis,
              "Offset from the row position. X moves aft, Y up and Z across the cabin.",
              signed,
              "m",
              true
            );
          const delta = ["X", "Y", "Z"].map((axis) => offset(axis));
          const at: Point = [
            x + row * pitch + (delta[0] || 0),
            y + (delta[1] || 0),
            ((i % across) - (cols - 1) / 2) * spacing + (delta[2] || 0),
          ];
          return { at, height: h, pilot: i < n, name, row };
        });
        if (!s.fields.some((f) => f.error)) {
          scene.people = people;
          s.ready = true;
        }
      }
    } else if (total > 32)
      s.notes.push("The viewer supports up to 32 occupants.");
    s.notes.push(
      "Seat positions do not change the mass balance. Use the Cabin view to inspect each row."
    );
  }
  {
    const { s, field, resolved } = part("cabin", "Cabin clearances");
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
    if (scene.cabin) {
      const rows = scene.people?.map((person) => person.row) ?? [];
      const seats = Math.max(
        0,
        ...rows.map((r) => rows.filter((j) => j === r).length)
      );
      if (width < seats * uprightSeating.perSeat * inch)
        s.notes.push("Below the recommended width for " + seats + " abreast.");
      if (!d.glider && height < uprightSeating.height * inch)
        s.notes.push("Below the recommended upright height.");
    }
  }
  let selectedEngineType: EngineType = "piston";
  {
    const { s, need, field, fact, resolved } = part(
      "engines",
      "Engine installation"
    );
    const number = need(d.engines, "engine count", "sref", count.positive());
    if (!d.engine) s.missing.push({ path: "sref", label: "engine selection" });
    else if (number === 1 || number === 2) {
      const model = d.engine.name;
      const meta = lookupEngineMetadata(model, d.engine.ratedHp);
      selectedEngineType = meta.engineType;
      const rec = recommendedEnginePlacement(
        d.aircraftType,
        meta.engineType,
        number,
        d.mtowLb
      );
      const validMounts = allowedMounts(number, meta.engineType);
      const chosenMount = choices.entries?.["engines.mount"] as
        | EngineMount
        | undefined;
      const mount: EngineMount =
        chosenMount && validMounts.includes(chosenMount)
          ? chosenMount
          : rec.mount;

      fact("Model", model);
      fact(
        "Category",
        meta.engineType === "piston"
          ? meta.cylinders
            ? `Opposed piston (${meta.cylinders}-cyl)`
            : "Piston"
          : meta.engineType === "turboprop"
            ? "Turboprop"
            : "Turbofan"
      );
      fact("Mount", MOUNT_LABELS[mount], `${rec.rule} ${rec.citation}`);

      for (const alt of validMounts) {
        if (alt !== mount)
          s.actions?.push({
            label: `Use ${MOUNT_LABELS[alt].toLowerCase()}`,
            run: () => write({ "engines.mount": alt }),
          });
      }

      const x = field(
          "x",
          meta.engineType === "turbofan" ? "Inlet plane" : "Propeller plane",
          lengthHint,
          signed
        ),
        y = field("y", "Shaft height", heightHint, signed);
      const z =
        number === 2
          ? field(
              "z",
              "Shaft offset",
              "Distance from the centreline to either engine."
            )
          : 0;
      const known = model === "O-320-D2J";
      const estimate = known ? null : estimateEngineEnvelope(meta);
      const size: Point = known
        ? [29.05 * inch, 23 * inch, 32.24 * inch]
        : (["Length", "Height", "Width"].map((key) =>
            field(
              model + key,
              key,
              estimate
                ? `Overall engine dimension including accessories. ${estimate.citation}`
                : "Overall engine dimension including accessories for the selected model."
            )
          ) as Point);
      if (known)
        fact(
          "L × H × W",
          "29.05 × 23 × 32.24 in",
          "Lycoming O-320 Series Operator’s Manual, Table 1, p. 1-3, D2J."
        );
      else if (estimate) {
        fact("Raymer estimate", estimate.summary, estimate.citation);
        s.actions?.push({
          label: "Apply Raymer envelope",
          run: () =>
            write({
              ["engines." + model + "Length"]: estimate.lengthM.toFixed(3),
              ["engines." + model + "Height"]: estimate.heightM.toFixed(3),
              ["engines." + model + "Width"]: estimate.widthM.toFixed(3),
            }),
        });
      }
      if (model === "O-200-A")
        s.notes.push(
          "EASA IM.E.101 issue 3, p. 6 gives inconsistent length units for the O-200-A. Use your installation drawing or the Raymer statistical estimate."
        );
      if (resolved(...size, x, y, z)) {
        const firewallX =
          mount === "nose-buried" ? estimatedFirewallX(x, size[0]) : undefined;
        scene.engines = (number === 2 ? [-1, 1] : [0]).map((side) => ({
          at: [x, y, side * z],
          size,
          cylinders: meta.cylinders,
          kind: meta.engineType,
          mount,
          firewallX,
        }));
        s.ready = true;
        if (firewallX !== undefined)
          fact(
            "Est. firewall",
            metres(firewallX),
            "Gudmundsson (2013), ch. 7, Fig. 7-17, p. 212 recommends at least 6 in behind a piston engine for mounts and accessories; Raymer (6th ed., 2018), ch. 10, pp. 322–323, Fig. 10.27 places the engine roughly half its length ahead of the firewall."
          );
      }
      s.notes.push(
        rec.rule,
        meta.engineType === "turbofan"
          ? "The envelope starts at the inlet lip. Nacelle and pylon contours are illustrative."
          : "The envelope starts at the propeller plane. Mounts and accessory shapes are illustrative."
      );
    } else if (number > 2)
      s.notes.push(
        "Only centreline singles and symmetric twins are supported."
      );
  }
  {
    const { s, need, field, fact, resolved } = part("prop", "Propellers");
    if (selectedEngineType === "turbofan") {
      s.notes.push("Turbofan engine selected. Propellers do not apply.");
    } else {
      const diameter =
        need(d.diameter, "propeller diameter", "performance/take-off") *
        M_PER_FT;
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
    const { s, need, field, fact, resolved } = part("tanks", "Fuel tanks");
    const n = need(g.nTanks, "tank count", weights, count.positive());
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
    const { s, need, field, resolved, fact } = part("gear", "Landing gear");
    const width = need(g.tyreWidthIn, "tyre width", "drag-analysis") * inch,
      diameter =
        need(g.tyreDiameterIn, "tyre diameter", "drag-analysis") * inch;
    const mainLeg = need(g.lMainGearIn, "main strut", weights) * inch,
      noseLeg = need(g.lNoseGearIn, "nose strut", weights) * inch;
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
      "All three wheels use the tyre size from Drag. Legs are shown vertical and unloaded.",
      "Single-engine tractors commonly attach the nose gear to the firewall (Sadraey, 2012, ch. 8, Fig. 8.17, p. 450). FAR 23.925 requires at least 7 in propeller ground clearance for nose-wheel gear, 9 in for tailwheel gear, and 18 in over water."
    );
  }
  return { scene, sections, finish, warnings: checks(scene, d.aircraftType) };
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
