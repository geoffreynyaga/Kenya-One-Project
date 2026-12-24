/*
 * File: app/src/navigation/GlobalBar.tsx
 * Project: Ostrich
 * -----
 * MIT License
 *
 * Copyright (c) 2020 KENYA ONE PROJECT
 */

import { Link, NavLink, useLocation } from "react-router-dom";
import { useAtomValue } from "jotai";

import OstrichBrand from "../components/OstrichBrand";
import { projectNameAtom } from "../domain/atoms";
import { GROUPS, groupOf } from "./sheets";

/*
 * Placeholder until a project model and an authenticated user are available.
 * Revision, units and initials have no source yet.
 */
const PROJECT = {
  revision: "REV B",
  units: "IMPERIAL",
  initials: "GN",
};

/**
 * Global bar — project, discipline groups, units, revision. Groups without
 * sheets are shown but not reachable.
 */
export default function GlobalBar() {
  const { pathname } = useLocation();
  const projectName = useAtomValue(projectNameAtom);

  // An open drone study has its own header and none of the project state below.
  if (pathname.startsWith("/drones/")) return null;

  const inProject =
    pathname.startsWith("/projects/") && pathname !== "/projects/create";

  if (!inProject) {
    const link =
      "py-2.5 text-[16px] text-ink no-underline hover:underline aria-[current=page]:font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
    return (
      <header className="flex-none bg-studio-canvas">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-9 gap-y-2 px-4 py-4 sm:px-8">
          <Link
            to="/"
            className="flex min-h-[44px] items-center gap-2.5 text-ink no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <OstrichBrand />
          </Link>
          <nav aria-label="Main" className="flex flex-wrap gap-x-7 gap-y-1">
            <NavLink to="/projects" end className={link}>
              Projects
            </NavLink>
            <a
              href="/agents/drone-study.md"
              title="How an agent writes a drone study file"
              className={link}
            >
              Agent guide
            </a>
          </nav>
        </div>
      </header>
    );
  }

  const project = pathname.split("/").slice(0, 3).join("/");
  const current = groupOf(pathname);

  return (
    <div className="flex h-[52px] flex-none items-center justify-between bg-ink px-6 font-sans">
      <div className="flex items-center gap-7">
        <Link
          to="/"
          className="flex items-center gap-3 text-panel no-underline"
        >
          <OstrichBrand dark />
        </Link>

        <div className="flex gap-5 font-mono text-note">
          {GROUPS.map((group) => {
            const reachable = group.live && inProject && group.path !== null;
            const active = reachable && group.id === current;
            let className = "text-ink-faint";
            if (active)
              className = "border-b-2 border-accent pb-[5px] text-panel";
            else if (reachable)
              className = "pb-[5px] text-panel/70 hover:text-panel";

            if (!reachable) {
              return (
                <span className={className} key={group.id}>
                  {group.label}
                </span>
              );
            }

            return (
              <Link
                className={`${className} no-underline`}
                key={group.id}
                to={`${project}${group.path}`}
              >
                {group.label}
              </Link>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-[18px] font-mono text-meta text-ink-faint">
        <span>
          {(projectName || "UNTITLED PROJECT").toUpperCase()} · {PROJECT.revision}
        </span>
        <span>UNITS {PROJECT.units}</span>
        <span className="flex h-[26px] w-[26px] items-center justify-center border border-white/25 text-panel">
          {PROJECT.initials}
        </span>
      </div>
    </div>
  );
}
