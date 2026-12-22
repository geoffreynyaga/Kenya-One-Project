import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { Fragment, useMemo } from "react";
import { Link } from "react-router-dom";

import {
  missionConflicts,
  requirementsOf,
  type Requirement,
} from "../model/requirements";
import { useStudy } from "../state/StudyProvider";
import { STEPS } from "../steps";
import { ButtonLink, Notice } from "../ui/controls";
import { StepFrame } from "../ui/StepFrame";

const column = createColumnHelper<Requirement>();
const columns = [
  column.accessor((row) => row.field.label, { id: "label" }),
  column.accessor("value", {
    cell: ({ row }) =>
      row.original.value ?? (
        <span className="text-accent-dark">{row.original.problem}</span>
      ),
  }),
];

export function ReviewStep() {
  const { study } = useStudy();
  const rows = useMemo(() => requirementsOf(study.draft), [study.draft]);
  const conflicts = missionConflicts(study.draft);
  const open = rows.filter(({ problem }) => problem).length;
  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });
  const byStep = STEPS.map((step) => ({
    ...step,
    rows: table
      .getRowModel()
      .rows.filter(({ original }) => original.field.step === step.path),
  })).filter((group) => group.rows.length > 0);

  return (
    <StepFrame step="review" title="Mission review">
      {conflicts.map(({ message, step }) => (
        <Notice
          key={message}
          actions={
            <ButtonLink to={`/drones/${study.id}/${step}`}>Change</ButtonLink>
          }
        >
          {message}
        </Notice>
      ))}
      <table className="w-full max-w-[760px] border-collapse border border-rule bg-field">
        <caption className="mb-[14px] text-left text-sheet text-ink">
          {open
            ? `${open} of ${rows.length} requirements still open`
            : "All requirements entered"}
        </caption>
        <tbody>
          {byStep.map((group) => (
            <Fragment key={group.path}>
              <tr className="bg-panel">
                <th
                  scope="rowgroup"
                  colSpan={2}
                  className="border-y border-rule-mid px-[14px] py-2 text-left font-mono text-label font-medium uppercase tracking-tab"
                >
                  <Link
                    to={`/drones/${study.id}/${group.path}`}
                    className="text-ink-label no-underline hover:text-accent"
                  >
                    {group.label} →
                  </Link>
                </th>
              </tr>
              {group.rows.map((row) => (
                <tr key={row.id} className="border-b border-rule-soft">
                  {row.getVisibleCells().map((cell, index) => (
                    <td
                      key={cell.id}
                      className={`px-[14px] py-2 text-value ${
                        index ? "text-right font-mono text-ink" : "text-ink-body"
                      }`}
                    >
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext()
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </StepFrame>
  );
}
