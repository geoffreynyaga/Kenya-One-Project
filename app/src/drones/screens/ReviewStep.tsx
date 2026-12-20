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
  problemWith,
  requirementsOf,
  type Requirement,
} from "../model/requirements";
import { useStudy } from "../state/StudyProvider";
import { STEPS } from "../steps";
import { ButtonLink, Notice } from "../ui/controls";
import { ConfirmStarts } from "../ui/Estimate";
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
  const { study, starts } = useStudy();
  const rows = useMemo(() => requirementsOf(starts.preview), [starts]);
  const conflicts = missionConflicts(study.draft);
  const open = rows.filter(({ field }) =>
    problemWith(study.draft, field)
  ).length;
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
    <StepFrame
      step="review"
      title="Mission review"
      alerts={
        open || conflicts.length ? (
          <>
            {conflicts.map(({ message, step }) => (
              <Notice
                key={message}
                actions={
                  <ButtonLink to={`/drones/${study.id}/${step}`}>
                    Change
                  </ButtonLink>
                }
              >
                {message}
              </Notice>
            ))}
            <ConfirmStarts />
          </>
        ) : null
      }
      summary={[
        { label: "Requirements", value: `${rows.length}` },
        { label: "Still open", value: `${open}` },
      ]}
    >
      <table className="mx-auto w-full max-w-[720px] border-collapse">
        <caption className="mb-3 text-left text-lead font-semibold text-ink">
          {open
            ? `${open} of ${rows.length} requirements still open`
            : "All requirements entered"}
        </caption>
        <tbody>
          {byStep.map((group) => (
            <Fragment key={group.path}>
              <tr>
                <th
                  scope="rowgroup"
                  colSpan={2}
                  className="border-b border-rule pb-1.5 pt-4 text-left font-semibold"
                >
                  <Link
                    to={`/drones/${study.id}/${group.path}`}
                    className="text-ink no-underline hover:underline"
                  >
                    {group.label} →
                  </Link>
                </th>
              </tr>
              {group.rows.map((row) => (
                <tr key={row.id} className="border-b border-rule-hair">
                  {row.getVisibleCells().map((cell, index) => (
                    <td
                      key={cell.id}
                      className={`py-2 ${
                        index ? "text-right font-medium text-ink" : "text-ink-body"
                      }`}
                    >
                      {index &&
                      row.original.value &&
                      problemWith(study.draft, row.original.field) ? (
                        <span className="mr-3 text-small text-accent-dark">
                          PROVISIONAL
                        </span>
                      ) : null}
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
