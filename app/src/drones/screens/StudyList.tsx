import { useQuery } from "@tanstack/react-query";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { Link } from "react-router-dom";

import { PAGE_BUTTON } from "../../components/pageButton";
import { GUIDE_PATH } from "../guide/guidePath";
import type { StudyRecord } from "../model/study";
import { studyKeys } from "../state/studyKeys";
import { getStudyStore } from "../storage/studyStore";
import { Button, Notice } from "../ui/controls";
import { downloadJson } from "../ui/download";
import { ImportStudy } from "../ui/ImportStudy";

const NO_STUDIES: StudyRecord[] = [];
const column = createColumnHelper<StudyRecord>();
const columns = [
  column.accessor("name", {
    header: "Study",
    cell: ({ row }) => (
      <Link
        className="block px-5 py-4 text-[16px] font-medium text-ink no-underline"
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
        className="block px-5 text-[16px] text-ink-body"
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
    <main className="mx-auto w-full max-w-[1144px] flex-1 px-4 pb-20 pt-12 sm:px-8">
      <div className="flex flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-5">
          <h1 className="m-0 text-[44px] font-semibold leading-[1.05] tracking-[-0.03em] text-ink">
            Drone studies
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <a href={GUIDE_PATH} className={PAGE_BUTTON.quiet}>
              Agent instructions
            </a>
            <ImportStudy buttonClassName={PAGE_BUTTON.quiet} />
            <Link to="/drones/create" className={PAGE_BUTTON.ink}>
              New drone
            </Link>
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
              <thead className="border-b border-studio-fill text-ink-muted">
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id}>
                    {group.headers.map((header) => (
                      <th
                        key={header.id}
                        scope="col"
                        className="px-5 py-3 text-left text-copy font-medium"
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
                    className="border-b border-studio-fill last:border-b-0 hover:bg-studio-fill"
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
                      className="px-5 py-10 text-[16px] text-ink-body"
                    >
                      No drone studies yet. Create one, or import a study file.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
            <p className="m-0 -mt-2 text-copy text-ink-muted">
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
