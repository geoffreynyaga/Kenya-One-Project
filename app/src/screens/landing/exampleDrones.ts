import type { DroneShape } from "./DroneOutline";

export type Row = readonly [label: string, value: string, mark?: string];

export interface Example {
  totals: readonly Row[];
  tabs: readonly { label: string; rows: readonly Row[] }[];
}

export interface DroneExample extends Example {
  id: DroneShape;
  name: string;
  note: string;
  image: string;
  alt: string;
}

/** Marks a value that breaks a limit. Any other mark is a part's colour. */
export const OVER_LIMIT = "over-limit";

const BATTERY = "#dc8a1f";
const PAYLOAD = "#3f9c7c";
const CONTROLLER = "#3f73c4";
const RECEIVER = "#c567a0";
const MOTOR = "#c8503c";
const ESC = "#8a6cc2";
const LIFT_MOTOR = "#2a9db0";
const SERVO = "#5d666e";
const MASS_POINT = "#8fa3ad";

/** Results recorded from three finished studies. */
export const DRONE_EXAMPLES: readonly DroneExample[] = [
  {
    id: "blended-wing",
    name: "Blended wing",
    note: "2.6 m span",
    image: "/studies/blended-wing.webp",
    alt: "Blended wing with exposed ribs, spar and equipment bay, 2.6 metre span",
    totals: [
      ["Mass at launch", "2.13 kg"],
      ["Balance at launch", "320.2 mm aft"],
      ["Balance at landing", "320.2 mm aft"],
    ],
    tabs: [
      {
        label: "Parts",
        rows: [
          ["Main battery", "361 g", BATTERY],
          ["Payload", "450 g", PAYLOAD],
          ["Flight controller + GPS", "414.9 g", CONTROLLER],
          ["Radio receiver", "35.1 g", RECEIVER],
          ["Motor + propeller", "161 g", MOTOR],
          ["ESC", "68 g", ESC],
          ["Left servo", "13.5 g", SERVO],
          ["Right servo", "13.5 g", SERVO],
          ["Wiring + other systems", "79.5 g", MASS_POINT],
          ["Airframe", "532.1 g", MASS_POINT],
        ],
      },
      {
        label: "Wing spar",
        rows: [
          ["Strength used at 4 g", "25.1%"],
          ["Peak stress", "143.3 MPa"],
          ["Bending at the centreline", "23.8 N·m"],
          ["Wing tip bends up", "109 mm"],
          ["Least depth inside the wing", "29.3 mm"],
          ["Mass of the spar", "205.9 g"],
          ["Outside diameter", "16 mm"],
          ["Wall thickness", "1 mm"],
        ],
      },
    ],
  },
  {
    id: "vtol",
    name: "Cargo VTOL",
    note: "5 m span",
    image: "/studies/cargo-vtol.webp",
    alt: "Cargo VTOL cutaway with four lift rotors, battery and cargo box, 5 metre span",
    totals: [
      ["Mass at launch", "47.42 kg"],
      ["Balance at launch", "191.8 mm aft"],
      ["Balance at landing", "191.8 mm aft"],
    ],
    tabs: [
      {
        label: "Parts",
        rows: [
          ["Main battery", "5.8 kg", BATTERY],
          ["Payload", "20 kg", PAYLOAD],
          ["Flight controller + GPS", "1.2 kg", CONTROLLER],
          ["Radio receiver", "101.3 g", RECEIVER],
          ["Motor + propeller", "522.9 g", MOTOR],
          ["ESC", "253.2 g", ESC],
          ["Lift motors, four at 381 g", "1.52 kg", LIFT_MOTOR],
          ["Servos, two at 480.4 g", "960.8 g", SERVO],
          ["Wiring + other systems", "2.83 kg", MASS_POINT],
          ["Airframe", "14.23 kg", MASS_POINT],
        ],
      },
      {
        label: "Hover",
        rows: [
          ["Front left rotor must lift", "13.89 kg"],
          ["Share of its bench thrust", "210%", OVER_LIMIT],
          ["Front left arm", "513 mm"],
          ["Rear left rotor must lift", "9.82 kg"],
          ["Share of its bench thrust", "149%", OVER_LIMIT],
          ["Rear left arm", "498 mm"],
        ],
      },
    ],
  },
  {
    id: "tail-sitter",
    name: "Tail-sitter",
    note: "2 m span",
    image: "/studies/tail-sitter.webp",
    alt: "Tail-sitter flying wing with two propellers and equipment between the motors, 2 metre span",
    totals: [
      ["Mass at launch", "2.65 kg"],
      ["Balance at launch", "211 mm aft"],
      ["Balance at landing", "211 mm aft"],
    ],
    tabs: [
      {
        label: "Parts",
        rows: [
          ["Main battery", "436.5 g", BATTERY],
          ["Payload", "500 g", PAYLOAD],
          ["Flight controller + GPS", "414.9 g", CONTROLLER],
          ["Radio receiver", "35.1 g", RECEIVER],
          ["Motors + propellers, two at 164.9 g", "329.8 g", MOTOR],
          ["ESCs, two at 68 g", "136 g", ESC],
          ["Servos, two at 16.8 g", "33.6 g", SERVO],
          ["Wiring + other systems", "98.8 g", MASS_POINT],
          ["Airframe", "661.6 g", MASS_POINT],
        ],
      },
      {
        label: "Wing spar",
        rows: [
          ["Strength used at 4 g", "25.3%"],
          ["Peak stress", "144.5 MPa"],
          ["Bending at the centreline", "24 N·m"],
          ["Wing tip bends up", "66 mm"],
          ["Least depth inside the wing", "36.1 mm"],
          ["Mass of the spar", "158.1 g"],
          ["Outside diameter", "16 mm"],
        ],
      },
    ],
  },
];
