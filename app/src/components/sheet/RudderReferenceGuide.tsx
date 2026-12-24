import { useQuery } from "@tanstack/react-query";

import { getCalculationClient } from "../../api/client";
import { controlReferenceKeys } from "../../api/controlReferences";
import { DataTable } from "./DataTable";

const COLUMNS = [
  { id: "aircraft", header: "Aircraft" },
  { id: "mass", header: "Takeoff mass, kg" },
  { id: "area", header: "Area, of fin" },
  { id: "chord", header: "Chord, of fin" },
  { id: "deflection", header: "Deflection" },
  { id: "crosswind", header: "Crosswind, kt" },
];

/** Rudders of real aircraft, to compare the entries with. Nothing is filled in from it. */
export function RudderReferenceGuide() {
  const catalog = useQuery({
    queryKey: controlReferenceKeys.rudder,
    queryFn: () => getCalculationClient().rudderReferences(),
    staleTime: 24 * 60 * 60 * 1000,
  });

  if (catalog.isPending) {
    return (
      <p className="m-0 text-ink-muted" role="status">
        Loading aircraft to compare with.
      </p>
    );
  }
  if (catalog.isError) {
    return (
      <p className="m-0 text-ink-muted">
        The aircraft to compare with could not be loaded.
      </p>
    );
  }

  const { source, rows, omitted_rows: omitted } = catalog.data;

  return (
    <div className="flex flex-col gap-4">
      <h3 className="m-0 text-copy font-semibold text-ink">
        Rudders of other aircraft
      </h3>
      <div className="[&_td]:!px-2 [&_th]:!px-2">
        <DataTable
          columns={COLUMNS}
          rows={rows.map((row) => ({
            id: row.value,
            cells: {
              aircraft: (
                <>
                  {row.aircraft}
                  <span className="block text-small text-ink-muted">
                    {row.aircraft_type}
                  </span>
                </>
              ),
              mass: new Intl.NumberFormat("en-US").format(row.mtow_kg),
              area: row.rudder_area_ratio.toFixed(2),
              chord: row.rudder_chord_ratio.toFixed(2),
              deflection: row.max_deflection_label ?? "—",
              crosswind: row.crosswind_knot ?? "—",
            },
          }))}
        />
      </div>
      <p className="m-0 text-small text-ink-muted">
        {source.title}, {source.edition}, {source.table}, p. {source.table_page}
        . A dash means the source gives no value.
        {omitted.length
          ? ` Left out because a printed value looks wrong: ${omitted.map((row) => row.aircraft).join(", ")}.`
          : ""}
      </p>
    </div>
  );
}
