import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useAtomValue, useSetAtom } from "jotai";
import { Link, Navigate, Route, Routes, useSearchParams } from "react-router-dom";

import { COMPACT_BUTTON, PAGE_FOCUS } from "../components/pageButton";
import { aircraftTypeKeys, AircraftType } from "../api/aircraftTypes";
import { getCalculationClient } from "../api/client";
import {
  activateProjectAtom,
  aircraftTypeAtom,
  createProjectAtom,
  deleteProjectAtom,
  projectNameAtom,
  projectsAtom,
} from "../domain/atoms";
import { aircraftTypeLabel } from "../domain/projects";
import { optionLabel, readChoice } from "../drones/model/fields";
import { LAUNCH } from "../drones/model/launchFields";
import { LAYOUT } from "../drones/model/layoutFields";
import type { StudyRecord } from "../drones/model/study";
import { studyKeys } from "../drones/state/studyKeys";
import { getStudyStore, type StudyList } from "../drones/storage/studyStore";
import { Notice } from "../drones/ui/controls";
import { ImportStudy } from "../drones/ui/ImportStudy";
import AircraftSketch from "./AircraftSketch";
import CreateProject from "./CreateProject";
import Gallery from "./gallery/Gallery";
import { DroneOutline, type DroneShape } from "./landing/DroneOutline";
import Landing from "./landing/Landing";
import NotFound from "./NotFound";
import { RouteMetadata } from "../seo/RouteMetadata";

const DroneWorkspace = lazy(() => import("../drones/DroneWorkspace"));
const ProjectDetail = lazy(() => import("../containers/projectDetail"));

type ProjectTrack = "all" | "aircraft" | "drone";

interface UnifiedProjectRow {
  key: string;
  id: string;
  kind: "aircraft" | "drone";
  name: string;
  classLabel: string;
  sketch: ReactNode;
  to: string;
  timestamp: string;
}

const plural = (count: number, unit: string) =>
  `${count} ${unit}${count === 1 ? "" : "s"} ago`;

function projectDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Date unknown";

  const elapsedMs = Date.now() - date.getTime();
  const elapsedMinutes = Math.max(0, Math.floor(elapsedMs / 60_000));
  if (elapsedMinutes < 1) return "Just now";
  if (elapsedMinutes < 60) return plural(elapsedMinutes, "minute");

  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) return plural(elapsedHours, "hour");

  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays < 7) return plural(elapsedDays, "day");

  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

const sentence = (words: string[]) =>
  words
    .map((word, i) =>
      // Lower the first letter only when the word is not an abbreviation.
      i && /^[A-Z][a-z]/.test(word) ? word[0].toLowerCase() + word.slice(1) : word
    )
    .join(", ");

function categoryLabel(
  aircraftType: string,
  catalogue: AircraftType[] | undefined
): string {
  const match = catalogue?.find(({ value }) => value === aircraftType);
  if (!match) return aircraftTypeLabel(aircraftType);
  return sentence([...match.group.split(" · "), match.label]);
}

function droneClassLabel(study: StudyRecord): string {
  const parts = [LAUNCH, LAYOUT]
    .map((field) => ({ field, value: readChoice(study.draft, field) }))
    .filter(({ value }) => value)
    .map(({ field, value }) => optionLabel(field, value));
  return sentence(["Drone", ...parts]);
}

function droneShape(study: StudyRecord): DroneShape {
  const layout = readChoice(study.draft, LAYOUT);
  if (layout === "flying-wing" || layout === "bwb") return "blended-wing";
  return readChoice(study.draft, LAUNCH) === "vtol" ? "vtol" : "fixed-wing";
}

function parseTrack(raw: string | null): ProjectTrack {
  if (raw === "aircraft" || raw === "drone") return raw;
  if (raw === "drones") return "drone";
  return "all";
}

