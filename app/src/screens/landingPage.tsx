import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useAtomValue, useSetAtom } from "jotai";
import { Link, Route, Routes, useSearchParams } from "react-router-dom";

import { aircraftTypeKeys, AircraftType } from "../api/aircraftTypes";
import { getCalculationClient } from "../api/client";
import {
  activateProjectAtom,
  aircraftTypeAtom,
  createProjectAtom,
  projectNameAtom,
  projectsAtom,
} from "../domain/atoms";
import { aircraftTypeLabel, isUnmannedType } from "../domain/projects";
import { optionLabel, readChoice } from "../drones/model/fields";
import { LAUNCH } from "../drones/model/launchFields";
import { LAYOUT } from "../drones/model/layoutFields";
import type { StudyRecord } from "../drones/model/study";
import { studyKeys } from "../drones/state/studyKeys";
import { getStudyStore } from "../drones/storage/studyStore";
import { ImportStudy } from "../drones/ui/ImportStudy";
import AircraftSketch from "./AircraftSketch";
import CreateProject from "./CreateProject";
import DesignOverview from "./DesignOverview";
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
  subtitle: string;
  classLabel: string;
  sketchType: string;
  to: string;
  timestamp: string;
}

function projectDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "DATE UNAVAILABLE";

  const elapsedMs = Date.now() - date.getTime();
  const elapsedMinutes = Math.max(0, Math.floor(elapsedMs / 60_000));
  if (elapsedMinutes < 1) return "JUST NOW";
  if (elapsedMinutes < 60) return `${elapsedMinutes} MIN AGO`;

  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24)
    return `${elapsedHours} ${elapsedHours === 1 ? "HOUR" : "HOURS"} AGO`;

  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays < 7)
    return `${elapsedDays} ${elapsedDays === 1 ? "DAY" : "DAYS"} AGO`;

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
    .format(date)
    .toUpperCase();
}

function categoryLabel(
  aircraftType: string,
  catalogue: AircraftType[] | undefined
): string {
  const match = catalogue?.find(({ value }) => value === aircraftType);
  if (!match) return aircraftTypeLabel(aircraftType);
  return `${match.group} · ${match.label}`;
}

function droneClassLabel(study: StudyRecord): string {
  const parts = [LAUNCH, LAYOUT]
    .map((field) => ({ field, value: readChoice(study.draft, field) }))
    .filter(({ value }) => value)
    .map(({ field, value }) => optionLabel(field, value));
  return parts.length ? `Drone · ${parts.join(" · ")}` : "Drone study";
}

function droneSketchType(study: StudyRecord): string {
  const layout = readChoice(study.draft, LAYOUT);
  if (layout === "flying-wing" || layout === "bwb") {
    return "UAV_Tac_Recce_or_UCAV";
  }
  return "UAV_Small";
}

function parseTrack(raw: string | null): ProjectTrack {
  if (raw === "aircraft" || raw === "drone") return raw;
  if (raw === "drones") return "drone";
  return "all";
}

