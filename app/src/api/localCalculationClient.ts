/**
 * In-process calculation client: runs all sizing/cost engines and serves all
 * static reference catalogues directly in TypeScript so both the web app and
 * Tauri desktop shell compute locally.
 */

import { sectionAnalysisSchema } from "./neuralfoil";
import { liftingLine } from "../compute/wingAerodynamics";
import { bladeElements } from "../compute/propulsion";
import { calculateCosts } from "../compute/costAnalysis";
import { calculateMtowSizing } from "../compute/mtowSizing";
import { calculateSref } from "../compute/srefSizing";
import { calculateUasSizing } from "../compute/uasSizing";
import { AERO_CLASSES } from "../data/aeroClasses";
import { AIRCRAFT_TYPE_CATALOG } from "../data/aircraftTypes";
import { getAirfoil, listAirfoils } from "../data/airfoils";
import { RUDDER_REFERENCE_CATALOG } from "../data/rudderReferences";
import { ENGINE_CATALOG } from "../data/srefEngines";
import { STALL_LIMITS } from "../data/stallLimits";
import type { CalculationClient } from "./client";

export const localCalculationClient: CalculationClient = {
  sectionAnalysis: async (input) => {
    const validated = sectionAnalysisSchema.parse(input);
    const { evaluateSection } = await import("../compute/neuralfoil");
    return evaluateSection(validated);
  },
  liftingLine: async (request) => liftingLine(request),
  bladeElements: async (...args) => bladeElements(...args),
  srefSizing: async (request) => calculateSref(request),
  srefEngines: async () => [...ENGINE_CATALOG],
  costAnalysis: async (request) => calculateCosts(request),
  mtowSizing: async (request) => calculateMtowSizing(request),
  uasSizing: async (request) => calculateUasSizing(request),
  airfoilCatalog: async () => listAirfoils(),
  aircraftTypes: async () => [...AIRCRAFT_TYPE_CATALOG],
  aeroClasses: async () => [...AERO_CLASSES],
  stallLimits: async () => [...STALL_LIMITS],
  rudderReferences: async () => RUDDER_REFERENCE_CATALOG,
  airfoil: async (designation) => getAirfoil(designation),
};
