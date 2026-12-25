import { z } from "zod";

import { FUEL_KG_PER_LITRE, isPetrol } from "./engine";
import { evaluate } from "./evaluate";
import { readNumber, type NumberField } from "./fields";
import { hasLiftRotors } from "./liftSystem";
import { rangeSummary } from "./rangeFields";
import type { Draft } from "./study";

const nonNeg = z.number().nonnegative("Enter 0 or more.");
const positive = z.number().positive("Enter a value above zero.");

const field = (
  id: string,
  label: string,
  unit: string,
  schema: z.ZodType<number, number>,
  hint: string
): NumberField => ({
  id,
  kind: "number",
  step: "cost",
  label,
  unit,
  optional: true,
  schema,
  hint,
});

export const COST_AIRFRAME = field(
  "costAirframeUsd",
  "Airframe and materials",
  "USD",
  nonNeg,
  "Composites, foam, printed parts, spars, fasteners, and fabrication labour for one airframe."
);
export const COST_PROPULSION = field(
  "costPropulsionUsd",
  "Forward propulsion",
  "USD",
  nonNeg,
  "Cruise motors, speed controllers and propellers, or the petrol engine, propeller and tank."
);
export const COST_LIFT = field(
  "costLiftUsd",
  "VTOL lift system",
  "USD",
  nonNeg,
  "Lift motors, controllers, propellers, and booms."
);
export const COST_AVIONICS = field(
  "costAvionicsUsd",
  "Avionics and links",
  "USD",
  nonNeg,
  "Autopilot, GPS, telemetry radio, RC receiver, servos, and wiring."
);
export const COST_PAYLOAD = field(
  "costPayloadUsd",
  "Payload / sensor",
  "USD",
  nonNeg,
  "Camera, lidar, gimbal, or delivery mechanism."
);
export const COST_BATTERY = field(
  "costBatteryUsd",
  "Battery pack",
  "USD",
  nonNeg,
  "Replacement price of one flight battery pack."
);
export const COST_BATTERY_CYCLES = field(
  "costBatteryCycles",
  "Battery cycle life",
  "cycles",
  positive,
  "Useful charge cycles before pack capacity falls below mission reserve (typically 200–400 for LiPo)."
);
export const COST_FUEL = field(
  "costFuelUsdL",
  "Petrol price",
  "USD/L",
  nonNeg,
  "Price of a litre of petrol, with the oil mixed into it."
);
export const COST_MAINTENANCE_HR = field(
  "costMaintenanceUsdHr",
  "Maintenance and spares",
  "USD/h",
  nonNeg,
  "Routine inspection, propeller replacement, and airframe upkeep per flight hour."
);
export const COST_ANNUAL_HOURS = field(
  "costAnnualHours",
  "Flight hours per year",
  "h/yr",
  positive,
  "Planned annual utilization used to amortize the airframe over its service life."
);
export const COST_LIFE_YEARS = field(
  "costLifeYears",
  "Airframe life",
  "yr",
  positive,
  "Expected operational service life in years."
);

export function costFieldsFor(draft: Draft): NumberField[] {
  return [
    COST_AIRFRAME,
    COST_PROPULSION,
    ...(hasLiftRotors(draft) ? [COST_LIFT] : []),
    COST_AVIONICS,
    COST_PAYLOAD,
    COST_BATTERY,
    COST_BATTERY_CYCLES,
    ...(isPetrol(draft) ? [COST_FUEL] : []),
    COST_MAINTENANCE_HR,
    COST_ANNUAL_HOURS,
    COST_LIFE_YEARS,
  ];
}

export interface CostItem {
  label: string;
  usd: number | null;
}

export interface DroneCostSummary {
  items: CostItem[];
  flyawayUsd: number;
  pricedCount: number;
  totalLineCount: number;
  flightMinutes: number | null;
  missionKm: number | null;
  batteryPerFlightUsd: number | null;
  batteryPerHourUsd: number | null;
  /** Null without a petrol engine or without a price. */
  fuelPerHourUsd: number | null;
  amortizationPerHourUsd: number | null;
  operatingPerHourUsd: number | null;
  operatingPerKmUsd: number | null;
}

