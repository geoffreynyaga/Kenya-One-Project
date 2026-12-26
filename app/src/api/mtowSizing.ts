/** The inputs the sizing solver validates and can report back on by name. */
export type MtowField =
  | "pax"
  | "crew"
  | "payloadLb"
  | "range"
  | "propellerEfficiency"
  | "cruiseSpeedKnots"
  | "sfc"
  | "altitude"
  | "aspectRatio";

export type MtowFieldErrors = Partial<Record<MtowField, string>>;

export interface MtowSizingRequest {
  yAxisLimits: number[];
  xAxisLimits: number[];
  aircraft_type: string;
  altitude: number;
  pax: number;
  /** Additional non-passenger payload mass (cargo, ordnance, hopper, equipment), lb. */
  payloadLb?: number;
  propellerEfficiency: number;
  /** Cruise true airspeed, kt (used by the jet Breguet range equation). */
  cruiseSpeedKnots?: number;
  /** Cruise SFC: 1/hr (lb/hr/lbf) for jets, lb/hr/bhp for props. */
  sfc?: number;
  range: number;
  aspectRatio: number;
  crew: number;
  ldMax: number;
}

/**
 * The solver says which input it rejected, so the sheet can mark that cell
 * rather than only showing a message.
 */
export class MtowSizingError extends Error {
  readonly fieldErrors: MtowFieldErrors;

  constructor(message: string, fieldErrors: MtowFieldErrors) {
    super(message);
    this.name = "MtowSizingError";
    this.fieldErrors = fieldErrors;
  }
}
