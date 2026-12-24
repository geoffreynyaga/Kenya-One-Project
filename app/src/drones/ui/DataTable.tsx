import { flexRender, type Table } from "@tanstack/react-table";

/** A ruled table. The first column names the row and the rest are figures. */
export function DataTable<Row>({ table }: { table: Table<Row> }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[620px] border-collapse">
        <thead className="border-b border-rule text-ink-muted">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th
                  key={header.id}
                  scope="col"
                  className="px-2 py-2 text-right text-small font-medium leading-[1.4] first:text-left"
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
                  className="px-2 py-3 text-right text-copy text-ink first:text-left"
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