const opt = (draft: Draft, item: NumberField): number | null => {
  const r = readNumber(draft, item);
  return r.status === "ok" ? r.value : null;
};

/**
 * Transparent COTS Bill of Materials and direct operating cost model for UAVs.
 * Never fabricates unentered prices; unpriced items stay null.
 */
export function droneCostSummary(draft: Draft): DroneCostSummary {
  const vtol = hasLiftRotors(draft);
  const items: CostItem[] = [
    { label: "Airframe and materials", usd: opt(draft, COST_AIRFRAME) },
    { label: "Forward propulsion", usd: opt(draft, COST_PROPULSION) },
    ...(vtol ? [{ label: "VTOL lift system", usd: opt(draft, COST_LIFT) }] : []),
    { label: "Avionics and links", usd: opt(draft, COST_AVIONICS) },
    { label: "Payload / sensor", usd: opt(draft, COST_PAYLOAD) },
    { label: "Flight battery pack", usd: opt(draft, COST_BATTERY) },
  ];

  const priced = items.filter((item) => item.usd !== null);
  const flyawayUsd = priced.reduce((sum, item) => sum + (item.usd ?? 0), 0);

  const ev = evaluate(draft);
  const flightMinutes = ev.status === "ok" ? ev.energy.minutes : null;
  const missionKm = rangeSummary(draft).totalKm;

  const batteryUsd = opt(draft, COST_BATTERY);
  const cycles = opt(draft, COST_BATTERY_CYCLES);
  const batteryPerFlightUsd =
    batteryUsd !== null && cycles !== null ? batteryUsd / cycles : null;
  const batteryPerHourUsd =
    batteryPerFlightUsd !== null && flightMinutes && flightMinutes > 0
      ? batteryPerFlightUsd / (flightMinutes / 60)
      : null;

  const fuel = ev.status === "ok" ? ev.energy.fuel : undefined;
  const fuelPrice = opt(draft, COST_FUEL);
  const fuelPerHourUsd =
    fuel && fuelPrice !== null && flightMinutes && flightMinutes > 0
      ? ((fuel.burnedKg / FUEL_KG_PER_LITRE) * fuelPrice) /
        (flightMinutes / 60)
      : null;

  const annualHours = opt(draft, COST_ANNUAL_HOURS);
  const lifeYears = opt(draft, COST_LIFE_YEARS);
  const nonBatteryFlyaway = flyawayUsd - (batteryUsd ?? 0);
  const amortizationPerHourUsd =
    nonBatteryFlyaway > 0 && annualHours !== null && lifeYears !== null
      ? nonBatteryFlyaway / (annualHours * lifeYears)
      : null;

  const maint = opt(draft, COST_MAINTENANCE_HR);
  const hasAnyHourly =
    batteryPerHourUsd !== null ||
    fuelPerHourUsd !== null ||
    amortizationPerHourUsd !== null ||
    maint !== null;
  const operatingPerHourUsd = hasAnyHourly
    ? (batteryPerHourUsd ?? 0) +
      (fuelPerHourUsd ?? 0) +
      (amortizationPerHourUsd ?? 0) +
      (maint ?? 0)
    : null;

  const operatingPerKmUsd =
    operatingPerHourUsd !== null &&
    flightMinutes &&
    flightMinutes > 0 &&
    missionKm &&
    missionKm > 0
      ? (operatingPerHourUsd * (flightMinutes / 60)) / missionKm
      : null;

  return {
    items,
    flyawayUsd,
    pricedCount: priced.length,
    totalLineCount: items.length,
    flightMinutes,
    missionKm,
    batteryPerFlightUsd,
    batteryPerHourUsd,
    fuelPerHourUsd,
    amortizationPerHourUsd,
    operatingPerHourUsd,
    operatingPerKmUsd,
  };
}
