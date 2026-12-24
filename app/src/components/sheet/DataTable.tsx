import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { useMemo, type ReactNode } from "react";

import { TABLE } from "./Panel";

export interface DisplayColumn {
  id: string;
  header: ReactNode;
}

export interface DisplayRow {
  id: string;
  cells: Record<string, ReactNode>;
  /** The row the table is read for. */
  chosen?: boolean;
}

/** Names on the left, figures lined up on the right. */
export function DataTable({
  columns,
  rows,
}: {
  columns: DisplayColumn[];
  rows: DisplayRow[];
}) {
  const definitions = useMemo<ColumnDef<DisplayRow>[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        header: () => column.header,
        cell: ({ row }) => row.original.cells[column.id],
      })),
    [columns]
  );
  const table = useReactTable({
    columns: definitions,
    data: rows,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
  });

  return (
    <div className="relative overflow-x-auto">
      <table
        className={`${TABLE.table} text-right [&_td:first-child]:text-left [&_th:first-child]:text-left`}
      >
        <thead className={TABLE.head}>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th key={header.id}>
                  {flexRender(
                    header.column.columnDef.header,
                    header.getContext()
                  )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody className={TABLE.body}>
          {table.getRowModel().rows.map((row) => (
            <tr
              className={row.original.chosen ? TABLE.chosen : ""}
              key={row.id}
            >
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id}>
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
