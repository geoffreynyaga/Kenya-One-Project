import { motorCount } from "../model/powerSystem";
import { selectedHardware } from "../model/hardware";
import {
  createColumnHelper,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useMemo } from "react";

import { toText } from "../model/fields";
import { OBJECTIVES, weightOf, type Judged } from "../model/objectives";
import type { Draft } from "../model/study";
import { DataTable } from "./DataTable";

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
      ...(rows.some(
        (r) =>
          r.judged.draft.choices.motorCount || r.judged.draft.choices.hardwareId
      )
        ? [
            column.accessor(
              (row) => {
                const d = row.judged.draft;
                return (
                  motorCount(d) +
                  " × " +
                  (selectedHardware(d)?.name ?? "Estimated")
                );
              },
              { id: "drives", header: "Drives and battery" }
            ),
          ]
        : []),
      ...OBJECTIVES.map((objective, index) =>
        column.accessor((row) => row.judged.values?.[index] ?? null, {
          id: objective.id,
          header: `${objective.quantity}${objective.unit ? ` ${objective.unit}` : ""}`,
          cell: ({ getValue }) => {
            const value = getValue();
            return (
              <span
                className={
                  weightOf(draft, objective) ? undefined : "text-ink-muted"
                }
              >
                {value === null ? "Not known" : toText(value, objective.decimals)}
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
              <span className="font-sans text-copy text-accent-dark">
                {judged.refusal}
              </span>
            );
          return score === null ? "Not known" : scoreLabel(score);
        },
      }),
    ],
    [draft, rows]
  );
  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });
  return <DataTable table={table} />;
}
