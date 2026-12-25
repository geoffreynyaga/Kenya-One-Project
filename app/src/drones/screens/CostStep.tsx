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
import { isPetrol } from "../model/engine";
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
          if (val === null || summary.flyawayUsd <= 0) return "";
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
      title={
        summary.pricedCount > 0
          ? `The priced parts cost ${usd(summary.flyawayUsd)}`
          : "Cost"
      }
      note="Enter part quotes to add up the unit cost and the cost of each hour and kilometre. Lines without a quote stay blank."
      summary={[
        {
          label: "Unit cost",
          value:
            summary.pricedCount > 0 ? usd(summary.flyawayUsd) : null,
        },
        {
          label: "Cost per hour",
          value:
            summary.operatingPerHourUsd !== null
              ? `${usd(summary.operatingPerHourUsd)}/h`
              : null,
        },
        {
          label: "Cost per km",
          value:
            summary.operatingPerKmUsd !== null
              ? `${usd(summary.operatingPerKmUsd)}/km`
              : null,
        },
        {
          label: "Battery cost per flight",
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
          <table className="w-full max-w-[760px] border-collapse text-copy">
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr
                  key={group.id}
                  className="border-b border-studio-fill text-left text-small text-ink-muted"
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
                <tr key={row.id} className="border-b border-studio-fill">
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
                  {summary.pricedCount > 0 ? usd(summary.flyawayUsd) : "None yet"}
                </td>
                <td className="py-2.5 pr-4 text-ink-muted">
                  {summary.pricedCount > 0 ? "100%" : ""}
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
                : "Not known"}
            </dd>
          </div>
          {isPetrol(draft) ? (
            <div>
              <dt className="text-small text-ink-muted">Fuel</dt>
              <dd className="m-0 font-semibold text-ink">
                {summary.fuelPerHourUsd !== null
                  ? `${usd(summary.fuelPerHourUsd)}/h`
                  : "Not known"}
              </dd>
            </div>
          ) : null}
          <div>
            <dt className="text-small text-ink-muted">Airframe amortization</dt>
            <dd className="m-0 font-semibold text-ink">
              {summary.amortizationPerHourUsd !== null
                ? `${usd(summary.amortizationPerHourUsd)}/h`
                : "Not known"}
            </dd>
          </div>
          <div>
            <dt className="text-small text-ink-muted">Mission basis</dt>
            <dd className="m-0 font-semibold text-ink">
              {summary.flightMinutes !== null
                ? `${Math.round(summary.flightMinutes)} min`
                : "Complete Energy"}
              {summary.missionKm !== null ? `, ${summary.missionKm} km` : ""}
            </dd>
          </div>
        </dl>
      </div>
    </StepFrame>
  );
}
