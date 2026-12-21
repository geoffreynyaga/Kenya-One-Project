import {
  COMMERCIAL_AIRCRAFT,
  type CommercialAircraft,
} from "./commercialAircraft";
import handLaunched from "./designs/hand-launched-survey.json";
import tailSitter from "./designs/tail-sitter-inspection.json";
import vtol from "./designs/vtol-survey.json";
import { LAUNCH } from "./launchFields";
import { LAYOUT, LIFT } from "./layoutFields";
import { AIRFRAMES } from "./referenceAirframes";

/** A design a new study can begin from. */
export interface ExistingDesign {
  /** Also names its published file, so never change one. */
  id: string;
  name: string;
  /** The figures a person compares designs by, in one line. */
  figures: string;
  /** What is and is not taken from the original. */
  note: string;
  source?: { name: string; url?: string };
  choices: Record<string, string>;
}

const list = (items: string[]) =>
  items.length > 1
    ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`
    : items[0];

function fromCommercial(aircraft: CommercialAircraft): ExistingDesign {
  const { spanM, lengthM, wingAreaM2, takeoffKg, payloadKg } = aircraft;
  const { cruiseMps, material } = aircraft;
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
      material,
    ]
      .filter(Boolean)
      .join(" · "),
    note: [
      `The ${list(published)} ${published.length > 1 ? "are published. They start as estimates" : "is published. It starts as an estimate"} to confirm, like the rest.`,
      aircraft.drawn,
      aircraft.engine &&
        "The real one cruises on an engine. Only battery flight is worked out here, so expect a shorter flight.",
    ]
      .filter(Boolean)
      .join(" "),
    source: { name: `${aircraft.name} figures`, url: aircraft.url },
    choices: {
      [LAUNCH.id]: aircraft.launch,
      [LAYOUT.id]: aircraft.layout,
      ...(aircraft.lift && { [LIFT.id]: aircraft.lift }),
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
  ...AIRFRAMES.map(({ id, name, span, tables }) => ({
    id,
    name: `University of Southampton ${name}`,
    figures: `${span.toFixed(2)} m span`,
    note: "The published dimensions start as estimates to confirm. The aircraft is drawn with one body and one fin.",
    source: {
      name: `Keane et al., Small Unmanned Fixed-wing Aircraft Design, Tables ${tables}`,
    },
    choices: {
      [LAUNCH.id]: "wheels",
      [LAYOUT.id]: "conventional",
      referenceAirframe: id,
    },
  })),
  ...COMMERCIAL_AIRCRAFT.map(fromCommercial),
];

export const designsFor = (launch: string): ExistingDesign[] =>
  DESIGNS.filter(({ choices }) => choices[LAUNCH.id] === launch);
