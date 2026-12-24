import tailSitterChoices from "../../drones/model/designs/tail-sitter-inspection.json";
import vtolSurveyChoices from "../../drones/model/designs/vtol-survey.json";
import { exportStudy } from "../../drones/model/revisions";
import { createStudy } from "../../drones/model/study";

export type GalleryDesignType = "aircraft" | "drone";

export interface GalleryDesignView {
  label: string;
  src: string;
  alt: string;
  width: number;
  height: number;
}

export interface AircraftDesignExport {
  format: "ostrich-aircraft-design";
  schema: 1;
  design: {
    id: string;
    name: string;
    type: "aircraft";
    aircraftType: string;
    category: string;
    form: string;
    pax: number;
    crew: number;
    finish: "aluminium" | "carbon";
    dimensions: {
      spanM: number;
      lengthM: number;
    };
    sizing: {
      rangeKm: number;
      cruiseAltitudeFt: number;
      aspectRatio: number;
      wingLoadingLbFt2: number;
      powerLoadingLbHp: number;
      engineCount: number;
      engineName?: string;
      sweepQuarterChordDeg?: number;
      mtowLb?: number;
      cd0?: number;
      tailConfiguration?: string;
      bladeCount?: number;
    };
    summary: string;
  };
}

export type GalleryJsonExport =
  | ReturnType<typeof exportStudy>
  | AircraftDesignExport;

export interface GalleryDesign {
  id: string;
  name: string;
  type: GalleryDesignType;
  /** Short form label, e.g. VTOL, canard, sailplane, single piston. */
  form: string;
  /** Passenger count for crewed aircraft; null for uncrewed drones. */
  pax: number | null;
  /** Crew count for crewed aircraft; null for uncrewed drones. */
  crew: number | null;
  /** Plain-language summary shown on the card. */
  summary: string;
  /** Key measured figures for quick scanning. */
  specs: readonly { label: string; value: string }[];
  /** One or two cropped 3D renders (e.g. Solid and See-through). */
  views: readonly [GalleryDesignView, ...GalleryDesignView[]];
  /** Suggested filename when downloading the JSON export. */
  jsonFilename: string;
  /** Builds the complete JSON payload downloaded for this design. */
  buildJson: () => GalleryJsonExport;
}

const PUBLISHED_AT = new Date("2026-12-21T00:00:00.000Z");

const BLENDED_WING_CHOICES: Record<string, string> = {
  brief:
    "Hand-launched blended wing body carrying a 0.45 kg survey payload with a 2.6 m span.",
  role: "survey",
  profile: "overhead",
  launchElevation: "0",
  ceilingDatum: "launch",
  cruiseDatum: "launch",
  ceiling: "120",
  stationAltitude: "120",
  requiredTime: "45",
  timeMeasure: "endurance",
  payloadMass: "0.45",
  payloadEvent: "retain",
  payloadLength: "100",
  payloadWidth: "100",
  payloadHeight: "60",
  mount: "internal",
  launch: "hand",
  layout: "bwb",
  material: "carbon fibre",
  span: "2.6",
  rootChord: "0.96",
  tipChord: "0.18",
  breakShare: "0.28",
  breakChord: "0.42",
  sweep: "24",
  outerSweep: "20",
  dihedral: "0",
  thickness: "14",
  motorCount: "1",
  usableShare: "80",
  packEfficiency: "95",
  cruiseSpeed: "58",
  climbRate: "3",
  avionicsMass: "0.45",
  auxiliaryPower: "15",
  headwind: "0",
  reserveShare: "10",
  packPower: "600",
  structureShare: "25",
  subsystemsShare: "5",
  propulsionShare: "10",
  friction: "0.0055",
  spanEfficiency: "0.82",
  specificEnergy: "130",
  controllerEfficiency: "98",
  motorEfficiency: "95",
  propellerEfficiency: "80",
  maxLift: "1.1",
  sparMaterial: "carbon",
  sparOuter: "16",
  sparWall: "1",
  loadFactor: "4",
  ribMaterial: "birch",
  ribGapBody: "140",
  ribGapTip: "200",
  ribThickness: "3",
  "weight.energy": "100",
  "weight.mass": "100",
};

