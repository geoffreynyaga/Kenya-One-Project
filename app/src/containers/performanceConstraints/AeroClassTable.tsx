import { useQuery } from "@tanstack/react-query";

import { aeroClassKeys } from "../../api/aeroClasses";
import { getCalculationClient } from "../../api/client";
import { DataTable } from "../../components/sheet/DataTable";

const range = (low: number, high: number) =>
  `${low.toFixed(3)} to ${high.toFixed(3)}`;

const COLUMNS = [
  { id: "label", header: "Class" },
  { id: "cdMin", header: "Minimum drag" },
  { id: "cdTakeoff", header: "Takeoff drag" },
  { id: "clTakeoff", header: "Takeoff lift" },
];

export function AeroClassTable() {
  const classes = useQuery({
    queryKey: aeroClassKeys.catalog,
    queryFn: () => getCalculationClient().aeroClasses(),
    staleTime: 24 * 60 * 60 * 1000,
  });

  if (classes.isPending)
    return (
      <p className="m-0 px-5 pb-4" role="status">
        Loading typical values…
      </p>
    );

  if (classes.isError || !classes.data)
    return (
      <p className="m-0 px-5 pb-4">
        Typical values could not be loaded. You can still type the takeoff
        coefficients.
      </p>
    );

  return (
    <>
      <DataTable
        columns={COLUMNS}
        rows={classes.data.map((row) => ({
          id: row.value,
          cells: {
            label: row.label,
            cdMin: range(row.cd_min_low, row.cd_min_high),
            cdTakeoff: range(row.cd_takeoff_low, row.cd_takeoff_high),
            clTakeoff: `about ${row.cl_takeoff}`,
          },
        }))}
      />
      <p className="m-0 border-t border-studio-fill px-5 py-3 text-small text-ink-muted">
        Coefficients, from Gudmundsson Table 3-1. Takeoff values are at the
        ground attitude with flaps set. The biplane row has no flaps.
      </p>
    </>
  );
}
