import type { SrefEngineSpec } from "../api/srefDesign";

function piston(
  number: number,
  family: string,
  name: string,
  hp: number,
  rpm: number,
  compression_ratio: string,
  tbo_hours: number,
  weight_lb: number,
  fuel_grade: string | null = null
): SrefEngineSpec {
  return {
    number,
    family,
    name,
    hp,
    rpm,
    compression_ratio,
    tbo_hours,
    weight_lb,
    fuel_grade,
    engine_type: "piston",
    thrust_lbf: null,
  };
}

function turboprop(
  number: number,
  family: string,
  name: string,
  hp: number,
  rpm: number,
  tbo_hours: number,
  weight_lb: number
): SrefEngineSpec {
  return {
    number,
    family,
    name,
    hp,
    rpm,
    compression_ratio: "n/a",
    tbo_hours,
    weight_lb,
    fuel_grade: "Jet A",
    engine_type: "turboprop",
    thrust_lbf: null,
  };
}

function turbofan(
  number: number,
  family: string,
  name: string,
  tbo_hours: number,
  weight_lb: number,
  thrust_lbf: number
): SrefEngineSpec {
  return {
    number,
    family,
    name,
    hp: 0,
    rpm: 0,
    compression_ratio: "n/a",
    tbo_hours,
    weight_lb,
    fuel_grade: "Jet A",
    engine_type: "turbofan",
    thrust_lbf,
  };
}

/**
 * Engine reference table spanning pistons, turboprops, and turbofans.
 *
 * Turboprop power is shaft horsepower; turbofans carry static thrust in
 * `thrust_lbf` with `hp` left at zero.
 */
export const ENGINE_CATALOG: readonly SrefEngineSpec[] = [
  // --- piston baseline rows (Lycoming + Continental) ---
  piston(1, "Lycoming", "0-540-A", 250, 2575, "8.50:1", 2000, 406),
  piston(2, "Lycoming", "O-540-E", 260, 2700, "8.50:1", 2000, 399),
  piston(3, "Lycoming", "IO-540-C", 250, 2575, "8.50:1", 2000, 404),
  piston(4, "Lycoming", "IO-540-D", 260, 2700, "8.50:1", 2000, 412),
  piston(5, "Lycoming", "TIO-540-C", 250, 2575, "7.20:1", 2000, 483),
  piston(6, "Lycoming", "IO-540-AA", 270, 2700, "7.30:1", 1800, 479),
  piston(7, "Continental", "IO-470-C", 250, 2600, "8.0:1", 2000, 402, "91/96"),
  piston(8, "Continental", "IO-470-D&E", 260, 2625, "8.60:1", 1500, 426, "100/130"),
  piston(9, "Continental", "IO-470-L&M", 260, 2625, "8.60:1", 1500, 411, "100/100LL"),
  piston(10, "Continental", "IO-520-B,BA,BB", 285, 2700, "8.50:1", 1700, 406, "100/100LL"),
  piston(11, "Continental", "TSIO-520-B,BB", 285, 2700, "7.50:1", 1400, 407, "100/100LL"),

  // --- light piston extensions ---
  piston(12, "Continental", "O-200-A", 100, 2750, "7.0:1", 1800, 170),
  piston(13, "Lycoming", "O-320-D2J", 160, 2700, "7.0:1", 2000, 288),
  piston(14, "Lycoming", "IO-360-A4M", 180, 2700, "8.5:1", 2000, 277),
  piston(15, "Rotax", "912 ULS", 100, 5800, "10.8:1", 2000, 132, "MOGAS"),
  piston(16, "Rotax", "914 UL", 115, 5800, "9.0:1", 2000, 141, "MOGAS"),
  piston(17, "Rotax", "915 iS", 135, 5800, "10.5:1", 2000, 137, "MOGAS"),
  piston(18, "Lycoming", "IO-540-K1F5", 300, 2700, "8.7:1", 2000, 300),
  piston(19, "Continental", "IO-550-N", 310, 2700, "8.6:1", 2000, 419),

  // --- turboprops ---
  turboprop(20, "Pratt & Whitney Canada", "PT6A-34", 750, 2200, 7000, 348),
  turboprop(21, "Pratt & Whitney Canada", "PT6A-42", 850, 2200, 7000, 392),
  turboprop(22, "GE Aerospace", "H80", 800, 2200, 7000, 445),
  turboprop(23, "Honeywell", "TPE331-10U", 940, 2000, 7000, 400),
  turboprop(24, "Pratt & Whitney Canada", "PT6A-67AG", 1200, 2200, 7000, 490),

  // --- turbofans (static thrust) ---
  turbofan(25, "Garrett", "TFE731-2-2B", 3600, 446, 3500),
  turbofan(26, "Williams", "FJ44-4A", 5000, 885, 3600),
  turbofan(27, "Pratt & Whitney Canada", "PW535E", 5000, 825, 3400),
  turbofan(28, "CFE Company", "CFE738-1-1B", 6000, 1325, 5910),
  turbofan(29, "CFM International", "CFM56-7B24", 25000, 5257, 24000),
];
