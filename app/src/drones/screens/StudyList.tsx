import { useQuery } from "@tanstack/react-query";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { Link } from "react-router-dom";

import type { StudyRecord } from "../model/study";
import { studyKeys } from "../state/studyKeys";
import { getStudyStore } from "../storage/studyStore";
import { Button, ButtonLink, Notice } from "../ui/controls";
import { downloadJson } from "../ui/download";
import { ImportStudy } from "../ui/ImportStudy";

const NO_STUDIES: StudyRecord[] = [];
const column = createColumnHelper<StudyRecord>();
const columns = [
  column.accessor("name", {
    header: "STUDY",
    cell: ({ row }) => (
      <Link
        className="block px-[14px] py-[18px] text-[15px] leading-[1.2] text-ink no-underline hover:text-accent"
        to={`/drones/${row.original.id}/mission`}
      >
        {row.original.name}
      </Link>
    ),
  }),
  column.accessor("updatedAt", {
    header: "LAST CHANGED",
    cell: ({ getValue }) => (
      <time
        dateTime={getValue()}
        className="block px-[14px] font-mono text-note text-ink-muted"
      >
        {new Date(getValue())
          .toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })
          .toUpperCase()}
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
    <main className="flex flex-1 flex-col items-center bg-panel bg-draft bg-grid-32 px-5 pb-11 pt-9 sm:px-[34px]">
      <div className="flex w-full max-w-[1080px] flex-col gap-[22px]">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <h1 className="m-0 text-[26px] font-normal leading-[1.15]">
            Drone studies
          </h1>
          <div className="flex flex-wrap justify-end gap-3">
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
            <table className="w-full table-fixed border-collapse border border-rule bg-field">
              <colgroup>
                <col />
                <col className="w-[220px]" />
              </colgroup>
              <thead className="bg-ink text-panel">
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id}>
                    {group.headers.map((header) => (
                      <th
                        key={header.id}
                        scope="col"
                        className="px-[14px] py-2 text-left font-mono text-micro font-medium tracking-band"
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
                    className="border-b border-rule-soft hover:bg-paper"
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
                      className="px-4 py-10 text-center font-mono text-meta tracking-tab text-ink-faint"
                    >
                      NO STUDIES YET
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
            <p className="m-0 -mt-2 font-mono text-meta text-ink-faint">
              STORED LOCALLY · SEPARATE FROM GENERAL AVIATION PROJECTS
            </p>
          </>
        ) : null}
      </div>
    </main>
  );
}