function ProjectsIndex({ always = false }: { always?: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const projects = useAtomValue(projectsAtom);
  const projectName = useAtomValue(projectNameAtom);
  const aircraftType = useAtomValue(aircraftTypeAtom);
  const createProject = useSetAtom(createProjectAtom);
  const activateProject = useSetAtom(activateProjectAtom);
  const deleteProject = useSetAtom(deleteProjectAtom);
  const [filter, setFilter] = useState("");
  const [confirmingKey, setConfirmingKey] = useState<string | null>(null);
  const track = parseTrack(searchParams.get("track"));

  const aircraftTypes = useQuery({
    queryKey: aircraftTypeKeys.catalog,
    queryFn: () => getCalculationClient().aircraftTypes(),
    staleTime: 24 * 60 * 60 * 1000,
  });

  const droneStudies = useQuery({
    queryKey: studyKeys.list,
    queryFn: () => getStudyStore().list(),
    staleTime: 0,
  });

  const removeStudy = useMutation({
    mutationFn: (id: string) => getStudyStore().remove(id),
    onSuccess: (_data, id) => {
      setConfirmingKey((current) => (current === `drone:${id}` ? null : current));
      queryClient.removeQueries({ queryKey: studyKeys.detail(id) });
      queryClient.setQueryData<StudyList>(studyKeys.list, (current) =>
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

  // Recover a project created before the catalogue existed. Both values were
  // already persisted; only their list record was missing.
  useEffect(() => {
    if (projects.length === 0 && projectName.trim()) {
      createProject({ name: projectName, aircraftType });
    }
  }, [aircraftType, createProject, projectName, projects.length]);

  useEffect(() => {
    if (!confirmingKey) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setConfirmingKey(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmingKey]);

  const allRows = useMemo<UnifiedProjectRow[]>(() => {
    const aircraftRows: UnifiedProjectRow[] = projects.map((project) => ({
      key: `aircraft:${project.id}`,
      id: project.id,
      kind: "aircraft",
      name: project.name,
      classLabel: categoryLabel(project.aircraftType, aircraftTypes.data),
      sketch: (
        <AircraftSketch
          type={project.aircraftType}
          className="block h-[36px] w-[58px]"
        />
      ),
      to: `/projects/${project.id}/mtow`,
      timestamp: project.createdAt,
    }));

    const studyRows: UnifiedProjectRow[] = (
      droneStudies.data?.studies ?? []
    ).map((study) => ({
      key: `drone:${study.id}`,
      id: study.id,
      kind: "drone",
      name: study.name,
      classLabel: droneClassLabel(study),
      sketch: (
        <DroneOutline
          shape={droneShape(study)}
          className="block h-[30px] w-[54px] fill-studio-panel"
        />
      ),
      to: `/drones/${study.id}/design`,
      timestamp: study.updatedAt,
    }));

    return [...aircraftRows, ...studyRows].sort(
      (left, right) =>
        new Date(right.timestamp).getTime() - new Date(left.timestamp).getTime()
    );
  }, [aircraftTypes.data, droneStudies.data?.studies, projects]);

  const rows = useMemo<UnifiedProjectRow[]>(() => {
    const query = filter.trim().toLowerCase();
    return allRows.filter((row) => {
      if (track !== "all" && row.kind !== track) return false;
      if (!query) return true;
      return (
        row.name.toLowerCase().includes(query) ||
        row.classLabel.toLowerCase().includes(query)
      );
    });
  }, [allRows, filter, track]);

  const columns = useMemo<ColumnDef<UnifiedProjectRow>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Project",
        cell: ({ row }) => (
          <div className="flex items-center gap-3.5">
            <span className="grid h-[44px] w-[68px] flex-none place-items-center rounded-md bg-studio-fill">
              {row.original.sketch}
            </span>
            <Link
              to={row.original.to}
              onClick={() => {
                if (row.original.kind === "aircraft") {
                  activateProject(row.original.id);
                }
              }}
              className={`min-w-0 text-ink no-underline hover:underline ${PAGE_FOCUS}`}
            >
              <h2 className="m-0 text-[15px] font-semibold [overflow-wrap:anywhere]">
                {row.original.name}
              </h2>
            </Link>
          </div>
        ),
      },
      { accessorKey: "classLabel", header: "Class" },
      {
        accessorKey: "timestamp",
        header: "Updated",
        cell: ({ getValue }) => (
          <time
            dateTime={getValue<string>()}
            className="whitespace-nowrap text-[13px]"
          >
            {projectDate(getValue<string>())}
          </time>
        ),
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const item = row.original;
          const isConfirming = confirmingKey === item.key;
          const isDeleting =
            isRemovingStudy &&
            item.kind === "drone" &&
            removingStudyId === item.id;

          if (!isConfirming) {
            return (
              <button
                type="button"
                aria-label={`Delete ${item.name}`}
                onClick={() => {
                  resetRemoveStudy();
                  setConfirmingKey(item.key);
                }}
                className={`inline-flex min-h-[32px] items-center justify-center rounded-md bg-studio-fill px-3 text-[13px] font-medium text-ink-body transition-colors hover:bg-studio-rule hover:text-ink ${PAGE_FOCUS}`}
              >
                Delete
              </button>
            );
          }

          return (
            <div className="inline-flex items-center justify-end gap-1.5">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmingKey(null)}
                className={`inline-flex min-h-[32px] items-center justify-center rounded-md bg-studio-fill px-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-studio-rule disabled:cursor-not-allowed disabled:text-ink-muted ${PAGE_FOCUS}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                aria-label={`Confirm delete ${item.name}`}
                onClick={() => {
                  if (item.kind === "aircraft") {
                    deleteProject(item.id);
                    setConfirmingKey(null);
                  } else {
                    mutateRemoveStudy(item.id);
                  }
                }}
                className={`inline-flex min-h-[32px] items-center justify-center rounded-md bg-ink px-2.5 text-[13px] font-medium text-white transition-colors hover:bg-ink-body disabled:cursor-not-allowed disabled:bg-studio-trough disabled:text-ink-muted ${PAGE_FOCUS}`}
              >
                {isDeleting ? "Deleting…" : "Confirm delete"}
              </button>
            </div>
          );
        },
      },
    ],
    [
      activateProject,
      confirmingKey,
      deleteProject,
      isRemovingStudy,
      mutateRemoveStudy,
      removingStudyId,
      resetRemoveStudy,
    ]
  );

  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const studyCount = droneStudies.data?.studies.length ?? 0;

  // The landing page is for a visitor with nothing saved yet.
  if (!always && !projects.length && !studyCount && !projectName.trim()) {
    return <Landing />;
  }

  const selectTrack = (next: ProjectTrack) => {
    setConfirmingKey(null);
    if (next === "all") setSearchParams({});
    else setSearchParams({ track: next });
  };

  const columnWidth = (columnId: string) => {
    if (columnId === "name") return "w-[44%]";
    if (columnId === "classLabel") return "w-[26%]";
    if (columnId === "timestamp") return "w-[120px]";
    if (columnId === "actions") return "w-[220px] text-right";
    return "";
  };

  return (
    <main className="mx-auto w-full max-w-[960px] px-4 pb-14 pt-6 text-[14px] leading-[1.45] text-ink sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="m-0 text-[26px] font-semibold leading-[1.2] tracking-[-0.015em]">
          Projects
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <ImportStudy buttonClassName={COMPACT_BUTTON.quiet} />
          <Link to="/projects/create" className={COMPACT_BUTTON.ink}>
            New aircraft
          </Link>
          <Link to="/drones/create" className={COMPACT_BUTTON.ink}>
            New drone
          </Link>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2.5 pb-3 pt-5">
        <input
          type="search"
          aria-label="Find a project"
          value={filter}
          onChange={(event) => {
            setConfirmingKey(null);
            setFilter(event.target.value);
          }}
          placeholder="Find by name or class"
          className={`min-h-[36px] min-w-0 flex-[1_1_240px] rounded-lg bg-studio-panel px-3.5 text-[14px] text-ink placeholder:text-ink-muted ${PAGE_FOCUS}`}
        />
        <div
          role="group"
          aria-label="Show"
          className="flex gap-[3px] rounded-lg bg-studio-trough p-[3px]"
        >
          {(
            [
              ["all", "All"],
              ["aircraft", "Aircraft"],
              ["drone", "Drones"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={track === value}
              onClick={() => selectTrack(value)}
              className={`min-h-[30px] rounded-md px-3 text-[13px] font-medium ${PAGE_FOCUS} ${
                track === value
                  ? "bg-ink text-white"
                  : "text-ink-body hover:bg-studio-rule"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {removeStudy.isError ? (
        <div className="pb-3">
          <Notice>
            Could not delete that drone study from this browser.
          </Notice>
        </div>
      ) : null}

      <section
        aria-label="Saved projects"
        className="overflow-x-auto rounded-lg bg-studio-panel"
      >
        <table className="w-full min-w-[640px] border-collapse text-left">
          <thead className="text-[13px] text-ink-muted">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    scope="col"
                    className={`px-4 py-2.5 font-medium ${columnWidth(header.column.id)}`}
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
                className="border-t border-studio-fill hover:bg-studio-canvas/50"
              >
                {row.getVisibleCells().map((cell) => (
                  <td
                    key={cell.id}
                    className={`px-4 py-2.5 text-ink-body ${
                      cell.column.id === "actions"
                        ? "whitespace-nowrap text-right"
                        : ""
                    }`}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="m-0 border-t border-studio-fill px-4 py-6 text-[14px] text-ink-body">
            {allRows.length === 0
              ? "No projects yet. Start with a new aircraft or a new drone."
              : "No project matches. Try a shorter name, or show all."}
          </p>
        ) : null}
      </section>

      <p className="m-0 pt-3 text-[13px] text-ink-muted">
        Projects are stored in this browser. Drop a study file anywhere on this
        page to import it.
      </p>
    </main>
  );
}

function LandingPage() {
  return (
    <div className="flex flex-1 flex-col">
      <RouteMetadata />
      <Routes>
        <Route path="/" element={<ProjectsIndex />} />
        <Route path="/projects" element={<ProjectsIndex always />} />
        <Route path="/gallery" element={<Gallery />} />
        <Route path="/templates" element={<Navigate to="/gallery" replace />} />
        <Route
          path="/drones/*"
          element={
            <Suspense fallback={null}>
              <DroneWorkspace />
            </Suspense>
          }
        />
        <Route path="/projects/create" element={<CreateProject />} />
        <Route
          path="/projects/:id/*"
          element={
            <Suspense fallback={null}>
              <ProjectDetail />
            </Suspense>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  );
}

export default LandingPage;
