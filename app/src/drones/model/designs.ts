import {
  COMMERCIAL_AIRCRAFT,
  type CommercialAircraft,
} from "./commercialAircraft";
import handLaunched from "./designs/hand-launched-survey.json";
import tailSitter from "./designs/tail-sitter-inspection.json";
import vtol from "./designs/vtol-survey.json";
import { BODY_SHAPE } from "./designFields";
import { FUSELAGE_BASIS, fuselageOf } from "./fuselages";
import { LAUNCH } from "./launchFields";
import { LAYOUT, LIFT, MATERIAL_ID } from "./layoutFields";
import { AIRFRAMES } from "./referenceAirframes";

/** A design a new study can begin from. */
export interface ExistingDesign {
  /** Also names its published file, so never change one. */
  id: string;
  name: string;
  /** The figures a person compares designs by, in one line. */
  figures: string;
  /** The published figures one per row, each label carrying its unit. */
  facts?: { label: string; value: string }[];
  /** What is and is not taken from the original. */
  note: string;
  source?: { name: string; url?: string };
  /** A picture of the real aircraft, served from `public/`. */
  photo?: string;
  choices: Record<string, string>;
}

const list = (items: string[]) =>
  items.length > 1
    ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`
    : items[0];

const range = ([low, high]: [number, number]) =>
  low === high ? `${low}` : `${low} to ${high}`;

function fromCommercial(aircraft: CommercialAircraft): ExistingDesign {
  const fuselage = fuselageOf(aircraft.id);
  const { spanM, lengthM, wingAreaM2, takeoffKg, payloadKg } = aircraft;
  const { cruiseMps, material, emptyKg, stallMps, endurance } = aircraft;
  const facts = [
    ["Span (m)", spanM],
    ["Length (m)", lengthM],
    ["Wing area (m²)", wingAreaM2],
    ["Take-off mass (kg)", takeoffKg],
    ["Mass without battery (kg)", emptyKg],
    ["Heaviest payload (kg)", payloadKg],
    ["Cruise speed (m/s)", cruiseMps && range(cruiseMps)],
    ["Stall speed (m/s)", stallMps],
    ["Endurance", endurance],
  ].flatMap(([label, value]) =>
    value === undefined ? [] : [{ label: `${label}`, value: `${value}` }]
  );
  const published = [
    "span",
    lengthM && "length",
    cruiseMps && "cruise speed",
    wingAreaM2 && "wing area",
    payloadKg && "heaviest payload",
  ].filter((item) => typeof item === "string");
  return {
    id: aircraft.id,
    name: aircraft.name,
    figures: [
      `${spanM} m span`,
      `${takeoffKg} kg take-off`,
      payloadKg && `${payloadKg} kg payload`,
      aircraft.endurance,
    ]
      .filter(Boolean)
      .join(" · "),
    facts,
    note: [
      `The ${list(published)} ${published.length > 1 ? "are published. They start as estimates" : "is published. It starts as an estimate"} to confirm, like the rest.`,
      fuselage && FUSELAGE_BASIS[fuselage.basis],
      aircraft.drawn,
      aircraft.engine &&
        "The real one cruises on an engine. Only battery flight is worked out here, so expect a shorter flight.",
    ]
      .filter(Boolean)
      .join(" "),
    source: { name: `${aircraft.name} figures`, url: aircraft.url },
    photo: aircraft.photo && `/drones/aircraft/${aircraft.id}.webp`,
    choices: {
      [LAUNCH.id]: aircraft.launch,
      [LAYOUT.id]: aircraft.layout,
      ...(aircraft.lift && { [LIFT.id]: aircraft.lift }),
      ...(material && { [MATERIAL_ID]: material }),
      ...(fuselage && { [BODY_SHAPE.id]: "sections" }),
      motorCount: aircraft.motors,
      referenceAirframe: aircraft.id,
    },
  };
}

const COMPLETE = "Every entry is filled in, so its results show at once.";

/** Complete studies first, then real aircraft with their published figures. */
export const DESIGNS: ExistingDesign[] = [
  {
    id: "vtol-survey",
    name: "Standard VTOL survey",
    figures: "2.95 m span · 1 kg payload · 15 km each way, 20 min on station",
    note: COMPLETE,
    choices: vtol,
  },
  {
    id: "tail-sitter-inspection",
    name: "Tail-sitter inspection",
    figures: "2 m span · 0.5 kg payload · 8 km each way, 10 min on station",
    note: COMPLETE,
    choices: tailSitter,
  },
  {
    id: "hand-launched-survey",
    name: "Hand-launched survey",
    figures: "2.26 m span · 0.45 kg payload · 45 min near launch",
    note: COMPLETE,
    choices: handLaunched,
  },
  ...AIRFRAMES.map(({ id, name, span, tables, photo }) => ({
    id,
    name: `University of Southampton ${name}`,
    figures: `${span.toFixed(2)} m span`,
    facts: [{ label: "Span (m)", value: span.toFixed(2) }],
    note: "The published dimensions start as estimates to confirm. The aircraft is drawn with one body and one fin.",
    source: {
      name: `Keane et al., Small Unmanned Fixed-wing Aircraft Design, Tables ${tables}`,
    },
    photo: photo && `/drones/aircraft/${id}.webp`,
    choices: {
      [LAUNCH.id]: "wheels",
      [LAYOUT.id]: "conventional",
      [BODY_SHAPE.id]: "sections",
      referenceAirframe: id,
    },
  })),
  ...COMMERCIAL_AIRCRAFT.map(fromCommercial),
];

export const designsFor = (launch: string): ExistingDesign[] =>
  DESIGNS.filter(({ choices }) => choices[LAUNCH.id] === launch);