const CARGO_VTOL_CHOICES: Record<string, string> = {
  brief:
    "Heavy-lift cargo VTOL study carrying a 20 kg payload on a 5 m span with four separate lift rotors.",
  role: "delivery",
  profile: "return",
  outboundKm: "40",
  returnKm: "40",
  pack: "same",
  launchElevation: "0",
  ceilingDatum: "launch",
  cruiseDatum: "launch",
  ceiling: "150",
  outboundAltitude: "120",
  returnAltitude: "120",
  requiredTime: "120",
  timeMeasure: "endurance",
  payloadMass: "20",
  payloadEvent: "deliver",
  deliveredMass: "20",
  payloadLength: "480",
  payloadWidth: "300",
  payloadHeight: "260",
  mount: "internal",
  launch: "vtol",
  layout: "conventional",
  lift: "separate",
  material: "carbon fibre",
  outline: "straight",
  span: "5",
  rootChord: "0.52",
  tipChord: "0.34",
  sweep: "0",
  dihedral: "2",
  thickness: "15",
  bodyLength: "3.5",
  bodyWidth: "0.42",
  bodyHeight: "0.42",
  bodyShape: "sections",
  bodyNose: "1.15",
  finSpan: "0.95",
  finRoot: "0.34",
  finTip: "0.24",
  finSweep: "12",
  finPosition: "2.05",
  tailplaneSpan: "1.45",
  tailplaneRoot: "0.32",
  tailplaneTip: "0.24",
  tailplaneSweep: "0",
  tailplanePosition: "2.05",
  motorCount: "1",
  usableShare: "80",
  packEfficiency: "95",
  cruiseSpeed: "100",
  climbRate: "4",
  avionicsMass: "1.3",
  auxiliaryPower: "45",
  headwind: "0",
  reserveShare: "10",
  packPower: "600",
  structureShare: "30",
  subsystemsShare: "6",
  propulsionShare: "10",
  friction: "0.0055",
  spanEfficiency: "0.8",
  specificEnergy: "130",
  controllerEfficiency: "98",
  motorEfficiency: "95",
  propellerEfficiency: "80",
  maxLift: "1.3",
  boomMaterial: "carbon",
  boomOuter: "32",
  boomWall: "2",
  sparMaterial: "carbon",
  sparOuter: "32",
  sparWall: "2.5",
  loadFactor: "4",
  ribMaterial: "birch",
  ribGapBody: "180",
  ribGapTip: "300",
  ribThickness: "3",
};

function droneJson(
  id: string,
  name: string,
  choices: Record<string, string>
): ReturnType<typeof exportStudy> {
  return exportStudy({ ...createStudy(name, choices, PUBLISHED_AT), id });
}

function aircraftJson(
  design: AircraftDesignExport["design"]
): AircraftDesignExport {
  return {
    format: "ostrich-aircraft-design",
    schema: 1,
    design,
  };
}

/** Human-readable pax label shown on each card. */
export function formatPaxLabel(design: Pick<GalleryDesign, "type" | "pax" | "crew">): string {
  if (design.type === "drone" || design.pax === null) return "Uncrewed";
  const paxText = `${design.pax} pax`;
  if (design.crew && design.pax === 0) {
    return `${paxText}, ${design.crew} crew`;
  }
  return paxText;
}

/** Sentence-case form label while preserving acronyms such as VTOL. */
export function formatFormLabel(form: string): string {
  if (/^[A-Z0-9-]+$/.test(form)) return form;
  return form.charAt(0).toUpperCase() + form.slice(1);
}

/**
 * Every 3D aircraft and drone design showcased in the Ostrich gallery,
 * interleaved so general aviation and drones appear side by side.
 */
