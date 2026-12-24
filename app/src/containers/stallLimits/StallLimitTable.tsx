import { useQuery } from "@tanstack/react-query";

import { getCalculationClient } from "../../api/client";
import { stallLimitKeys, type StallLimit } from "../../api/stallLimits";
import { DataTable } from "../../components/sheet/DataTable";

const COLUMNS = [
  { id: "basis", header: "Certification basis" },
  { id: "limit", header: "Highest stall speed" },
  { id: "section", header: "Section" },
];

function limitText(row: StallLimit) {
  if (row.limit_kcas !== null) return `${row.limit_kcas} kt ${row.speed}`;
  if (row.derived_kcas !== null) return `about ${row.derived_kcas} kt, implied`;
  return "None";
}

/** Which stall speed limit applies. For reference: no default is read from it. */
export function StallLimitTable() {
  const limits = useQuery({
    queryKey: stallLimitKeys.catalog,
    queryFn: () => getCalculationClient().stallLimits(),
    staleTime: 24 * 60 * 60 * 1000,
  });

  if (limits.isPending)
    return (
      <p className="m-0 px-5 pb-4" role="status">
        Loading certification limits…
      </p>
    );

  if (limits.isError || !limits.data)
    return (
      <p className="m-0 px-5 pb-4">
        Certification limits could not be loaded. The chart still shows 45 kt
        and 61 kt.
      </p>
    );

  return (
    <>
      <DataTable
        columns={COLUMNS}
        rows={limits.data.map((row) => ({
          id: row.value,
          cells: {
            basis: (
              <>
                <span className="text-ink">{row.label}</span>
                <span className="mt-0.5 block max-w-[60ch] text-small text-ink-muted">
                  {row.note}
                  {row.derived_basis ? ` ${row.derived_basis}` : ""}
                </span>
              </>
            ),
            limit: limitText(row),
            section: row.citation,
          },
        }))}
      />
      <p className="m-0 border-t border-studio-fill px-5 py-3 text-small text-ink-muted">
        Speeds are calibrated. An implied limit is not written in the rule, so
        read the section before you rely on it.
      </p>
    </>
  );
}
