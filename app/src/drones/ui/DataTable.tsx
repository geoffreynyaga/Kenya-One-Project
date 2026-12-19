import { flexRender, type Table } from "@tanstack/react-table";

/** A ruled table. The first column names the row and the rest are figures. */
export function DataTable<Row>({ table }: { table: Table<Row> }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[760px] border-collapse border border-rule bg-field">
        <thead className="bg-ink text-panel">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th
                  key={header.id}
                  scope="col"
                  className="px-[14px] py-2 text-right font-mono text-micro font-medium uppercase leading-[1.4] tracking-band first:text-left"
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
                  className="px-[14px] py-3 text-right font-mono text-value text-ink first:text-left"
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
