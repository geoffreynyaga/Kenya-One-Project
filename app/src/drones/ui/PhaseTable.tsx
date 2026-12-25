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

const FUEL_COLUMNS = [
  ...COLUMNS.slice(0, 4),
  column.accessor(({ engine }) => engine?.levelW ?? 0, {
    id: "shaftW",
    header: "Level shaft W",
    cell: ({ getValue }) => wattHours(getValue()),
  }),
  column.accessor(({ engine }) => engine?.fuelKg ?? 0, {
    id: "fuelKg",
    header: "Fuel kg",
    cell: ({ getValue }) => toText(getValue(), 3),
  }),
  ...COLUMNS.slice(-1),
];

export function PhaseTable({ phases }: { phases: PhaseEnergy[] }) {
  const table = useReactTable({
    data: phases,
    columns: phases.some(({ engine }) => engine) ? FUEL_COLUMNS : COLUMNS,
    getCoreRowModel: getCoreRowModel(),
  });
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse">
        <thead className="border-b border-rule text-ink-muted">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th
                  key={header.id}
                  scope="col"
                  className="px-2 py-2 text-right text-small font-medium first:text-left"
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
            <tr key={row.id} className="border-b border-studio-fill">
              {row.getVisibleCells().map((cell) => (
                <td
                  key={cell.id}
                  className="px-2 py-2.5 text-right text-copy text-ink first:text-left"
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
