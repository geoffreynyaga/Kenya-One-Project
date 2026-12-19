/*
 * File: app/src/navigation/GlobalBar.tsx
 * Project: Ostrich
 * -----
 * MIT License
 *
 * Copyright (c) 2020 KENYA ONE PROJECT
 */

import { Link, useLocation } from "react-router-dom";
import { useAtomValue } from "jotai";

import OstrichBrand from "../components/OstrichBrand";
import { projectNameAtom, projectsAtom } from "../domain/atoms";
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
  const projects = useAtomValue(projectsAtom);

  if (pathname === "/projects/create") return null;

  if (pathname === "/") {
    return (
      <header className="flex h-[42px] flex-none items-stretch border-b border-rule bg-paper">
        <Link
          to="/"
          className="flex items-center gap-[11px] border-r border-rule-mid px-[22px] text-ink no-underline"
        >
          <OstrichBrand />
        </Link>
        <div className="flex items-center border-r border-rule-mid px-[22px] font-mono text-meta tracking-tab text-ink-faint">
          PROJECTS
        </div>
        <div className="flex-1" />
        <div className="flex items-center border-l border-rule-mid px-[22px] font-mono text-meta tracking-tab text-ink-faint">
          {projects.length} {projects.length === 1 ? "PROJECT" : "PROJECTS"}
        </div>
        <div className="flex items-center border-l border-rule-mid px-[22px] font-mono text-meta text-ink-faint">
          {PROJECT.initials}
        </div>
      </header>
    );
  }

  const inProject =
    pathname.startsWith("/projects/") && pathname !== "/projects/create";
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
