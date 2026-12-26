/**
 * The one boundary between the sheets and whatever performs a calculation.
 *
 * Sheets call `getCalculationClient()`. By default this runs in-process via
 * `localCalculationClient` (so web and Tauri desktop builds share one bundle
 * with no external backend); tests call `setCalculationClient(...)` to supply
 * a stub.
 *
 * Results stay leaf-local in TanStack Query. Nothing here writes to jotai.
 */

import type { SectionAnalysis, SectionPoint } from "./neuralfoil";
import type { AeroClass } from "./aeroClasses";
import type { TunnelSection } from "./airfoils";
import type { AircraftType } from "./aircraftTypes";
import type { CostAnalysisRequest, CostAnalysisResult } from "./costAnalysis";
import type { RudderReferenceCatalog } from "./controlReferences";
import type { MtowSizingRequest } from "./mtowSizing";
import type { UasSizingRequest, UasSizingResult } from "./uasSizing";
import type {
  SrefEngineSpec,
  SrefSizingRequest,
  SrefSizingResult,
} from "./srefDesign";
import type { StallLimit } from "./stallLimits";
import type { ServerData } from "../containers/InitialSizing/types";

import { localCalculationClient } from "./localCalculationClient";

type LiftingLine = typeof import("../compute/wingAerodynamics").liftingLine;
type BladeElements = typeof import("../compute/propulsion").bladeElements;

export interface CalculationClient {
  /** NeuralFoil predictions for an isolated section, separate from measured data. */
  sectionAnalysis(input: SectionAnalysis): Promise<SectionPoint[]>;
  /** Symmetric wing lift distribution and induced drag. */
  liftingLine(
    ...args: Parameters<LiftingLine>
  ): Promise<ReturnType<LiftingLine>>;
  /** Integrate propeller forces with a local section polar. */
  bladeElements(
    ...args: Parameters<BladeElements>
  ): Promise<ReturnType<BladeElements>>;
  /** Constraint analysis for the wing area and power loading. */
  srefSizing(request: SrefSizingRequest): Promise<SrefSizingResult>;
  /** The engine reference table. Static, so it is cached rather than recomputed. */
  srefEngines(): Promise<SrefEngineSpec[]>;
  /** Acquisition and operating cost build-up. */
  costAnalysis(request: CostAnalysisRequest): Promise<CostAnalysisResult>;
  /** The iterative maximum take-off weight solution. */
  mtowSizing(request: MtowSizingRequest): Promise<ServerData>;
  /** Mass-fraction take-off weight sizing for an unmanned aircraft. */
  uasSizing(request: UasSizingRequest): Promise<UasSizingResult>;
  /** Every section the wind-tunnel catalogue has measurements for. */
  airfoilCatalog(): Promise<TunnelSection[]>;
  /** Aircraft categories supported by the empty-weight model. */
  aircraftTypes(): Promise<AircraftType[]>;
  /** Typical drag and lift by class — advisory ranges for the hints. */
  aeroClasses(): Promise<AeroClass[]>;
  /** The stall speed ceiling each certification basis imposes. */
  stallLimits(): Promise<StallLimit[]>;
  /** Book-backed comparable-aircraft rudder geometry records. */
  rudderReferences(): Promise<RudderReferenceCatalog>;
  /** Measurements for one section. Rejects when there are none. */
  airfoil(designation: string): Promise<TunnelSection>;
}

let override: CalculationClient | null = null;

/**
 * Swap the implementation. Tests call this to supply a stub; passing `null`
 * restores `localCalculationClient`.
 */
export function setCalculationClient(next: CalculationClient | null): void {
  override = next;
}

export function getCalculationClient(): CalculationClient {
  return override ?? localCalculationClient;
}
