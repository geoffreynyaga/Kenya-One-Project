import { useQuery } from "@tanstack/react-query";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { Link } from "react-router-dom";

import { GUIDE_PATH } from "../guide/guidePath";
import type { StudyRecord } from "../model/study";
import { studyKeys } from "../state/studyKeys";
import { getStudyStore } from "../storage/studyStore";
import { Button, ButtonAnchor, ButtonLink, Notice } from "../ui/controls";
import { downloadJson } from "../ui/download";
import { ImportStudy } from "../ui/ImportStudy";

const NO_STUDIES: StudyRecord[] = [];
const column = createColumnHelper<StudyRecord>();
const columns = [
  column.accessor("name", {
    header: "Study",
    cell: ({ row }) => (
      <Link
        className="block px-[14px] py-[18px] font-medium text-ink no-underline"
        to={`/drones/${row.original.id}/design`}
      >
        {row.original.name}
      </Link>
    ),
  }),
  column.accessor("updatedAt", {
    header: "Last changed",
    cell: ({ getValue }) => (
      <time
        dateTime={getValue()}
        className="block px-[14px] text-small text-ink-muted"
      >
        {new Date(getValue())
          .toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
      </time>
    ),
  }),
];

export function StudyList() {
  const list = useQuery({
    queryKey: studyKeys.list,
    queryFn: () => getStudyStore().list(),
    // Another tab may have saved since, and reading the local list is cheap.
    staleTime: 0,
  });
  const table = useReactTable({
    data: list.data?.studies ?? NO_STUDIES,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <main className="flex flex-1 flex-col items-center px-5 pb-11 pt-9 sm:px-[34px]">
      <div className="flex w-full max-w-[1080px] flex-col gap-[22px]">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="max-w-[600px]">
            <h1 className="m-0 text-lead font-semibold text-ink">
              Drone studies
            </h1>
            <p className="mb-0 mt-1 text-copy text-ink-muted">
              Mission-driven conceptual sizing for hand-launched, catapult,
              runway, and VTOL fixed-wing drones.
            </p>
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <ButtonAnchor href={GUIDE_PATH}>Agent instructions</ButtonAnchor>
            <ImportStudy />
            <ButtonLink primary to="/drones/create">
              Create study +
            </ButtonLink>
          </div>
        </header>

        {list.isError ? (
          <Notice
            actions={<Button onClick={() => list.refetch()}>Try again</Button>}
          >
            Saved studies could not be read from this browser.
          </Notice>
        ) : null}
        {list.data?.unreadable.length ? (
          <Notice
            actions={
              <Button
                onClick={() =>
                  downloadJson("unreadable-studies.json", list.data.unreadable)
                }
              >
                Download
              </Button>
            }
          >
            Some saved studies are in a format this version cannot read. They
            have been left unchanged.
          </Notice>
        ) : null}

        {list.data ? (
          <>
            <table className="w-full studio-panel table-fixed border-collapse">
              <colgroup>
                <col />
                <col className="w-[220px]" />
              </colgroup>
              <thead className="border-b border-rule-hair text-ink-muted">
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
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-rule-hair last:border-b-0 hover:bg-studio-fill"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id}>
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
                {list.data.studies.length === 0 ? (
                  <tr>
                    <td
                      colSpan={2}
                      className="px-4 py-10 text-center text-small text-ink-muted"
                    >
                      No studies yet
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
            <p className="m-0 -mt-2 text-small text-ink-muted">
              Stored in this browser, apart from general aviation projects. To
              import a study, drop its file anywhere on this page.
            </p>
          </>
        ) : null}

        <section
          aria-labelledby="drone-workflow-heading"
          className="mt-4 grid gap-4 sm:grid-cols-3"
        >
          <h2 id="drone-workflow-heading" className="sr-only">
            Drone design workflow
          </h2>
          <div className="studio-panel p-4">
            <h3 className="mb-1 mt-0 text-copy font-semibold text-ink">
              Mission and launch
            </h3>
            <p className="m-0 text-small text-ink-muted">
              Define cruise range, operating altitude, flight time, payload,
              launch and recovery method, and airframe layout.
            </p>
          </div>
          <div className="studio-panel p-4">
            <h3 className="mb-1 mt-0 text-copy font-semibold text-ink">
              Airframe and equipment
            </h3>
            <p className="m-0 text-small text-ink-muted">
              Start from an empty study or a library of real fixed-wing and VTOL
              reference aircraft, then place propulsion, batteries, and
              avionics.
            </p>
          </div>
          <div className="studio-panel p-4">
            <h3 className="mb-1 mt-0 text-copy font-semibold text-ink">
              Mass, energy, and trade-offs
            </h3>
            <p className="m-0 text-small text-ink-muted">
              Check takeoff mass closure, battery energy reserve, and
              multi-objective design candidates across revisions.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
