import { motorCount } from "../model/powerSystem";
import { selectedHardware } from "../model/hardware";
import { evaluate } from "../model/evaluate";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useMemo } from "react";

import { geometryOf } from "../model/designFields";
import { toText } from "../model/fields";
import {
  openRevision,
  PIN_LIMIT,
  revisionLabel,
  togglePin,
} from "../model/revisions";
import type { Revision } from "../model/study";
import { useStudy } from "../state/StudyProvider";
import { ButtonLink } from "../ui/controls";
import { StepFrame } from "../ui/StepFrame";
import { Unavailable } from "../ui/Unavailable";

interface Row {
  revision: Revision;
  label: string;
  from: string;
  span: string;
  area: string;
  pinned: boolean;
  power: string;
  energy: string;
}

const column = createColumnHelper<Row>();
const COLUMNS = [
  column.accessor("label", { header: "Revision" }),
  column.accessor("from", { header: "From" }),
  column.accessor((row) => row.revision.createdAt, {
    id: "kept",
    header: "Kept",
    cell: ({ getValue }) =>
      new Date(getValue()).toLocaleString("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
      }),
  }),
  column.accessor("power", { header: "Drives and battery" }),
  column.accessor("energy", { header: "Mission energy" }),
  column.accessor("span", { header: "Span" }),
  column.accessor("area", { header: "Wing area" }),
];

const LINK =
  "font-medium text-ink hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:text-ink-muted disabled:no-underline";

export function RevisionsStep() {
  const { study, update } = useStudy();
  const rows = useMemo<Row[]>(
    () =>
      study.revisions.map((revision) => {
        const { spanM, areaM2 } = geometryOf(revision.draft);
        const { parent } = revision.draft;
        const result = evaluate(revision.draft);
        const kit = selectedHardware(revision.draft);
        return {
          revision,
          label: revisionLabel(study, revision.id),
          from: parent ? revisionLabel(study, parent) : "—",
          span: spanM === null ? "—" : `${toText(spanM, 3)} m`,
          area: areaM2 === null ? "—" : `${toText(areaM2, 3)} m²`,
          power:
            motorCount(revision.draft) + " × " + (kit?.name ?? "Estimated"),
          energy:
            result.status === "ok"
              ? toText(
                  result.energy.packs.reduce((s, p) => s + p.drawnWh, 0),
                  1
                ) + " Wh"
              : "—",
          pinned: study.pins.includes(revision.id),
        };
      }),
    [study]
  );
  const table = useReactTable({
    data: rows,
    columns: COLUMNS,
    getCoreRowModel: getCoreRowModel(),
  });
  return (
    <StepFrame step="revisions" title="Revisions">
      <div className="mb-4 flex justify-end">
        <ButtonLink primary to={`/drones/${study.id}/design`}>
          Show the 3D design
        </ButtonLink>
      </div>
      {rows.length ? (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse">
            <thead className="border-b border-rule text-ink-muted">
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((header) => (
                    <th
                      key={header.id}
                      scope="col"
                      className="px-[14px] py-2 text-left text-small font-medium"
                    >
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      )}
                    </th>
                  ))}
                  <th className="sr-only">Actions</th>
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => {
                const { revision, label, pinned: isPinned } = row.original;
                return (
                  <tr key={row.id} className="border-b border-rule-hair">
                    {row.getVisibleCells().map((cell) => (
                      <td
                        key={cell.id}
                        className="px-[14px] py-3 text-copy text-ink"
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </td>
                    ))}
                    <td className="whitespace-nowrap px-[14px] text-right">
                      <button
                        type="button"
                        className={LINK}
                        aria-label={`Continue from ${label}`}
                        disabled={study.draft.parent === revision.id}
                        onClick={() => update(openRevision(revision))}
                      >
                        {study.draft.parent === revision.id
                          ? "Current"
                          : "Continue from"}
                      </button>
                      <button
                        type="button"
                        className={`${LINK} ml-5`}
                        aria-label={`Pin ${label}`}
                        aria-pressed={isPinned}
                        disabled={!isPinned && study.pins.length >= PIN_LIMIT}
                        onClick={() => update(togglePin(revision.id))}
                      >
                        {isPinned ? "Unpin" : "Pin"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Unavailable>
          Keep the design as a revision to return to it later or compare it with
          another.
        </Unavailable>
      )}
    </StepFrame>
  );
}
