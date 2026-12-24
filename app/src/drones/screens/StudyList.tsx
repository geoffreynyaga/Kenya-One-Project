import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { Link } from "react-router-dom";

import { COMPACT_BUTTON, PAGE_FOCUS } from "../../components/pageButton";
import { GUIDE_PATH } from "../guide/guidePath";
import type { StudyRecord } from "../model/study";
import { studyKeys } from "../state/studyKeys";
import {
  getStudyStore,
  type StudyList as StoredStudyList,
} from "../storage/studyStore";
import { Button, Notice } from "../ui/controls";
import { downloadJson } from "../ui/download";
import { ImportStudy } from "../ui/ImportStudy";

const NO_STUDIES: StudyRecord[] = [];
const column = createColumnHelper<StudyRecord>();

export function StudyList() {
  const queryClient = useQueryClient();
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const list = useQuery({
    queryKey: studyKeys.list,
    queryFn: () => getStudyStore().list(),
    // Another tab may have saved since, and reading the local list is cheap.
    staleTime: 0,
  });

  const removeStudy = useMutation({
    mutationFn: (id: string) => getStudyStore().remove(id),
    onSuccess: (_data, id) => {
      setConfirmingId((current) => (current === id ? null : current));
      queryClient.removeQueries({ queryKey: studyKeys.detail(id) });
      queryClient.setQueryData<StoredStudyList>(studyKeys.list, (current) =>
        current
          ? {
              ...current,
              studies: current.studies.filter((study) => study.id !== id),
            }
          : current
      );
      queryClient.invalidateQueries({ queryKey: studyKeys.list });
    },
  });
  const {
    mutate: mutateRemoveStudy,
    reset: resetRemoveStudy,
    isPending: isRemovingStudy,
    variables: removingStudyId,
  } = removeStudy;

  useEffect(() => {
    if (!confirmingId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setConfirmingId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmingId]);

  const columns = useMemo(
    () => [
      column.accessor("name", {
        header: "Study",
        cell: ({ row }) => (
          <Link
            className={`block px-4 py-2.5 text-[15px] font-medium text-ink no-underline hover:underline ${PAGE_FOCUS}`}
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
            className="block whitespace-nowrap px-4 text-[13px] text-ink-body"
          >
            {new Date(getValue()).toLocaleString("en-GB", {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </time>
        ),
      }),
      column.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const study = row.original;
          const isConfirming = confirmingId === study.id;
          const isDeleting = isRemovingStudy && removingStudyId === study.id;

          if (!isConfirming) {
            return (
              <div className="px-4 py-2 text-right">
                <button
                  type="button"
                  aria-label={`Delete ${study.name}`}
                  onClick={() => {
                    resetRemoveStudy();
                    setConfirmingId(study.id);
                  }}
                  className={`inline-flex min-h-[32px] items-center justify-center rounded-md bg-studio-fill px-3 text-[13px] font-medium text-ink-body transition-colors hover:bg-studio-rule hover:text-ink ${PAGE_FOCUS}`}
                >
                  Delete
                </button>
              </div>
            );
          }

          return (
            <div className="inline-flex w-full items-center justify-end gap-1.5 px-4 py-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmingId(null)}
                className={`inline-flex min-h-[32px] items-center justify-center rounded-md bg-studio-fill px-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-studio-rule disabled:cursor-not-allowed disabled:text-ink-muted ${PAGE_FOCUS}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                aria-label={`Confirm delete ${study.name}`}
                onClick={() => mutateRemoveStudy(study.id)}
                className={`inline-flex min-h-[32px] items-center justify-center rounded-md bg-ink px-2.5 text-[13px] font-medium text-white transition-colors hover:bg-ink-body disabled:cursor-not-allowed disabled:bg-studio-trough disabled:text-ink-muted ${PAGE_FOCUS}`}
              >
                {isDeleting ? "Deleting…" : "Confirm delete"}
              </button>
            </div>
          );
        },
      }),
    ],
    [
      confirmingId,
      isRemovingStudy,
      mutateRemoveStudy,
      removingStudyId,
      resetRemoveStudy,
    ]
  );

  const table = useReactTable({
    data: list.data?.studies ?? NO_STUDIES,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <main className="mx-auto w-full max-w-[960px] flex-1 px-4 pb-14 pt-6 sm:px-6">
      <div className="flex flex-col gap-5">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="m-0 text-[26px] font-semibold leading-[1.2] tracking-[-0.015em] text-ink">
            Drone studies
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <a href={GUIDE_PATH} className={COMPACT_BUTTON.quiet}>
              Agent instructions
            </a>
            <ImportStudy buttonClassName={COMPACT_BUTTON.quiet} />
            <Link to="/drones/create" className={COMPACT_BUTTON.ink}>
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
        {removeStudy.isError ? (
          <Notice>
            Could not delete that drone study from this browser.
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
                <col className="w-[180px]" />
                <col className="w-[220px]" />
              </colgroup>
              <thead className="border-b border-studio-fill text-ink-muted">
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id}>
                    {group.headers.map((header) => (
                      <th
                        key={header.id}
                        scope="col"
                        className={`px-4 py-2.5 text-[13px] font-medium ${
                          header.column.id === "actions"
                            ? "text-right"
                            : "text-left"
                        }`}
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
                    className="border-b border-studio-fill last:border-b-0 hover:bg-studio-canvas/50"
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
                      colSpan={3}
                      className="px-4 py-6 text-[14px] text-ink-body"
                    >
                      No drone studies yet. Create one, or import a study file.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
            <p className="m-0 -mt-2 text-[13px] text-ink-muted">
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