function ProjectsIndex() {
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
      subtitle: isUnmannedType(project.aircraftType)
        ? "LEGACY UAV SHEETS"
        : "AIRCRAFT PROJECT",
      classLabel: categoryLabel(project.aircraftType, aircraftTypes.data),
      sketchType: project.aircraftType,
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
      subtitle: "DRONE STUDY",
      classLabel: droneClassLabel(study),
      sketchType: droneSketchType(study),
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
        row.classLabel.toLowerCase().includes(query) ||
        row.subtitle.toLowerCase().includes(query)
      );
    });
  }, [allRows, filter, track]);

  const columns = useMemo<ColumnDef<UnifiedProjectRow>[]>(
    () => [
      {
        id: "plan",
        header: "PLAN",
        cell: ({ row }) => (
          <div className="m-2.5 border border-rule-soft bg-paper px-1">
            <AircraftSketch
              type={row.original.sketchType}
              className="block h-[42px] w-[78px]"
            />
          </div>
        ),
      },
      {
        accessorKey: "name",
        header: "PROJECT",
        cell: ({ row }) => (
          <div className="flex flex-col gap-1.5 px-[14px] py-3">
            <Link
              to={row.original.to}
              onClick={() => {
                if (row.original.kind === "aircraft") {
                  activateProject(row.original.id);
                }
              }}
              className="w-fit text-ink no-underline hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <h2 className="m-0 text-[15px] font-normal leading-[1.2]">
                {row.original.name}
              </h2>
            </Link>
            <span className="font-mono text-micro text-ink-faint">
              {row.original.subtitle}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "classLabel",
        header: "CLASS",
        cell: ({ getValue }) => (
          <span className="block px-[14px] py-3 font-mono text-note text-ink-muted">
            {getValue<string>()}
          </span>
        ),
      },
      {
        accessorKey: "timestamp",
        header: "UPDATED",
        cell: ({ getValue, row }) => (
          <time
            dateTime={getValue<string>()}
            className={`block px-[14px] py-3 font-mono text-note ${
              row.index === 0 ? "text-accent" : "text-ink-muted"
            }`}
          >
            {projectDate(getValue<string>())}
          </time>
        ),
      },
      {
        id: "open",
        header: "",
        cell: ({ row }) => (
          <Link
            aria-label={`Open ${row.original.name}`}
            to={row.original.to}
            onClick={() => {
              if (row.original.kind === "aircraft") {
                activateProject(row.original.id);
              }
            }}
            className="block px-[14px] py-3 text-right font-mono text-value text-series-compare no-underline hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
          >
            →
          </Link>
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

  if (!projects.length && !studyCount && !projectName.trim()) {
    return (
      <main className="bg-paper">
        <DesignOverview />
      </main>
    );
  }

  const selectTrack = (next: ProjectTrack) => {
    if (next === "all") setSearchParams({});
    else setSearchParams({ track: next });
  };

  return (
    <main className="flex flex-1 flex-col items-center bg-panel bg-draft bg-grid-32 px-5 pb-11 pt-9 sm:px-[34px]">
      <div className="flex w-full max-w-[1080px] flex-col">
        <header className="mb-[22px] flex flex-wrap items-end justify-between gap-4">
          <h1 className="m-0 text-[26px] font-normal leading-[1.15]">
            Projects
          </h1>
          <div className="flex flex-wrap items-center gap-3">
            <div className="studio flex items-center">
              <ImportStudy />
            </div>
            <Link
              to="/projects/create"
              className="border border-accent bg-accent px-5 py-3 font-mono text-meta font-medium tracking-label text-white no-underline hover:bg-accent-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              CREATE AIRCRAFT +
            </Link>
            <Link
              to="/drones/create"
              className="border border-ink bg-ink px-5 py-3 font-mono text-meta font-medium tracking-label text-white no-underline hover:bg-ink-body focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              CREATE DRONE +
            </Link>
          </div>
        </header>

        <div className="mb-[18px] flex flex-wrap items-center gap-4 border border-rule bg-field px-4 py-2.5">
          <label
            htmlFor="project-filter"
            className="font-mono text-label tracking-tab text-series-compare"
          >
            FILTER
          </label>
          <input
            id="project-filter"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="project name or class"
            className="min-w-[180px] flex-1 border-b border-dashed border-[#d5d1c8] bg-transparent px-0.5 pb-1 text-value text-ink outline-none placeholder:text-[#b8bcc2] focus:border-accent"
          />
          <div
            role="group"
            aria-label="Project type filter"
            className="flex items-center gap-1"
          >
            {(
              [
                ["all", "ALL"],
                ["aircraft", "AIRCRAFT"],
                ["drone", "DRONES"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={track === value}
                onClick={() => selectTrack(value)}
                className={`border px-2.5 py-1 font-mono text-micro tracking-tab transition-colors ${
                  track === value
                    ? "border-ink bg-ink text-white"
                    : "border-rule bg-paper text-ink-muted hover:border-ink hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="hidden font-mono text-micro text-ink-faint md:block">
            SORTED BY RECENT
          </span>
        </div>

        <section
          aria-label="Saved projects"
          className="overflow-x-auto border border-rule bg-field"
        >
          <table className="w-full min-w-[760px] table-fixed border-collapse">
            <colgroup>
              <col className="w-[104px]" />
              <col />
              <col className="w-[240px]" />
              <col className="w-[150px]" />
              <col className="w-11" />
            </colgroup>
            <thead className="bg-ink text-panel">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <th
                      key={header.id}
                      scope="col"
                      className="px-[14px] py-2 text-left font-mono text-micro font-medium tracking-band"
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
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
                  {row.getVisibleCells().map((cell, index) => (
                    <td
                      key={cell.id}
                      className={index === 0 ? "border-r border-rule-hair" : ""}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="px-4 py-10 text-center font-mono text-meta tracking-tab text-ink-faint"
                  >
                    {allRows.length === 0
                      ? "NO PROJECTS YET"
                      : "NO PROJECTS MATCH THIS FILTER"}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>

          <div className="flex flex-wrap items-center gap-6 px-4 py-[14px]">
            <Link
              to="/projects/create"
              className="flex items-center gap-3 font-mono text-meta font-medium tracking-tab text-ink-faint no-underline hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span className="w-12 border-b border-dashed border-[#d5d1c8]" />
              NEW AIRCRAFT
            </Link>
            <Link
              to="/drones/create"
              className="flex items-center gap-3 font-mono text-meta font-medium tracking-tab text-ink-faint no-underline hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span className="w-12 border-b border-dashed border-[#d5d1c8]" />
              NEW DRONE
            </Link>
          </div>
        </section>

        <p className="m-0 px-0.5 pt-[14px] font-mono text-meta text-ink-faint">
          {rows.length} OF {allRows.length} SHOWN · STORED LOCALLY
        </p>
      </div>
    </main>
  );
}

function LandingPage() {
  return (
    <div className="flex flex-1 flex-col">
      <RouteMetadata />
      <Routes>
        <Route path="/" element={<ProjectsIndex />} />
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
