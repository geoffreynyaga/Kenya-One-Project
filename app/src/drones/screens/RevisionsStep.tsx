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
  exportStudy,
  openRevision,
  PIN_LIMIT,
  revisionLabel,
  revisionOf,
  togglePin,
} from "../model/revisions";
import type { Revision } from "../model/study";
import { useStudy } from "../state/StudyProvider";
import { Button } from "../ui/controls";
import { downloadJson } from "../ui/download";
import { PlanView, planReach } from "../ui/PlanView";
import { RevisionBar } from "../ui/RevisionBar";
import { StepFrame } from "../ui/StepFrame";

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
  "font-mono text-note uppercase text-accent-dark hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:text-ink-faint disabled:no-underline";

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
  const pinned = study.pins.flatMap((id) => {
    const revision = revisionOf(study, id);
    return revision ? [{ id, geometry: geometryOf(revision.draft) }] : [];
  });
  const reach = Math.max(
    ...pinned
      .filter(({ geometry }) => geometry.wing)
      .map(({ geometry }) => planReach(geometry)),
    0
  );

  return (
    <StepFrame step="revisions" title="Revisions">
      <div>
        <RevisionBar />
        {rows.length ? (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse border border-rule bg-field">
              <thead className="bg-ink text-panel">
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id}>
                    {group.headers.map((header) => (
                      <th
                        key={header.id}
                        scope="col"
                        className="px-[14px] py-2 text-left font-mono text-micro font-medium uppercase tracking-band"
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
                    <tr key={row.id} className="border-b border-rule-soft">
                      {row.getVisibleCells().map((cell) => (
                        <td
                          key={cell.id}
                          className="px-[14px] py-3 font-mono text-value text-ink"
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
        ) : null}
      </div>
      {pinned.length ? (
        <section aria-labelledby="pinned">
          <h2
            id="pinned"
            className="m-0 mb-[14px] text-sheet font-normal text-ink"
          >
            Pinned, at one scale
          </h2>
          <ul className="m-0 grid list-none grid-cols-2 gap-x-8 gap-y-6 p-0 md:grid-cols-3">
            {pinned.map(({ id, geometry }) => {
              const label = revisionLabel(study, id);
              return (
                <li key={id}>
                  <PlanView
                    geometry={geometry}
                    reach={reach}
                    label={`Revision ${label} from above`}
                  />
                  <p className="m-0 mt-2 text-center font-mono text-value">
                    {label}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
      <div>
        <Button
          onClick={() => downloadJson(`${study.name}.json`, exportStudy(study))}
        >
          Export study
        </Button>
      </div>
    </StepFrame>
  );
}
