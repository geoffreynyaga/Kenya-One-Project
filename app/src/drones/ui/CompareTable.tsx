import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useMemo } from "react";

import { toText } from "../model/fields";
import { OBJECTIVES, weightOf, type Judged } from "../model/objectives";
import type { Draft } from "../model/study";

export interface CompareRow {
  id: string;
  label: string;
  judged: Judged;
  score: number | null;
}

const column = createColumnHelper<CompareRow>();

/** A score against the baseline, as a signed percentage. */
export const scoreLabel = (score: number): string => {
  const percent = toText((score - 1) * 100, 1);
  return score > 1 && percent !== "0" ? `+${percent}%` : `${percent}%`;
};

/** Designs side by side on each objective. Unused objectives are greyed. */
export function CompareTable({
  rows,
  draft,
}: {
  rows: CompareRow[];
  draft: Draft;
}) {
  const columns = useMemo(
    () => [
      column.accessor("label", { header: "Design" }),
      ...OBJECTIVES.map((objective, index) =>
        column.accessor((row) => row.judged.values?.[index] ?? null, {
          id: objective.id,
          header: `${objective.quantity}${objective.unit ? ` ${objective.unit}` : ""}`,
          cell: ({ getValue }) => {
            const value = getValue();
            return (
              <span
                className={
                  weightOf(draft, objective) ? undefined : "text-ink-faint"
                }
              >
                {value === null ? "—" : toText(value, objective.decimals)}
              </span>
            );
          },
        })
      ),
      column.accessor("score", {
        header: "Overall",
        cell: ({ row }) => {
          const { score, judged } = row.original;
          if (judged.refusal)
            return (
              <span className="font-sans text-body text-accent-dark">
                {judged.refusal}
              </span>
            );
          return score === null ? "—" : scoreLabel(score);
        },
      }),
    ],
    [draft]
  );
  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });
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
