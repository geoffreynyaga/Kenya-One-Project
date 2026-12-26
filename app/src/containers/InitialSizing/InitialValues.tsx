/*
 * MIT License
 *
 * Copyright (c) 2020 KENYA ONE PROJECT
 */

import type { MtowField, MtowFieldErrors } from "../../api/mtowSizing";
import { EntryRow, type RowSpec } from "../../components/sheet/EntryRow";
import { Hint } from "../../components/sheet/Hint";
import {
  AIRCRAFT_TYPE_CATALOG,
  getAircraftCategoryMeta,
} from "../../data/aircraftTypes";
import type { MtowValues } from "./useMtowSheet";

const BASE_FIELDS: { id: string; field: MtowField; spec: RowSpec }[] = [
  {
    id: "pax",
    field: "pax",
    spec: {
      label: "Passengers",
      body: "Passengers carried. Use a whole number; 0 is allowed.",
    },
  },
  {
    id: "crew",
    field: "crew",
    spec: {
      label: "Crew",
      body: "Flight crew count. At least one crew member is required.",
    },
  },
  {
    id: "payloadLb",
    field: "payloadLb",
    spec: {
      label: "Cargo or payload",
      unit: "lb",
      body: "Non-passenger payload mass such as cargo, ordnance, hopper load, or mission equipment.",
      cite: "Raymer, 6th ed., Ch. 3, Eq. (3.4), p. 31",
    },
  },
  {
    id: "range",
    field: "range",
    spec: {
      label: "Range",
      unit: "km",
      body: "Design mission range in kilometres. Must be greater than 0.",
    },
  },
  {
    id: "altitude",
    field: "altitude",
    spec: {
      label: "Altitude",
      unit: "ft",
      body: "Design cruise altitude in feet. Carried forward to wing area and performance sheets when this mission is applied.",
    },
  },
  {
    id: "aspectRatio",
    field: "aspectRatio",
    spec: {
      label: "Aspect ratio",
      body: "Wing aspect ratio. Carried forward to wing area and planform sheets when this mission is applied.",
    },
  },
];

const PROP_FIELD: { id: string; field: MtowField; spec: RowSpec } = {
  id: "propellerEfficiency",
  field: "propellerEfficiency",
  spec: {
    label: "Propeller efficiency",
    body: "Propeller efficiency, ηp. Typical preliminary range: 0.50–0.90; must not exceed 1.00.",
  },
};

const JET_FIELDS: { id: string; field: MtowField; spec: RowSpec }[] = [
  {
    id: "cruiseSpeedKnots",
    field: "cruiseSpeedKnots",
    spec: {
      label: "Cruise speed",
      unit: "kt",
      body: "Cruise true airspeed used in the jet Breguet range equation.",
      cite: "Raymer, 6th ed., Ch. 3, Eq. (3.6), p. 34",
    },
  },
  {
    id: "sfc",
    field: "sfc",
    spec: {
      label: "Thrust SFC",
      unit: "1/hr",
      body: "Cruise specific fuel consumption in lb/hr/lbf. Typical: 0.5 high-bypass turbofan, 0.8 low-bypass turbofan, 0.9 turbojet.",
      cite: "Raymer, 6th ed., Table 3.3, p. 36",
    },
  },
];

const GROUPS = [...new Set(AIRCRAFT_TYPE_CATALOG.map(({ group }) => group))];

/** The mission the weight is worked out for. */
export default function InitialValues({
  values,
  setField,
  errors,
}: {
  values: MtowValues;
  setField: (field: keyof MtowValues, value: string) => void;
  errors: MtowFieldErrors;
}) {
  const meta = getAircraftCategoryMeta(values.aircraft_type);
  const fields =
    meta.propulsion === "jet"
      ? [...BASE_FIELDS, ...JET_FIELDS]
      : meta.propulsion === "unpowered"
        ? BASE_FIELDS
        : [...BASE_FIELDS, PROP_FIELD];

  return (
    <>
      <h2 className="m-0 px-5 pb-1.5 pt-4 text-[16px] font-semibold text-ink">
        Mission
      </h2>
      <div className="flex items-center justify-between gap-3 px-5 py-1.5">
        <span className="flex items-center gap-2 font-medium text-ink">
          <label htmlFor="aircraftType">Aircraft</label>
          <Hint
            inputId="aircraftType"
            spec={{
              label: "Aircraft",
              body: "Selects the empty-weight model fitted to aircraft of this kind.",
            }}
          />
        </span>
        <select
          id="aircraftType"
          value={values.aircraft_type}
          onChange={(event) => setField("aircraft_type", event.target.value)}
          className="min-h-[32px] min-w-0 max-w-[160px] border-b border-dashed border-ink-muted bg-transparent py-1 text-right font-semibold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
        >
          {GROUPS.map((group) => (
            <optgroup key={group} label={group.replace(" · ", ", ")}>
              {AIRCRAFT_TYPE_CATALOG.filter((type) => type.group === group).map(
                ({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                )
              )}
            </optgroup>
          ))}
        </select>
      </div>
      {fields.map(({ id, field, spec }) => (
        <EntryRow
          key={id}
          id={id}
          spec={spec}
          value={values[field]}
          error={errors[field]}
          onChange={(raw) => setField(field, raw)}
        />
      ))}
    </>
  );
}
