import { useAtom, useAtomValue } from "jotai";

import type { MtowFieldErrors, MtowSizingRequest } from "../../api/mtowSizing";
import { aircraftTypeAtom, ldMaxAtom } from "../../domain/atoms";
import { usePersistentValue } from "../../hooks/usePersistentState";

export type MtowValues = {
  aircraft_type: string;
  altitude: string;
  pax: string;
  propellerEfficiency: string;
  range: string;
  aspectRatio: string;
  crew: string;
};

function validate(values: MtowValues): MtowFieldErrors {
  const errors: MtowFieldErrors = {};
  const passengerCount = Number(values.pax);
  const crewCount = Number(values.crew);
  const designRange = Number(values.range);
  const efficiency = Number(values.propellerEfficiency);
  const cruiseAltitude = Number(values.altitude);
  const ratio = Number(values.aspectRatio);

  if (
    values.pax.trim() === "" ||
    !Number.isInteger(passengerCount) ||
    passengerCount < 0
  ) {
    errors.pax = "Enter a whole passenger count of 0 or more.";
  }
  if (
    values.crew.trim() === "" ||
    !Number.isInteger(crewCount) ||
    crewCount < 1
  ) {
    errors.crew = "Enter at least one crew member.";
  }
  if (
    values.range.trim() === "" ||
    !Number.isFinite(designRange) ||
    designRange <= 0
  ) {
    errors.range = "Enter a design range greater than 0 km.";
  }
  if (
    values.propellerEfficiency.trim() === "" ||
    !Number.isFinite(efficiency) ||
    efficiency <= 0 ||
    efficiency > 1
  ) {
    errors.propellerEfficiency =
      "Enter a propeller efficiency greater than 0 and no more than 1.";
  }
  if (
    values.altitude.trim() === "" ||
    !Number.isFinite(cruiseAltitude) ||
    cruiseAltitude < 0
  ) {
    errors.altitude = "Enter an altitude of 0 ft or higher.";
  }
  if (
    values.aspectRatio.trim() === "" ||
    !Number.isFinite(ratio) ||
    ratio <= 0
  ) {
    errors.aspectRatio = "Enter an aspect ratio greater than 0.";
  }

  return errors;
}

/** Where the search for a weight starts. The solver widens it when it must. */
const SWEEP_LB = [3000, 6000];

function toRequest(values: MtowValues, ldMax: number): MtowSizingRequest {
  return {
    yAxisLimits: SWEEP_LB,
    xAxisLimits: SWEEP_LB,
    aircraft_type: values.aircraft_type,
    altitude: Number(values.altitude),
    pax: Number(values.pax),
    propellerEfficiency: Number(values.propellerEfficiency),
    range: Number(values.range),
    aspectRatio: Number(values.aspectRatio),
    crew: Number(values.crew),
    ldMax,
  };
}

/**
 * The mission entries, what is wrong with them, and the question they ask, or
 * null while it cannot be answered. Entries persist, so a refresh keeps them.
 */
export function useMtowSheet() {
  // The empty-weight model this sheet sizes against is also the classification
  // the statistical tables downstream are keyed on, so it is a shared quantity
  // rather than one of this sheet's private inputs.
  const [aircraft_type, setAircraftType] = useAtom(aircraftTypeAtom);
  const [altitude, setAltitude] = usePersistentValue<string>(
    "kenya-one:mtow:altitude",
    "10000"
  );
  const [pax, setPax] = usePersistentValue<string>("kenya-one:mtow:pax", "4");
  const [propellerEfficiency, setPropellerEfficiency] =
    usePersistentValue<string>("kenya-one:mtow:propellerEfficiency", "0.78");
  const [range, setRange] = usePersistentValue<string>(
    "kenya-one:mtow:range",
    "1200"
  );
  const [aspectRatio, setAspectRatio] = usePersistentValue<string>(
    "kenya-one:mtow:aspectRatio",
    "7.8"
  );
  const [crew, setCrew] = usePersistentValue<string>("kenya-one:mtow:crew", "2");

  const setters: Record<keyof MtowValues, (value: string) => void> = {
    aircraft_type: setAircraftType,
    altitude: setAltitude,
    pax: setPax,
    propellerEfficiency: setPropellerEfficiency,
    range: setRange,
    aspectRatio: setAspectRatio,
    crew: setCrew,
  };

  const values: MtowValues = {
    aircraft_type,
    altitude,
    pax,
    propellerEfficiency,
    range,
    aspectRatio,
    crew,
  };

  // Worked out from the drag polar, so the weight and wing area agree on it.
  const ldMax = useAtomValue(ldMaxAtom);

  const errors = validate(values);
  const request = Object.keys(errors).length ? null : toRequest(values, ldMax);

  const setField = (field: keyof MtowValues, value: string) =>
    setters[field](value);

  return { values, setField, errors, request };
}
