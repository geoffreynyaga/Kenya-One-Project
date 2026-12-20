import type { Kind } from "../model/equipment";

/** One legend row. A colour never stands for two kinds of part. */
export interface LegendEntry {
  label: string;
  color: string;
}

const POINT = { label: "Mass point", color: "#8ecce3" };
const PAYLOAD = { label: "Payload", color: "#58efbd" };

export const LEGEND: Record<Kind, LegendEntry> = {
  motor: { label: "Motor", color: "#ff6250" },
  esc: { label: "ESC", color: "#b98cff" },
  battery: { label: "Battery", color: "#ffa632" },
  powerboard: { label: "Power board", color: "#ffe957" },
  cargo: PAYLOAD,
  camera: PAYLOAD,
  computer: { label: "Flight controller", color: "#3d8bff" },
  companion: { label: "Companion computer", color: "#9ee23f" },
  receiver: { label: "Receiver", color: "#ff8ed2" },
  servo: { label: "Servo", color: "#b9c4cf" },
  systems: POINT,
  structure: POINT,
};
export const PROPELLER: LegendEntry = { label: "Propeller", color: "#ffffff" };
