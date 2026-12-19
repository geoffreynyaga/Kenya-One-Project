import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";

import type { PhaseEnergy } from "../model/energy";
import { toText } from "../model/fields";
import { durationLabel } from "../model/timeFields";

const column = createColumnHelper<PhaseEnergy>();
const wattHours = (value: number) => `${Math.round(value)}`;
const COLUMNS = [
  column.accessor("label", { header: "Phase" }),
  column.accessor("massKg", {
    header: "Mass kg",
    cell: ({ getValue }) => toText(getValue(), 2),
  }),
  column.accessor("minutes", {
    header: "Time",
    cell: ({ getValue }) => durationLabel(getValue()),
  }),
  column.accessor("liftToDrag", {
    header: "Lift to drag",
    cell: ({ getValue }) => toText(getValue(), 1),
  }),
  column.accessor("levelW", {
    header: "Level W",
    cell: ({ getValue }) => wattHours(getValue()),
  }),
  column.accessor("climbWh", {
    header: "Climb Wh",
    cell: ({ getValue }) => wattHours(getValue()),
  }),
  column.accessor("levelWh", {
    header: "Level Wh",
    cell: ({ getValue }) => wattHours(getValue()),
  }),
  column.accessor("auxiliaryWh", {
    header: "Electronics Wh",
    cell: ({ getValue }) => wattHours(getValue()),
  }),
];

export function PhaseTable({ phases }: { phases: PhaseEnergy[] }) {
  const table = useReactTable({
    data: phases,
    columns: COLUMNS,
    getCoreRowModel: getCoreRowModel(),
  });
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[720px] border-collapse border border-rule bg-field">
        <thead className="bg-ink text-panel">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th
                  key={header.id}
                  scope="col"
                  className="px-[14px] py-2 text-right font-mono text-micro font-medium uppercase tracking-band first:text-left"
                >
                  {flexRender(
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
            <tr key={row.id} className="border-b border-rule-soft">
              {row.getVisibleCells().map((cell) => (
                <td
                  key={cell.id}
                  className="px-[14px] py-2.5 text-right font-mono text-value text-ink first:text-left"
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
