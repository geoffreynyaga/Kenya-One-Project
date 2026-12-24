import { useMemo } from "react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";

import {
  costFieldsFor,
  droneCostSummary,
  type CostItem,
} from "../model/cost";
import { useStudy } from "../state/StudyProvider";
import { EntryRow } from "../ui/EntryRow";
import { StepFrame } from "../ui/StepFrame";

const column = createColumnHelper<CostItem>();
const usd = (value: number | null) =>
  value === null
    ? "Not entered"
    : `$${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

export function CostStep() {
  const { draft } = useStudy().study;
  const fields = useMemo(() => costFieldsFor(draft), [draft]);
  const summary = useMemo(() => droneCostSummary(draft), [draft]);

  const columns = useMemo(
    () => [
      column.accessor("label", {
        header: "Line item",
        cell: (info) => (
          <span className="font-medium text-ink">{info.getValue()}</span>
        ),
      }),
      column.accessor("usd", {
        header: "Unit cost (USD)",
        cell: (info) => (
          <span
            className={
              info.getValue() === null ? "text-ink-muted" : "font-semibold text-ink"
            }
          >
            {usd(info.getValue())}
          </span>
        ),
      }),
      column.display({
        id: "share",
        header: "Share",
        cell: ({ row }) => {
          const val = row.original.usd;
          if (val === null || summary.flyawayUsd <= 0) return "—";
          return `${Math.round((val / summary.flyawayUsd) * 100)}%`;
        },
      }),
    ],
    [summary.flyawayUsd]
  );

  const table = useReactTable({
    data: summary.items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <StepFrame
      step="cost"
      title="Cost"
      summary={[
        {
          label: "Flyaway unit cost",
          value:
            summary.pricedCount > 0 ? usd(summary.flyawayUsd) : null,
        },
        {
          label: "Operating cost / hour",
          value:
            summary.operatingPerHourUsd !== null
              ? `${usd(summary.operatingPerHourUsd)}/h`
              : null,
        },
        {
          label: "Operating cost / km",
          value:
            summary.operatingPerKmUsd !== null
              ? `${usd(summary.operatingPerKmUsd)}/km`
              : null,
        },
        {
          label: "Battery / flight",
          value:
            summary.batteryPerFlightUsd !== null
              ? usd(summary.batteryPerFlightUsd)
              : null,
        },
      ]}
      rail={fields.map((field) => (
        <EntryRow key={field.id} field={field} />
      ))}
    >
      <div className="flex flex-col gap-7">
        <div>
          <h2 className="mb-3 mt-0 text-lead font-semibold text-ink">
            Drone bill of materials and direct operating cost
          </h2>
          <p className="mb-4 mt-0 max-w-[68ch] text-copy text-ink-muted">
            Enter component quotes on the right to sum flyaway unit cost,
            battery cycle depreciation, and hourly operating cost from the
            study&apos;s mission duration and range. Unpriced lines stay blank
            rather than using assumed general-aviation estimates.
          </p>
          <table className="w-full max-w-[760px] border-collapse text-copy">
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr
                  key={group.id}
                  className="border-b border-rule-hair text-left text-small text-ink-muted"
                >
                  {group.headers.map((header) => (
                    <th key={header.id} className="py-2 pr-4 font-medium">
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="border-b border-rule-hair">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="py-2 pr-4 text-ink-body">
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext()
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-ink">
                  Total priced ({summary.pricedCount} of {summary.totalLineCount}{" "}
                  lines)
                </td>
                <td className="py-2.5 pr-4 font-semibold text-ink">
                  {summary.pricedCount > 0 ? usd(summary.flyawayUsd) : "—"}
                </td>
                <td className="py-2.5 pr-4 text-ink-muted">
                  {summary.pricedCount > 0 ? "100%" : "—"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <dl className="m-0 grid max-w-[760px] grid-cols-2 gap-x-8 gap-y-2 text-copy sm:grid-cols-3">
          <div>
            <dt className="text-small text-ink-muted">Battery depreciation</dt>
            <dd className="m-0 font-semibold text-ink">
              {summary.batteryPerHourUsd !== null
                ? `${usd(summary.batteryPerHourUsd)}/h`
                : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-small text-ink-muted">Airframe amortization</dt>
            <dd className="m-0 font-semibold text-ink">
              {summary.amortizationPerHourUsd !== null
                ? `${usd(summary.amortizationPerHourUsd)}/h`
                : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-small text-ink-muted">Mission basis</dt>
            <dd className="m-0 font-semibold text-ink">
              {summary.flightMinutes !== null
                ? `${Math.round(summary.flightMinutes)} min`
                : "Complete Energy"}
              {summary.missionKm !== null ? ` · ${summary.missionKm} km` : ""}
            </dd>
          </div>
        </dl>
      </div>
    </StepFrame>
  );
}