export const GALLERY_DESIGNS: readonly GalleryDesign[] = [
  {
    id: "vtol-survey",
    name: "Standard VTOL survey",
    type: "drone",
    form: "VTOL",
    pax: null,
    crew: null,
    summary:
      "Fixed-wing quadplane sized for a 15 km outbound survey with 20 minutes on station and separate lift rotors.",
    specs: [
      { label: "Span", value: "2.95 m" },
      { label: "Length", value: "1.93 m" },
      { label: "Launch mass", value: "8.13 kg" },
      { label: "Payload", value: "1 kg" },
    ],
    views: [
      {
        label: "Cutaway",
        src: "/gallery/drone-vtol-survey.webp",
        alt: "Standard VTOL survey drone with four lift rotors, ribs, battery and payload, 2.948 metres span",
        width: 1350,
        height: 950,
      },
    ],
    jsonFilename: "vtol-survey.json",
    buildJson: () =>
      droneJson("vtol-survey", "Standard VTOL survey", vtolSurveyChoices),
  },
  {
    id: "single-piston-prop",
    name: "Single piston prop",
    type: "aircraft",
    form: "single piston",
    pax: 3,
    crew: 1,
    summary:
      "Four-seat aluminium touring single powered by a Lycoming IO-360-A4M for 1,000 km range at 8,000 ft.",
    specs: [
      { label: "Span", value: "10.79 m" },
      { label: "Length", value: "8.32 m" },
      { label: "Crew", value: "1" },
      { label: "Engine", value: "Lycoming IO-360-A4M" },
    ],
    views: [
      {
        label: "Solid",
        src: "/gallery/aircraft-single.webp",
        alt: "Single piston propeller aircraft in solid aluminium finish, 10.79 metres span and 8.32 metres long",
        width: 1032,
        height: 770,
      },
      {
        label: "See-through",
        src: "/gallery/aircraft-single-xray.webp",
        alt: "Single piston propeller aircraft in see-through view showing four seats, engine, wing ribs and fuel tanks",
        width: 1032,
        height: 770,
      },
    ],
    jsonFilename: "single-piston-prop.json",
    buildJson: () =>
      aircraftJson({
        id: "single-piston-prop",
        name: "Single piston prop",
        type: "aircraft",
        aircraftType: "GA_Single",
        category: "General aviation, single engine",
        form: "single piston",
        pax: 3,
        crew: 1,
        finish: "aluminium",
        dimensions: { spanM: 10.79, lengthM: 8.32 },
        sizing: {
          rangeKm: 1000,
          cruiseAltitudeFt: 8000,
          aspectRatio: 7.4,
          wingLoadingLbFt2: 17,
          powerLoadingLbHp: 15.5,
          engineCount: 1,
          engineName: "Lycoming IO-360-A4M",
        },
        summary:
          "General aviation single-engine piston study with aluminium skin finish and 10 of 10 layout parts shown.",
      }),
  },
  {
    id: "cargo-vtol",
    name: "Cargo VTOL",
    type: "drone",
    form: "VTOL",
    pax: null,
    crew: null,
    summary:
      "Heavy-lift quadplane study carrying a 20 kg internal cargo box across a 5 m carbon wing.",
    specs: [
      { label: "Span", value: "5.00 m" },
      { label: "Length", value: "3.50 m" },
      { label: "Launch mass", value: "47.42 kg" },
      { label: "Payload", value: "20 kg" },
    ],
    views: [
      {
        label: "Cutaway",
        src: "/studies/cargo-vtol.webp",
        alt: "Cargo VTOL drone cutaway with four lift rotors, battery and 20 kg cargo bay, 5 metres span",
        width: 1350,
        height: 950,
      },
    ],
    jsonFilename: "cargo-vtol.json",
    buildJson: () => droneJson("cargo-vtol", "Cargo VTOL", CARGO_VTOL_CHOICES),
  },
  {
    id: "twin-turboprop",
    name: "Twin turboprop",
    type: "aircraft",
    form: "turboprop",
    pax: 9,
    crew: 2,
    summary:
      "Eleven-seat T-tail regional turboprop with twin PT6A-42 engines and four-blade propellers.",
    specs: [
      { label: "Span", value: "15.44 m" },
      { label: "Length", value: "13.40 m" },
      { label: "Crew", value: "2" },
      { label: "Engines", value: "2 × PT6A-42" },
    ],
    views: [
      {
        label: "Solid",
        src: "/gallery/aircraft-turboprop.webp",
        alt: "Twin turboprop aircraft with T-tail and four-blade propellers, 15.44 metres span and 13.40 metres long",
        width: 1032,
        height: 770,
      },
      {
        label: "See-through",
        src: "/gallery/aircraft-turboprop-xray.webp",
        alt: "Twin turboprop aircraft in see-through view showing eleven seats, twin nacelles and wing fuel tanks",
        width: 1032,
        height: 770,
      },
    ],
    jsonFilename: "twin-turboprop.json",
    buildJson: () =>
      aircraftJson({
        id: "twin-turboprop",
        name: "Twin turboprop",
        type: "aircraft",
        aircraftType: "Twin_Turboprop",
        category: "Turboprop, twin turboprop",
        form: "turboprop",
        pax: 9,
        crew: 2,
        finish: "aluminium",
        dimensions: { spanM: 15.44, lengthM: 13.4 },
        sizing: {
          rangeKm: 2000,
          cruiseAltitudeFt: 18000,
          aspectRatio: 9.8,
          wingLoadingLbFt2: 38,
          powerLoadingLbHp: 7.5,
          engineCount: 2,
          engineName: "Pratt & Whitney Canada PT6A-42",
          tailConfiguration: "T-tail",
          bladeCount: 4,
        },
        summary:
          "Twin turboprop study sized for 9 passengers and 2 crew with T-tail and four-blade propellers.",
      }),
  },
  {
    id: "canard",
    name: "Composite canard",
    type: "aircraft",
    form: "canard",
    pax: 1,
    crew: 1,
    summary:
      "Two-seat carbon-fibre homebuilt with a 20° swept main wing and forward canard surface.",
    specs: [
      { label: "Span", value: "9.01 m" },
      { label: "Length", value: "6.20 m" },
      { label: "Takeoff weight", value: "1,543 lb" },
      { label: "Engine", value: "Lycoming O-320-D2J" },
    ],
    views: [
      {
        label: "Solid",
        src: "/gallery/aircraft-canard.webp",
        alt: "Composite canard aircraft in carbon finish with swept wing, 9.01 metres span and 6.20 metres long",
        width: 1032,
        height: 770,
      },
      {
        label: "See-through",
        src: "/gallery/aircraft-canard-xray.webp",
        alt: "Composite canard aircraft in see-through view showing tandem seats, engine and wing tanks",
        width: 1032,
        height: 770,
      },
    ],
    jsonFilename: "composite-canard.json",
    buildJson: () =>
      aircraftJson({
        id: "canard",
        name: "Composite canard",
        type: "aircraft",
        aircraftType: "Homebuilt_Composite",
        category: "Homebuilt, composite",
        form: "canard",
        pax: 1,
        crew: 1,
        finish: "carbon",
        dimensions: { spanM: 9.01, lengthM: 6.2 },
        sizing: {
          rangeKm: 1500,
          cruiseAltitudeFt: 10000,
          aspectRatio: 8.5,
          sweepQuarterChordDeg: 20,
          wingLoadingLbFt2: 15,
          powerLoadingLbHp: 11.5,
          engineCount: 1,
          engineName: "Lycoming O-320-D2J",
          mtowLb: 1543,
          tailConfiguration: "Canard · 30–50%",
        },
        summary:
          "Two-seat composite canard homebuilt with 0 layout warnings and 10 of 10 parts shown.",
      }),
  },
  {
    id: "blended-wing",
    name: "Blended wing",
    type: "drone",
    form: "blended wing",
    pax: null,
    crew: null,
    summary:
      "Hand-launched blended wing body with exposed ribs, carbon tubular spar and internal battery bay.",
    specs: [
      { label: "Span", value: "2.60 m" },
      { label: "Length", value: "0.96 m" },
      { label: "Launch mass", value: "2.13 kg" },
      { label: "Payload", value: "0.45 kg" },
    ],
    views: [
      {
        label: "Cutaway",
        src: "/studies/blended-wing.webp",
        alt: "Blended wing drone cutaway showing exposed ribs, carbon spar and battery bay, 2.6 metres span",
        width: 1350,
        height: 940,
      },
    ],
    jsonFilename: "blended-wing.json",
    buildJson: () =>
      droneJson("blended-wing", "Blended wing", BLENDED_WING_CHOICES),
  },
  {
    id: "glider",
    name: "Unpowered sailplane",
    type: "aircraft",
    form: "sailplane",
    pax: 1,
    crew: 1,
    summary:
      "High-aspect-ratio (AR 22) carbon-fibre two-seat sailplane with T-tail and slender 18.93 m wing.",
    specs: [
      { label: "Span", value: "18.93 m" },
      { label: "Length", value: "8.40 m" },
      { label: "Takeoff weight", value: "1,262 lb" },
      { label: "Aspect ratio", value: "22" },
    ],
    views: [
      {
        label: "Solid",
        src: "/gallery/aircraft-glider.webp",
        alt: "Unpowered carbon sailplane with high-aspect-ratio wing and T-tail, 18.93 metres span",
        width: 1032,
        height: 770,
      },
      {
        label: "See-through",
        src: "/gallery/aircraft-glider-xray.webp",
        alt: "Unpowered sailplane in see-through view showing two seats and internal wing ribs",
        width: 1032,
        height: 770,
      },
    ],
    jsonFilename: "unpowered-sailplane.json",
    buildJson: () =>
      aircraftJson({
        id: "glider",
        name: "Unpowered sailplane",
        type: "aircraft",
        aircraftType: "SailPlane_Unpowered",
        category: "Sailplane, unpowered",
        form: "sailplane",
        pax: 1,
        crew: 1,
        finish: "carbon",
        dimensions: { spanM: 18.93, lengthM: 8.4 },
        sizing: {
          rangeKm: 100,
          cruiseAltitudeFt: 5000,
          aspectRatio: 22,
          wingLoadingLbFt2: 7.2,
          powerLoadingLbHp: 20,
          engineCount: 0,
          mtowLb: 1262,
          tailConfiguration: "Sailplane · 65%",
        },
        summary:
          "Two-seat unpowered sailplane study with AR 22 wing and propulsion parts omitted from the 3D layout.",
      }),
  },
  {
    id: "flying-boat",
    name: "Twin flying boat",
    type: "aircraft",
    form: "flying boat",
    pax: 8,
    crew: 2,
    summary:
      "Ten-seat high-wing amphibious hull layout with twin GE Aerospace H80 turboprops mounted above spray height.",
    specs: [
      { label: "Span", value: "19.40 m" },
      { label: "Length", value: "14.60 m" },
      { label: "Takeoff weight", value: "10,658 lb" },
      { label: "Engines", value: "2 × GE H80" },
    ],
    views: [
      {
        label: "Solid",
        src: "/gallery/aircraft-boat.webp",
        alt: "High-wing twin-engine flying boat in aluminium finish, 19.40 metres span and 14.60 metres long",
        width: 1032,
        height: 770,
      },
      {
        label: "See-through",
        src: "/gallery/aircraft-boat-xray.webp",
        alt: "Twin flying boat in see-through view showing ten seats, high-wing ribs and fuel tanks",
        width: 1032,
        height: 770,
      },
    ],
    jsonFilename: "twin-flying-boat.json",
    buildJson: () =>
      aircraftJson({
        id: "flying-boat",
        name: "Twin flying boat",
        type: "aircraft",
        aircraftType: "Flying_Boat",
        category: "Marine, flying boat",
        form: "flying boat",
        pax: 8,
        crew: 2,
        finish: "aluminium",
        dimensions: { spanM: 19.4, lengthM: 14.6 },
        sizing: {
          rangeKm: 1200,
          cruiseAltitudeFt: 10000,
          aspectRatio: 9.5,
          wingLoadingLbFt2: 25,
          powerLoadingLbHp: 8.2,
          engineCount: 2,
          engineName: "GE Aerospace H80",
          mtowLb: 10658,
        },
        summary:
          "Pure flying boat study with high wing, zero layout warnings, and landing gear intentionally omitted.",
      }),
  },
  {
    id: "tail-sitter-inspection",
    name: "Tail-sitter inspection",
    type: "drone",
    form: "tail-sitter",
    pax: null,
    crew: null,
    summary:
      "Twin-motor flying wing that launches vertically and pitches over for an 8 km line inspection.",
    specs: [
      { label: "Span", value: "2.00 m" },
      { label: "Length", value: "0.61 m" },
      { label: "Launch mass", value: "2.65 kg" },
      { label: "Payload", value: "0.5 kg" },
    ],
    views: [
      {
        label: "Cutaway",
        src: "/studies/tail-sitter.webp",
        alt: "Tail-sitter flying wing drone with two propellers, battery and ribs, 2 metres span",
        width: 1350,
        height: 940,
      },
    ],
    jsonFilename: "tail-sitter-inspection.json",
    buildJson: () =>
      droneJson(
        "tail-sitter-inspection",
        "Tail-sitter inspection",
        tailSitterChoices
      ),
  },
  {
    id: "twin-piston-prop",
    name: "Twin piston prop",
    type: "aircraft",
    form: "twin",
    pax: 5,
    crew: 1,
    summary:
      "Six-seat light piston twin driven by two Lycoming IO-540-C engines for 1,300 km cross-country range.",
    specs: [
      { label: "Span", value: "12.93 m" },
      { label: "Length", value: "10.24 m" },
      { label: "Crew", value: "1" },
      { label: "Engines", value: "2 × Lycoming IO-540-C" },
    ],
    views: [
      {
        label: "Solid",
        src: "/gallery/aircraft-twin.webp",
        alt: "Twin piston propeller aircraft in solid aluminium finish, 12.93 metres span and 10.24 metres long",
        width: 1032,
        height: 770,
      },
      {
        label: "See-through",
        src: "/gallery/aircraft-twin-xray.webp",
        alt: "Twin piston propeller aircraft in see-through view showing six seats, twin engines and wing tanks",
        width: 1032,
        height: 770,
      },
    ],
    jsonFilename: "twin-piston-prop.json",
    buildJson: () =>
      aircraftJson({
        id: "twin-piston-prop",
        name: "Twin piston prop",
        type: "aircraft",
        aircraftType: "GA_Twin",
        category: "General aviation, twin engine",
        form: "twin",
        pax: 5,
        crew: 1,
        finish: "aluminium",
        dimensions: { spanM: 12.93, lengthM: 10.24 },
        sizing: {
          rangeKm: 1300,
          cruiseAltitudeFt: 9000,
          aspectRatio: 7.6,
          wingLoadingLbFt2: 26,
          powerLoadingLbHp: 12.5,
          engineCount: 2,
          engineName: "Lycoming IO-540-C",
        },
        summary:
          "Six-seat general aviation piston twin with aluminium skin finish and 10 of 10 layout parts shown.",
      }),
  },
  {
    id: "civil-jet",
    name: "Civil business jet",
    type: "aircraft",
    form: "jet",
    pax: 8,
    crew: 2,
    summary:
      "Ten-seat swept-wing jet with aft-mounted Williams FJ44-4A nacelles and T-tail for 3,000 km range.",
    specs: [
      { label: "Span", value: "15.20 m" },
      { label: "Length", value: "13.00 m" },
      { label: "Takeoff weight", value: "13,465 lb" },
      { label: "Engines", value: "2 × Williams FJ44-4A" },
    ],
    views: [
      {
        label: "Solid",
        src: "/gallery/aircraft-jet.webp",
        alt: "Civil jet transport with 18 degree swept wing, aft engines and T-tail, 15.20 metres span",
        width: 1032,
        height: 770,
      },
      {
        label: "See-through",
        src: "/gallery/aircraft-jet-xray.webp",
        alt: "Civil jet transport in see-through view showing ten seats, aft engine nacelles and wing structure",
        width: 1032,
        height: 770,
      },
    ],
    jsonFilename: "civil-business-jet.json",
    buildJson: () =>
      aircraftJson({
        id: "civil-jet",
        name: "Civil business jet",
        type: "aircraft",
        aircraftType: "Jet_Transport",
        category: "Jet, civil, jet transport",
        form: "jet",
        pax: 8,
        crew: 2,
        finish: "aluminium",
        dimensions: { spanM: 15.2, lengthM: 13 },
        sizing: {
          rangeKm: 3000,
          cruiseAltitudeFt: 18000,
          aspectRatio: 8.5,
          sweepQuarterChordDeg: 18,
          wingLoadingLbFt2: 46,
          powerLoadingLbHp: 3.2,
          engineCount: 2,
          engineName: "Williams FJ44-4A",
          mtowLb: 13465,
          cd0: 0.0217,
          tailConfiguration: "Aft-mounted engines · 45–50%",
        },
        summary:
          "Ten-seat civil jet transport study with aft-mounted twin turbofans and T-tail.",
      }),
  },
  {
    id: "four-seat-study",
    name: "Four-seat study",
    type: "aircraft",
    form: "single piston",
    pax: 3,
    crew: 1,
    summary:
      "Clean general aviation single reference study showing internal wing ribs, seats, fuel tanks and nose engine.",
    specs: [
      { label: "Span", value: "10.78 m" },
      { label: "Length", value: "7.62 m" },
      { label: "Crew", value: "1" },
      { label: "Skin", value: "Aluminium" },
    ],
    views: [
      {
        label: "Cutaway",
        src: "/gallery/aircraft-four-seat-cutaway.webp",
        alt: "Four-seat single-engine aircraft cutaway showing wing ribs, four occupants, fuel tanks, engine and landing gear",
        width: 1200,
        height: 898,
      },
      {
        label: "Solid",
        src: "/images/ga-aluminium.webp",
        alt: "Four-seat single-engine light aircraft with solid aluminium skin",
        width: 1600,
        height: 1000,
      },
    ],
    jsonFilename: "four-seat-study.json",
    buildJson: () =>
      aircraftJson({
        id: "four-seat-study",
        name: "Four-seat study",
        type: "aircraft",
        aircraftType: "GA_Single",
        category: "General aviation, single engine",
        form: "single piston",
        pax: 3,
        crew: 1,
        finish: "aluminium",
        dimensions: { spanM: 10.78, lengthM: 7.62 },
        sizing: {
          rangeKm: 1000,
          cruiseAltitudeFt: 8000,
          aspectRatio: 7.4,
          wingLoadingLbFt2: 17,
          powerLoadingLbHp: 15.5,
          engineCount: 1,
          engineName: "Lycoming O-320-D2J",
        },
        summary:
          "Reference four-seat general aviation study with zero layout warnings in both solid and cutaway views.",
      }),
  },
  {
    id: "agricultural",
    name: "Agricultural sprayer",
    type: "aircraft",
    form: "agricultural",
    pax: 0,
    crew: 1,
    summary:
      "Single-pilot utility turboprop study with a PT6A-67AG engine and five-blade propeller for low-altitude work.",
    specs: [
      { label: "Span", value: "3.86 m" },
      { label: "Length", value: "10.80 m" },
      { label: "Crew", value: "1" },
      { label: "Engine", value: "PT6A-67AG" },
    ],
    views: [
      {
        label: "Solid",
        src: "/gallery/aircraft-agricultural.webp",
        alt: "Single-pilot agricultural aircraft with five-blade propeller in aluminium finish",
        width: 1032,
        height: 770,
      },
      {
        label: "See-through",
        src: "/gallery/aircraft-agricultural-xray.webp",
        alt: "Agricultural aircraft in see-through view showing single pilot seat and fuel tanks",
        width: 1032,
        height: 770,
      },
    ],
    jsonFilename: "agricultural-sprayer.json",
    buildJson: () =>
      aircraftJson({
        id: "agricultural",
        name: "Agricultural sprayer",
        type: "aircraft",
        aircraftType: "Agricultural",
        category: "Special purpose, agricultural",
        form: "agricultural",
        pax: 0,
        crew: 1,
        finish: "aluminium",
        dimensions: { spanM: 3.86, lengthM: 10.8 },
        sizing: {
          rangeKm: 600,
          cruiseAltitudeFt: 3000,
          aspectRatio: 7.5,
          wingLoadingLbFt2: 30,
          powerLoadingLbHp: 9.5,
          engineCount: 1,
          engineName: "Pratt & Whitney Canada PT6A-67AG",
          bladeCount: 5,
        },
        summary:
          "Single-pilot special-purpose agricultural turboprop study with five-blade propeller.",
      }),
  },
  {
    id: "cargo-bomber",
    name: "Swept-wing cargo or bomber",
    type: "aircraft",
    form: "cargo or bomber",
    pax: 0,
    crew: 4,
    summary:
      "Illustrative four-crew carbon-fibre airframe with 32° wing sweep and twin underwing CFM56-7B24 nacelles.",
    specs: [
      { label: "Span", value: "9.43 m" },
      { label: "Length", value: "16.50 m" },
      { label: "Crew", value: "4" },
      { label: "Engines", value: "2 × CFM56-7B24" },
    ],
    views: [
      {
        label: "Solid",
        src: "/gallery/aircraft-bomber.webp",
        alt: "Swept-wing twin-engine cargo or bomber airframe in carbon finish, 16.50 metres long",
        width: 1032,
        height: 770,
      },
      {
        label: "See-through",
        src: "/gallery/aircraft-bomber-xray.webp",
        alt: "Swept-wing cargo or bomber airframe in see-through view showing four crew seats and underwing engines",
        width: 1032,
        height: 770,
      },
    ],
    jsonFilename: "cargo-bomber.json",
    buildJson: () =>
      aircraftJson({
        id: "cargo-bomber",
        name: "Swept-wing cargo or bomber",
        type: "aircraft",
        aircraftType: "Military_cargo_or_bomber",
        category: "Jet, military, cargo or bomber",
        form: "cargo or bomber",
        pax: 0,
        crew: 4,
        finish: "carbon",
        dimensions: { spanM: 9.43, lengthM: 16.5 },
        sizing: {
          rangeKm: 5000,
          cruiseAltitudeFt: 18000,
          aspectRatio: 8.5,
          sweepQuarterChordDeg: 32,
          wingLoadingLbFt2: 55,
          powerLoadingLbHp: 3.5,
          engineCount: 2,
          engineName: "CFM International CFM56-7B24",
          mtowLb: 6192,
          cd0: 0.0597,
        },
        summary:
          "Illustrative four-crew swept-wing airframe study in carbon finish with twin underwing engines.",
      }),
  },
];

/** Distinct form labels in display order for optional filtering. */
export const GALLERY_FORMS: readonly string[] = Array.from(
  new Set(GALLERY_DESIGNS.map((design) => design.form))
);
