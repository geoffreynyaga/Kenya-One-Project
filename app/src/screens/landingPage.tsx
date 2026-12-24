import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useAtomValue, useSetAtom } from "jotai";
import { Link, Navigate, Route, Routes, useSearchParams } from "react-router-dom";

import { PAGE_BUTTON, PAGE_FOCUS } from "../components/pageButton";
import { aircraftTypeKeys, AircraftType } from "../api/aircraftTypes";
import { getCalculationClient } from "../api/client";
import {
  activateProjectAtom,
  aircraftTypeAtom,
  createProjectAtom,
  projectNameAtom,
  projectsAtom,
} from "../domain/atoms";
import { aircraftTypeLabel } from "../domain/projects";
import { optionLabel, readChoice } from "../drones/model/fields";
import { LAUNCH } from "../drones/model/launchFields";
import { LAYOUT } from "../drones/model/layoutFields";
import type { StudyRecord } from "../drones/model/study";
import { studyKeys } from "../drones/state/studyKeys";
import { getStudyStore } from "../drones/storage/studyStore";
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
  const projects = useAtomValue(projectsAtom);
  const projectName = useAtomValue(projectNameAtom);
  const aircraftType = useAtomValue(aircraftTypeAtom);
  const createProject = useSetAtom(createProjectAtom);
  const activateProject = useSetAtom(activateProjectAtom);
  const [filter, setFilter] = useState("");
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

  // Recover a project created before the catalogue existed. Both values were
  // already persisted; only their list record was missing.
  useEffect(() => {
    if (projects.length === 0 && projectName.trim()) {
      createProject({ name: projectName, aircraftType });
    }
  }, [aircraftType, createProject, projectName, projects.length]);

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
          className="block h-[60px] w-[92px]"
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
          className="block h-[46px] w-20 fill-studio-panel"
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
          <div className="flex items-center gap-6">
            <span className="grid h-[72px] w-[104px] flex-none place-items-center rounded-md bg-studio-fill">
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
              <h2 className="m-0 text-[19px] font-semibold [overflow-wrap:anywhere]">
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
          <time dateTime={getValue<string>()} className="whitespace-nowrap">
            {projectDate(getValue<string>())}
          </time>
        ),
      },
    ],
    [activateProject]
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
    if (next === "all") setSearchParams({});
    else setSearchParams({ track: next });
  };

  return (
    <main className="mx-auto w-full max-w-[1144px] px-4 pb-20 pt-12 text-[16px] leading-[1.5] text-ink sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-5">
        <h1 className="m-0 text-[44px] font-semibold leading-[1.05] tracking-[-0.03em]">
          Projects
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <ImportStudy buttonClassName={PAGE_BUTTON.quiet} />
          <Link to="/projects/create" className={PAGE_BUTTON.ink}>
            New aircraft
          </Link>
          <Link to="/drones/create" className={PAGE_BUTTON.ink}>
            New drone
          </Link>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-3 pb-3 pt-8">
        <input
          type="search"
          aria-label="Find a project"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Find by name or class"
          className={`min-h-[44px] min-w-0 flex-[1_1_260px] rounded-lg bg-studio-panel px-4 text-ink placeholder:text-ink-muted ${PAGE_FOCUS}`}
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
              className={`min-h-[38px] rounded-md px-4 ${PAGE_FOCUS} ${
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

      <section
        aria-label="Saved projects"
        className="overflow-x-auto rounded-lg bg-studio-panel"
      >
        <table className="w-full min-w-[640px] border-collapse text-left">
          <thead className="text-[14px] text-ink-muted">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    scope="col"
                    className="px-5 py-3 font-medium first:w-[54%] last:w-[16%]"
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
                  <td key={cell.id} className="px-5 py-4 text-ink-body">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="m-0 border-t border-studio-fill px-5 py-8 text-ink-body">
            {allRows.length === 0
              ? "No projects yet. Start with a new aircraft or a new drone."
              : "No project matches. Try a shorter name, or show all."}
          </p>
        ) : null}
      </section>

      <p className="m-0 pt-3.5 text-[15px] text-ink-muted">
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
