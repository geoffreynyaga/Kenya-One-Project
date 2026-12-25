import type { Kind } from "../model/equipment";

/** One legend row. A colour never stands for two kinds of part. */
export interface LegendEntry {
  label: string;
  color: string;
}

const POINT = { label: "Mass point", color: "#8fa3ad" };
const PAYLOAD = { label: "Payload", color: "#3f9c7c" };

export const LEGEND: Record<Kind, LegendEntry> = {
  motor: { label: "Motor", color: "#c8503c" },
  lift: { label: "Lift motor", color: "#2a9db0" },
  esc: { label: "ESC", color: "#8a6cc2" },
  battery: { label: "Battery", color: "#dc8a1f" },
  fuel: { label: "Fuel tank", color: "#7a4a2b" },
  powerboard: { label: "Power board", color: "#c9b22e" },
  cargo: PAYLOAD,
  camera: PAYLOAD,
  computer: { label: "Flight controller", color: "#3f73c4" },
  companion: { label: "Companion computer", color: "#7fa63a" },
  receiver: { label: "Receiver", color: "#c567a0" },
  servo: { label: "Servo", color: "#5d666e" },
  systems: POINT,
  structure: POINT,
};
export const PROPELLER: LegendEntry = { label: "Propeller", color: "#2b3035" };
