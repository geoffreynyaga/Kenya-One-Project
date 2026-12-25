import type { Kind } from "./equipment";
import { HARDWARE } from "./hardware";
import type { Point } from "./mesh";

/** A published product that stands in for a part until its own is known. */
export interface ReferencePart {
  name: string;
  /** Installed length, width and height. Excludes plugs and leads. */
  sizeMm: Point;
  source: string;
}

export const AVIONICS_PARTS = {
  computer: {
    name: "Holybro Pixhawk 6C",
    sizeMm: [84.8, 44, 12.4],
    source: "https://docs.px4.io/main/en/flight_controller/pixhawk6c",
  },
  companion: {
    name: "Khadas VIM3",
    sizeMm: [82, 58, 11.5],
    kg: 0.0285,
    source:
      "https://dl.khadas.com/products/vim3/specs/khadas_vim3_specs.pdf",
  },
  powerboard: {
    name: "Holybro PM07",
    sizeMm: [68, 50, 8],
    kg: 0.036,
    source:
      "https://docs.px4.io/main/en/power_module/holybro_pm07_pixhawk4_power_module",
  },
  receiver: {
    name: "FrSky X8R",
    sizeMm: [46.25, 26.6, 14.2],
    source:
      "https://www.lindinger.at/en/RC-Electronics/RC-Systems/Receivers/FrSky-Receiver-X8R-LBT-PCB-Antenna/9791911",
  },
  // 29 × 13 × 30 mm upright. Laid on its side to suit a wing section.
  servo: {
    name: "Hitec HS-85MG, on its side",
    sizeMm: [29, 30, 13],
    source: "https://hitecrcd.com/hs-85mg-premium-metal-gear-micro-servo/",
  },
} satisfies Partial<Record<Kind, ReferencePart & { kg?: number }>>;

export interface SizeEstimate extends ReferencePart {
  propDiameterMm: number | null;
  /** False when only choosing a real product can settle the size. */
  confirmable: boolean;
  /** How to settle this one, where the usual advice does not fit. */
  note?: string;
}

/**
 * A drawing size for a part with no confirmed one. Power parts take the
 * catalogue product nearest in mass, scaled evenly to the estimated mass.
 */
export function estimateSize(
  kind: Kind,
  kg: number | null
): SizeEstimate | null {
  if (kind in AVIONICS_PARTS)
    return {
      ...AVIONICS_PARTS[kind as keyof typeof AVIONICS_PARTS],
      propDiameterMm: null,
      confirmable: true,
    };
  if (kind !== "motor" && kind !== "esc" && kind !== "battery") return null;
  const gap = (mass: number) => (kg ? Math.abs(Math.log(kg / mass)) : 0);
  const kit = HARDWARE.reduce((best, next) =>
    gap(next[kind].kg) < gap(best[kind].kg) ? next : best
  );
  const product = kit[kind];
  const scale = kg ? Math.cbrt(kg / product.kg) : 1;
  return {
    name: product.name,
    sizeMm: product.sizeMm.map((side) => side * scale) as Point,
    source: product.source,
    propDiameterMm: kind === "motor" ? kit.propDiameterMm * scale : null,
    confirmable: false,
  };
}
