/*
 * MIT License
 *
 * Copyright (c) 2020 KENYA ONE PROJECT
 */

import type { MtowField, MtowFieldErrors } from "../../api/mtowSizing";
import { EntryRow, type RowSpec } from "../../components/sheet/EntryRow";
import { Hint } from "../../components/sheet/Hint";
import { AIRCRAFT_TYPE_CATALOG } from "../../data/aircraftTypes";
import type { MtowValues } from "./useMtowSheet";

const FIELDS: { id: string; field: MtowField; spec: RowSpec }[] = [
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
      body: "Cruise altitude in feet. It does not change this weight estimate.",
    },
  },
  {
    id: "aspectRatio",
    field: "aspectRatio",
    spec: {
      label: "Aspect ratio",
      body: "Wing aspect ratio. General aviation studies commonly start around 5–9. It does not change this weight estimate.",
    },
  },
  {
    id: "propellerEfficiency",
    field: "propellerEfficiency",
    spec: {
      label: "Propeller efficiency",
      body: "Propeller efficiency, ηp. Typical preliminary range: 0.50–0.90; must not exceed 1.00.",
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
      {FIELDS.map(({ id, field, spec }) => (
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
